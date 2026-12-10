"""Load a scenario into SQLite, run the DQ rules, trace failures to their origin layer, reconcile."""
import csv
import json
import sqlite3
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
CONFIG = ROOT / "config"
SQL = ROOT / "sql"
LAYERS = ["source", "mapping", "transformation", "downstream"]
SAMPLE_SIZE = 8

SCENARIOS = {
    "v1": {"label": "Before fix", "transform": "transform_v1.sql", "status_map": "status_map_v1.csv"},
    "v2": {"label": "After fix", "transform": "transform_v2.sql", "status_map": "status_map_v2.csv"},
}

INT_COLUMNS = {"amount_minor", "minor_exponent", "in_scope"}
REAL_COLUMNS = {"rate_to_usd"}


def _load_csv(conn, table, path):
    with open(path, newline="", encoding="utf-8") as f:
        reader = csv.reader(f)
        header = next(reader)
        rows = []
        for r in reader:
            row = []
            for col, v in zip(header, r):
                if v == "":
                    row.append(None)
                elif col in INT_COLUMNS:
                    row.append(int(v))
                elif col in REAL_COLUMNS:
                    row.append(float(v))
                else:
                    row.append(v)
            rows.append(row)
    cols = ", ".join(header)
    conn.execute(f"CREATE TABLE {table} ({cols})")
    conn.executemany(f"INSERT INTO {table} VALUES ({', '.join('?' * len(header))})", rows)


def load(data_dir, scenario):
    spec = SCENARIOS[scenario]
    conn = sqlite3.connect(":memory:")
    data = Path(data_dir)
    for table in ["src_transactions", "src_merchants", "ref_currencies", "ref_status_codes"]:
        _load_csv(conn, table, data / f"{table}.csv")
    _load_csv(conn, "map_status", CONFIG / spec["status_map"])
    conn.executescript((SQL / "views.sql").read_text(encoding="utf-8"))
    conn.executescript((SQL / spec["transform"]).read_text(encoding="utf-8"))
    return conn


def load_rules():
    return json.loads((CONFIG / "rules.json").read_text(encoding="utf-8"))


def load_lineage():
    """target column -> list of upstream columns, from the source-to-target mapping spec."""
    lineage = {}
    with open(CONFIG / "source_to_target.csv", newline="", encoding="utf-8") as f:
        for row in csv.DictReader(f):
            lineage[row["target_column"]] = row["source_columns"].split(";")
    return lineage


def expand_lineage(columns, lineage):
    """All columns a set of columns depends on, following the spec recursively."""
    seen, stack = set(), list(columns)
    while stack:
        col = stack.pop()
        if col in seen:
            continue
        seen.add(col)
        stack.extend(lineage.get(col, []))
    return seen


def _col_match(a, b):
    ta, ca = a.split(".")
    tb, cb = b.split(".")
    return ta == tb and (ca == cb or "*" in (ca, cb))


def _status(rate, failed, threshold):
    if failed == 0:
        return "PASS"
    return "WARN" if rate <= threshold else "FAIL"


def run_rules(conn, rules):
    expected = dict(conn.execute("SELECT txn_id, expected_usd FROM v_expected"))
    results = []
    for rule in rules:
        rows = [r[0] for r in conn.execute(rule["sql"])]
        population = conn.execute(rule["population"]).fetchone()[0]
        keys = sorted(set(rows))
        rate = len(rows) / population if population else 0.0
        value = round(sum(expected.get(k, 0) for k in keys), 2)
        results.append({
            **{k: rule[k] for k in ("id", "name", "dimension", "layer", "severity", "threshold", "owner", "columns", "sql")},
            "failed_rows": len(rows), "failed_keys": len(keys), "population": population,
            "fail_rate": round(rate, 5), "status": _status(rate, len(rows), rule["threshold"]),
            "value_at_risk_usd": value, "unvalued_keys": sum(1 for k in keys if k not in expected),
            "sample_keys": keys[:SAMPLE_SIZE], "_keys": keys,
        })
    return results


def trace(results, lineage):
    """Attribute each failing key to the earliest layer whose rule flags the same key on a column
    the failing rule depends on (per the mapping spec). Keys nobody upstream explains originate here."""
    for res in results:
        if res["status"] == "PASS":
            res["origin"] = []
            continue
        deps = expand_lineage(res["columns"], lineage)
        my_layer = LAYERS.index(res["layer"])
        remaining = set(res["_keys"])
        origin = []
        for layer in LAYERS[:my_layer]:
            for up in results:
                if up["layer"] != layer or up["status"] == "PASS":
                    continue
                if not any(_col_match(c, d) for c in up["columns"] for d in deps):
                    continue
                hit = remaining & set(up["_keys"])
                if hit:
                    origin.append({"layer": layer, "rule": up["id"], "keys": len(hit)})
                    remaining -= hit
        if remaining:
            origin.append({"layer": res["layer"], "rule": res["id"], "keys": len(remaining)})
        res["origin"] = origin
        layers = sorted({o["layer"] for o in origin}, key=LAYERS.index)
        res["origin_layer"] = layers[0] if len(layers) == 1 else "mixed: " + ", ".join(layers)
    return results


def reconcile(conn):
    """Source in-scope payments vs target + quarantine, by currency. Value compares the target with the
    spec-expected USD of the source rows that were not quarantined."""
    rows = conn.execute("""
        WITH src AS (
            SELECT s.currency, COUNT(*) AS n,
                   ROUND(SUM(CASE WHEN s.txn_id NOT IN (SELECT payment_id FROM qtn_payments)
                                  THEN COALESCE(e.expected_usd, 0) ELSE 0 END), 2) AS usd
            FROM v_src_in_scope s LEFT JOIN v_expected e ON e.txn_id = s.txn_id GROUP BY s.currency),
        tgt AS (
            SELECT currency, COUNT(*) AS n, ROUND(SUM(COALESCE(amount_usd, 0)), 2) AS usd,
                   SUM(amount_usd IS NULL) AS unvalued
            FROM tgt_payments GROUP BY currency),
        qtn AS (
            SELECT s.currency, COUNT(*) AS n FROM qtn_payments q
            JOIN v_src_in_scope s ON s.txn_id = q.payment_id GROUP BY s.currency)
        SELECT src.currency, src.n, src.usd, COALESCE(tgt.n, 0), COALESCE(tgt.usd, 0),
               COALESCE(tgt.unvalued, 0), COALESCE(qtn.n, 0)
        FROM src LEFT JOIN tgt ON tgt.currency = src.currency LEFT JOIN qtn ON qtn.currency = src.currency
        ORDER BY src.currency""").fetchall()
    out = []
    for cur, sn, susd, tn, tusd, unvalued, qn in rows:
        diff = round(tusd - susd, 2)
        out.append({"currency": cur, "source_count": sn, "target_count": tn, "quarantine_count": qn,
                    "count_diff": tn + qn - sn, "expected_usd": susd, "target_usd": tusd, "usd_diff": diff,
                    "unvalued_rows": unvalued,
                    "balanced": tn + qn == sn and abs(diff) <= 0.01 and unvalued == 0})
    return out


def run(data_dir, scenario, as_of):
    conn = load(data_dir, scenario)
    results = trace(run_rules(conn, load_rules()), load_lineage())
    recon = reconcile(conn)
    counts = {t: conn.execute(f"SELECT COUNT(*) FROM {t}").fetchone()[0]
              for t in ("src_transactions", "tgt_payments", "qtn_payments", "rpt_settlement_lines")}
    conn.close()
    return {"scenario": scenario, "label": SCENARIOS[scenario]["label"], "as_of": as_of,
            "row_counts": counts, "rules": results, "reconciliation": recon}
