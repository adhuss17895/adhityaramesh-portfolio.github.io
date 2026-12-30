"""Read the dbt build (manifest, run results, stored test failures) and write results/results.json
plus dashboard/data.js. Run after `dbt build`."""
import json
from pathlib import Path

import duckdb

ROOT = Path(__file__).resolve().parents[1]
TARGET = ROOT / "target"
DB = TARGET / "payments_dq.duckdb"
FAIL_SCHEMA = "main_dq_failures"
LAYER_ORDER = {"source": 0, "mapping": 1, "pipeline": 2, "downstream": 3}


def status(rows, rate_pct, threshold_pct):
    if rows == 0:
        return "PASS"
    return "WARN" if rate_pct <= threshold_pct else "FAIL"


def load_checks(con, feed_rows):
    manifest = json.loads((TARGET / "manifest.json").read_text(encoding="utf-8"))
    run = {r["unique_id"]: r for r in json.loads((TARGET / "run_results.json").read_text(encoding="utf-8"))["results"]}
    checks = []
    for uid, node in manifest["nodes"].items():
        meta = node.get("config", {}).get("meta", {})
        if node["resource_type"] != "test" or "check_id" not in meta:
            continue
        table = node["alias"]
        res = run.get(uid, {})
        rows = int(res.get("failures") or 0)
        detail = {"rows": rows, "amount": 0.0, "abs_amount": 0.0, "by_vendor": [], "sample": []}
        if rows and meta["layer"] in ("source", "mapping"):
            q = f'select * from {FAIL_SCHEMA}."{table}"'
            detail["amount"], detail["abs_amount"] = con.execute(
                f"select round(sum(total_amount),2), round(sum(abs(total_amount)),2) from ({q})").fetchone()
            detail["by_vendor"] = [
                {"vendor": v, "rows": n, "share_pct": round(100 * n / rows, 1)}
                for v, n in con.execute(f"select vendor_name, count(*) n from ({q}) group by 1 order by n desc").fetchall()]
            detail["sample"] = [r[0] for r in con.execute(f"select trip_id from ({q}) order by trip_id limit 5").fetchall()]
        rate = 100 * rows / feed_rows if meta["layer"] in ("source", "mapping") else (100.0 if rows else 0.0)
        checks.append({
            "id": meta["check_id"], "title": meta["title"], "layer": meta["layer"], "dimension": meta["dimension"],
            "priority": meta["priority"], "owner": meta["owner"], "threshold_pct": meta["threshold_pct"],
            "dbt_test": table, "dbt_status": res.get("status"), "rate_pct": round(rate, 3),
            "status": status(rows, rate, meta["threshold_pct"]), **detail,
            "sql": node.get("raw_code", "").split("}}", 1)[-1].strip(),
        })
    checks.sort(key=lambda c: (LAYER_ORDER[c["layer"]], c["id"]))
    return checks


def headline(con):
    one = lambda s: con.execute(s).fetchone()
    feed_rows, feed_amt = one("select count(*), round(sum(total_amount),2) from stg_trips")
    trusted_rows, trusted_amt = one("select count(*), round(sum(total_amount),2) from fct_trip_revenue")
    held_rows, held_amt = one("select count(*), round(sum(total_amount),2) from qtn_trips")
    naive_amt = one("select round(sum(revenue),2) from rpt_daily_revenue_naive")[0]
    report_amt = one("select round(sum(revenue),2) from rpt_daily_revenue")[0]

    # Why line items do not add up to the total (naive reading), split by cause. Buckets are exclusive.
    buckets = con.execute("""
        select case when is_flex then 'flex'
                    when abs(gap_vendor_aware) <= 0.01 then 'vendor_rule'
                    else 'unexplained' end as cause,
               count(*) n, round(sum(-gap_naive), 2) as overstated
        from int_trip_checks where abs(gap_naive) > 0.01 group by 1""").fetchall()
    b = {c: {"rows": n, "overstated": o} for c, n, o in buckets}
    mismatch_rows = sum(v["rows"] for v in b.values())

    neg = con.execute("""select reversal_has_original, count(*), round(sum(total_amount),2)
                     from int_trip_checks where is_negative group by 1""").fetchall()
    negd = {k: {"rows": n, "amount": a} for k, n, a in neg}
    reasons = [{"reason": r, "rows": n, "amount": a} for r, n, a in con.execute(
        "select reason, count(*), round(sum(total_amount),2) from qtn_trips group by 1 order by 2 desc").fetchall()]
    by_vendor = [{"vendor": v, "rows": n, "amount": a} for v, n, a in con.execute(
        "select vendor_name, count(*), round(sum(total_amount),2) from stg_trips group by 1 order by 2 desc").fetchall()]
    daily = [{"date": str(d), "trusted": t, "naive": n} for d, t, n in con.execute("""
        select r.service_date, r.revenue, n.revenue from rpt_daily_revenue r
        join rpt_daily_revenue_naive n using (service_date)
        where r.service_date >= '2025-01-01' and r.service_date < '2025-02-01' order by 1""").fetchall()]
    return {
        "feed": {"rows": feed_rows, "amount": feed_amt, "by_vendor": by_vendor},
        "trusted": {"rows": trusted_rows, "amount": trusted_amt, "report_amount": report_amt},
        "quarantine": {"rows": held_rows, "amount": held_amt, "by_reason": reasons},
        "naive_report": {"amount": naive_amt, "overstated_vs_trusted": round(naive_amt - trusted_amt, 2)},
        "line_items": {"mismatch_rows": mismatch_rows, "mismatch_pct": round(100 * mismatch_rows / feed_rows, 1),
                       "vendor_rule": b.get("vendor_rule"), "flex": b.get("flex"), "unexplained": b.get("unexplained")},
        "reversals": {"paired": negd.get(True), "unpaired": negd.get(False)},
        "daily": daily,
    }


def main():
    con = duckdb.connect(str(DB), read_only=True)
    head = headline(con)
    checks = load_checks(con, head["feed"]["rows"])
    con.close()
    out = {"dataset": "NYC TLC Yellow Taxi Trip Records, January 2025 (yellow_tripdata_2025-01.parquet)",
           "generated_by": "dbt build && python scripts/build_results.py", "headline": head, "checks": checks}
    (ROOT / "results").mkdir(exist_ok=True)
    (ROOT / "results" / "results.json").write_text(json.dumps(out, indent=2, default=str), encoding="utf-8")
    (ROOT / "dashboard" / "data.js").write_text("window.DQ = " + json.dumps(out, default=str) + ";\n", encoding="utf-8")
    h = head
    print(f"Feed {h['feed']['rows']:,} rows ${h['feed']['amount']:,.2f}; trusted ${h['trusted']['amount']:,.2f}; "
          f"quarantine {h['quarantine']['rows']:,} rows ${h['quarantine']['amount']:,.2f}")
    print(f"Naive report overstates by ${h['naive_report']['overstated_vs_trusted']:,.2f}; "
          f"line items mismatch on {h['line_items']['mismatch_rows']:,} rows ({h['line_items']['mismatch_pct']}%)")
    print("Checks:", ", ".join(f"{c['id']}={c['status']}({c['rows']})" for c in checks))


if __name__ == "__main__":
    main()
