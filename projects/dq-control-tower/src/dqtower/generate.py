"""Seeded synthetic payments data with a known set of injected defects.

Writes source CSVs plus defects_manifest.json (the ground truth the tests check against).
Every value is synthetic; no real merchants, customers or rates.
"""
import csv
import json
import random
from datetime import datetime, timedelta
from pathlib import Path

SEED = 42
START = datetime(2026, 11, 19)
DAYS = 14
N_MERCHANTS = 120
N_TXNS = 3000

CURRENCIES = [  # code, minor-unit exponent, synthetic rate to USD
    ("USD", 2, 1.0), ("EUR", 2, 1.08), ("GBP", 2, 1.27),
    ("INR", 2, 0.012), ("SGD", 2, 0.74), ("JPY", 0, 0.0067),
]
STATUS_CODES = [  # code, in scope for the settlement feed, description
    ("CAPTURED", 1, "Payment captured"),
    ("REFUNDED", 1, "Payment refunded"),
    ("PENDING", 1, "Awaiting capture"),
    ("CHARGEBACK", 1, "Disputed and reversed by the issuer"),
    ("FAILED", 0, "Authorisation failed; excluded from settlement"),
]
COUNTRIES = ["US", "GB", "DE", "FR", "IN", "SG", "JP"]
CHANNELS = ["web", "app", "pos"]

# How many rows each defect touches. Set all to 0 for a clean dataset.
DEFECTS = {
    "null_merchant": 40,
    "duplicate_txn": 25,
    "invalid_currency": 15,
    "orphan_merchant": 30,
    "late_arrival": 20,
    "chargeback_status": 18,
}


def _iso(dt):
    return dt.strftime("%Y-%m-%dT%H:%M:%S")


def _write(path, header, rows):
    with open(path, "w", newline="", encoding="utf-8") as f:
        w = csv.writer(f)
        w.writerow(header)
        w.writerows(rows)


def generate(out_dir, defects=None, seed=SEED):
    defects = DEFECTS if defects is None else defects
    rng = random.Random(seed)
    out = Path(out_dir)
    out.mkdir(parents=True, exist_ok=True)

    merchants = []
    for i in range(1, N_MERCHANTS + 1):
        merchants.append((f"M{i:04d}", f"Merchant {i:03d}", rng.choice(COUNTRIES),
                          rng.choice(["5411", "5812", "5999", "4111", "7011"]),
                          (START - timedelta(days=rng.randint(30, 900))).date().isoformat()))
    merchant_ids = [m[0] for m in merchants]

    # Clean in-scope statuses; CHARGEBACK only appears as an injected defect for the mapping gap.
    clean_status = ["CAPTURED"] * 80 + ["REFUNDED"] * 6 + ["PENDING"] * 6 + ["FAILED"] * 8
    txns = []
    for i in range(1, N_TXNS + 1):
        cur, exp, _ = rng.choice(CURRENCIES)
        created = START + timedelta(seconds=rng.randint(0, DAYS * 86400 - 1))
        major = round(rng.uniform(5, 900), 2)
        amount_minor = round(major * 150) if cur == "JPY" else round(major * 100)
        loaded = created + timedelta(minutes=rng.randint(2, 240))
        txns.append({
            "txn_id": f"T{i:06d}", "merchant_id": rng.choice(merchant_ids),
            "created_at": _iso(created), "amount_minor": amount_minor, "currency": cur,
            "status": rng.choice(clean_status), "channel": rng.choice(CHANNELS),
            "loaded_at": _iso(loaded),
        })

    manifest = {"seed": seed, "defects": {}}
    # Only in-scope rows carry defects so each one is visible downstream; pick disjoint rows.
    pool = [t for t in txns if t["status"] in ("CAPTURED", "REFUNDED", "PENDING")]
    rng.shuffle(pool)
    cursor = 0

    def take(n):
        nonlocal cursor
        rows = pool[cursor:cursor + n]
        cursor += n
        return rows

    def record(name, rows, **extra):
        manifest["defects"][name] = {"count": len(rows), "keys": sorted(r["txn_id"] for r in rows), **extra}

    rows = take(defects["null_merchant"])
    for r in rows:
        r["merchant_id"] = ""
    record("null_merchant", rows, rule="SRC-001", layer="source")

    rows = take(defects["invalid_currency"])
    for r in rows:
        r["currency"] = rng.choice(["US$", "EURO", "XXX"])
    record("invalid_currency", rows, rule="SRC-003", layer="source")

    rows = take(defects["orphan_merchant"])
    for r in rows:
        r["merchant_id"] = f"M9{rng.randint(100, 999):03d}"  # never onboarded
    record("orphan_merchant", rows, rule="SRC-004", layer="source")

    rows = take(defects["late_arrival"])
    for r in rows:
        created = datetime.fromisoformat(r["created_at"])
        r["loaded_at"] = _iso(created + timedelta(hours=rng.randint(31, 72)))
    record("late_arrival", rows, rule="SRC-005", layer="source")

    rows = take(defects["chargeback_status"])
    for r in rows:
        r["status"] = "CHARGEBACK"
    record("chargeback_status", rows, rule="MAP-001", layer="mapping")

    # Duplicates: exact replays of clean in-scope rows, loaded again 5 minutes later.
    rows = take(defects["duplicate_txn"])
    for r in rows:
        dup = dict(r)
        dup["loaded_at"] = _iso(datetime.fromisoformat(r["loaded_at"]) + timedelta(minutes=5))
        txns.append(dup)
    record("duplicate_txn", rows, rule="SRC-002", layer="source")

    # JPY exponent bug lives in transform v1: every in-scope JPY row that reaches the target is wrong.
    in_scope = {c for c, s, _ in STATUS_CODES if s}
    jpy = sorted({t["txn_id"] for t in txns if t["currency"] == "JPY" and t["status"] in in_scope
                  and t["merchant_id"] in merchant_ids})
    manifest["defects"]["jpy_exponent"] = {"count": len(jpy), "keys": jpy, "rule": "TRN-001",
                                           "layer": "transformation", "only_in": "v1"}

    _write(out / "src_merchants.csv", ["merchant_id", "merchant_name", "country", "mcc", "onboarded_date"], merchants)
    cols = ["txn_id", "merchant_id", "created_at", "amount_minor", "currency", "status", "channel", "loaded_at"]
    _write(out / "src_transactions.csv", cols, [[t[c] for c in cols] for t in txns])
    _write(out / "ref_currencies.csv", ["currency", "minor_exponent", "rate_to_usd"], CURRENCIES)
    _write(out / "ref_status_codes.csv", ["code", "in_scope", "description"], STATUS_CODES)
    (out / "defects_manifest.json").write_text(json.dumps(manifest, indent=2), encoding="utf-8")
    return manifest


if __name__ == "__main__":
    import sys
    target = sys.argv[1] if len(sys.argv) > 1 else "data/generated"
    m = generate(target)
    print(f"Wrote {target}: " + ", ".join(f"{k}={v['count']}" for k, v in m["defects"].items()))
