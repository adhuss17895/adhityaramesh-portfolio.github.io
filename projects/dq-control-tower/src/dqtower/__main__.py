"""Command line: python dq.py demo | generate | run --scenario v1|v2

demo   regenerate the seeded data, run 'before fix' (as of 3 Dec 2026) and 'after fix' (10 Dec 2026),
       build the issue register and write out/ plus dashboard/data.js.
"""
import argparse
import json
from datetime import date
from pathlib import Path

from . import engine
from .generate import generate

ROOT = engine.ROOT
DATA = ROOT / "data" / "generated"
OUT = ROOT / "out"
DASH = ROOT / "dashboard" / "data.js"
RUN_DATES = {"v1": "2026-12-03", "v2": "2026-12-10"}  # simulated review dates


def _public(run):
    return {**run, "rules": [{k: v for k, v in r.items() if not k.startswith("_")} for r in run["rules"]]}


def build_register(before, after):
    now = date.fromisoformat(after["as_of"])
    after_by_id = {r["id"]: r for r in after["rules"]}
    issues = []
    for b in before["rules"]:
        a = after_by_id[b["id"]]
        if b["status"] == "PASS" and a["status"] == "PASS":
            continue
        first = before if b["status"] != "PASS" else after
        first_seen = date.fromisoformat(first["as_of"])
        is_open = a["status"] != "PASS"
        src = b if b["status"] != "PASS" else a
        issues.append({
            "issue_id": "DQI-" + b["id"], "rule": b["id"], "title": b["name"], "dimension": b["dimension"],
            "severity": b["severity"], "owner": b["owner"], "origin": src["origin"],
            "origin_layer": src.get("origin_layer", b["layer"]), "first_seen": first_seen.isoformat(),
            "status": "Open" if is_open else "Closed",
            "closed_on": None if is_open else after["as_of"],
            "age_days": (now - first_seen).days if is_open else None,
            "tat_days": None if is_open else (now - first_seen).days,
            "rows_at_detection": src["failed_rows"], "rows_now": a["failed_rows"],
            "value_at_risk_usd": src["value_at_risk_usd"],
            "closure_evidence": (f"{b['id']} re-run on {after['as_of']}: 0 failing rows" if not is_open
                                 else f"{b['id']} still failing on {after['as_of']}: {a['failed_rows']} rows ({a['status']})"),
        })
    open_ = [i for i in issues if i["status"] == "Open"]
    closed = [i for i in issues if i["status"] == "Closed"]
    mi = {
        "open": len(open_), "closed": len(closed),
        "avg_tat_days": round(sum(i["tat_days"] for i in closed) / len(closed), 1) if closed else None,
        "oldest_open_days": max((i["age_days"] for i in open_), default=None),
        "open_by_severity": {s: sum(1 for i in open_ if i["severity"] == s) for s in ("Critical", "High", "Medium", "Low")},
    }
    return {"as_of": after["as_of"], "mi": mi, "issues": issues}


def demo():
    manifest = generate(DATA)
    runs = {s: engine.run(DATA, s, RUN_DATES[s]) for s in ("v1", "v2")}
    register = build_register(runs["v1"], runs["v2"])
    OUT.mkdir(exist_ok=True)
    for s, r in runs.items():
        (OUT / f"run_{s}.json").write_text(json.dumps(_public(r), indent=2), encoding="utf-8")
    (OUT / "register.json").write_text(json.dumps(register, indent=2), encoding="utf-8")
    payload = {"generated_from": "python dq.py demo", "seed": manifest["seed"],
               "runs": {s: _public(r) for s, r in runs.items()}, "register": register,
               "mapping": _mapping_rows()}
    DASH.write_text("window.DQ_DATA = " + json.dumps(payload) + ";\n", encoding="utf-8")
    for s, r in runs.items():
        failed = [x["id"] for x in r["rules"] if x["status"] != "PASS"]
        print(f"{r['label']} ({r['as_of']}): {len(failed)} of {len(r['rules'])} rules not passing: {', '.join(failed)}")
    print(f"Register: {register['mi']['open']} open, {register['mi']['closed']} closed. Wrote {OUT} and {DASH}")
    return runs, register


def _mapping_rows():
    import csv
    with open(engine.CONFIG / "source_to_target.csv", newline="", encoding="utf-8") as f:
        return list(csv.DictReader(f))


def main():
    p = argparse.ArgumentParser(prog="dqtower")
    sub = p.add_subparsers(dest="cmd", required=True)
    sub.add_parser("demo")
    sub.add_parser("generate")
    r = sub.add_parser("run")
    r.add_argument("--scenario", choices=list(engine.SCENARIOS), default="v1")
    args = p.parse_args()
    if args.cmd == "demo":
        demo()
    elif args.cmd == "generate":
        m = generate(DATA)
        print(", ".join(f"{k}={v['count']}" for k, v in m["defects"].items()))
    else:
        if not (DATA / "src_transactions.csv").exists():
            generate(DATA)
        res = engine.run(DATA, args.scenario, RUN_DATES[args.scenario])
        for x in res["rules"]:
            print(f"{x['id']:8} {x['status']:4} {x['failed_rows']:5} rows  {x.get('origin_layer', '')}")


if __name__ == "__main__":
    main()
