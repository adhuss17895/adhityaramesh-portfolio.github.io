"""Acceptance tests. Run from the project root:  python -m unittest discover -s tests -v"""
import csv
import hashlib
import json
import sys
import tempfile
import unittest
from collections import Counter
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "src"))

from dqtower import engine  # noqa: E402
from dqtower.__main__ import build_register  # noqa: E402
from dqtower.generate import DEFECTS, generate  # noqa: E402

IN_SCOPE = {"CAPTURED", "REFUNDED", "PENDING", "CHARGEBACK"}


def _digest(folder):
    h = hashlib.sha256()
    for p in sorted(Path(folder).glob("*")):
        h.update(p.read_bytes())
    return h.hexdigest()


class Base(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.tmp = tempfile.TemporaryDirectory()
        cls.data = Path(cls.tmp.name) / "data"
        cls.manifest = generate(cls.data)
        cls.v1 = engine.run(cls.data, "v1", "2026-12-03")
        cls.v2 = engine.run(cls.data, "v2", "2026-12-10")
        cls.r1 = {r["id"]: r for r in cls.v1["rules"]}
        cls.r2 = {r["id"]: r for r in cls.v2["rules"]}

    @classmethod
    def tearDownClass(cls):
        cls.tmp.cleanup()


class TestGenerator(Base):
    def test_seeded_output_is_reproducible(self):  # AC-01
        with tempfile.TemporaryDirectory() as other:
            generate(other)
            self.assertEqual(_digest(self.data), _digest(other))

    def test_manifest_counts_match_config(self):
        for name, n in DEFECTS.items():
            self.assertEqual(self.manifest["defects"][name]["count"], n, name)


class TestDetection(Base):
    def test_every_injected_defect_is_caught_by_its_rule_with_exact_keys(self):  # AC-02
        for name, d in self.manifest["defects"].items():
            with self.subTest(defect=name):
                self.assertEqual(self.r1[d["rule"]]["_keys"], d["keys"])

    def test_no_false_positives_on_rules_without_injected_defects(self):  # AC-03
        for rid in ("SRC-006", "MAP-002"):
            self.assertEqual(self.r1[rid]["status"], "PASS", rid)

    def test_threshold_gives_warn_below_and_fail_above(self):  # AC-04
        self.assertEqual(self.r1["SRC-005"]["status"], "WARN")  # 20 / 3025 = 0.66% under 1%
        self.assertEqual(self.r1["SRC-001"]["status"], "FAIL")  # 40 / 3025 = 1.3% over 0.5%

    def test_clean_data_passes_every_rule_after_fix(self):  # AC-03
        with tempfile.TemporaryDirectory() as clean:
            generate(clean, defects={k: 0 for k in DEFECTS})
            res = engine.run(clean, "v2", "2026-12-10")
            self.assertEqual([r["id"] for r in res["rules"] if r["status"] != "PASS"], [])


class TestRootCause(Base):
    def test_target_failures_trace_to_the_layer_that_introduced_them(self):  # AC-05
        expected = {
            "TRN-001": [("transformation", "TRN-001")],
            "TRN-002": [("source", "SRC-001"), ("source", "SRC-004")],
            "TRN-003": [("source", "SRC-002")],
            "TRN-004": [("mapping", "MAP-001")],
            "TRN-005": [("source", "SRC-003")],
            "DWN-001": [("source", "SRC-005")],
        }
        for rid, origins in expected.items():
            with self.subTest(rule=rid):
                got = [(o["layer"], o["rule"]) for o in self.r1[rid]["origin"]]
                self.assertEqual(got, origins)
                self.assertEqual(sum(o["keys"] for o in self.r1[rid]["origin"]), self.r1[rid]["failed_keys"])

    def test_accuracy_failures_are_not_blamed_on_duplicates(self):
        # Duplicated JPY rows fail TRN-001 too, but txn_id is not in amount_usd's lineage.
        jpy = set(self.manifest["defects"]["jpy_exponent"]["keys"])
        dup = set(self.manifest["defects"]["duplicate_txn"]["keys"])
        self.assertTrue(jpy & dup, "fixture should include duplicated JPY rows")
        self.assertEqual(self.r1["TRN-001"]["origin_layer"], "transformation")

    def test_downstream_break_is_the_late_settled_rows(self):
        with open(self.data / "src_transactions.csv", newline="", encoding="utf-8") as f:
            status = {r["txn_id"]: r["status"] for r in csv.DictReader(f)}
        late_settled = sorted(k for k in self.manifest["defects"]["late_arrival"]["keys"] if status[k] == "CAPTURED")
        self.assertEqual(self.r1["DWN-001"]["_keys"], late_settled)


class TestReconciliation(Base):
    def _source_counts(self):
        seen, counts = set(), Counter()
        with open(self.data / "src_transactions.csv", newline="", encoding="utf-8") as f:
            for r in csv.DictReader(f):
                if r["status"] in IN_SCOPE and r["txn_id"] not in seen:
                    seen.add(r["txn_id"])
                    counts[r["currency"]] += 1
        return counts

    def test_source_counts_match_an_independent_python_count(self):  # AC-06
        py = self._source_counts()
        for run in (self.v1, self.v2):
            self.assertEqual({r["currency"]: r["source_count"] for r in run["reconciliation"]}, dict(py))

    def test_before_fix_does_not_balance_and_after_fix_does(self):  # AC-06, AC-07
        self.assertFalse(any(r["balanced"] for r in self.v1["reconciliation"] if r["currency"] == "JPY"))
        self.assertTrue(all(r["balanced"] for r in self.v2["reconciliation"]))
        self.assertEqual(sum(r["quarantine_count"] for r in self.v2["reconciliation"]),
                         DEFECTS["null_merchant"] + DEFECTS["invalid_currency"])


class TestClosure(Base):
    def test_fix_closes_mapping_transformation_and_downstream_rules(self):  # AC-07
        for rid, r in self.r2.items():
            if r["layer"] != "source":
                self.assertEqual(r["status"], "PASS", rid)

    def test_source_issues_stay_open_with_unchanged_counts(self):  # AC-07
        for rid in ("SRC-001", "SRC-002", "SRC-003", "SRC-004", "SRC-005"):
            self.assertEqual(self.r2[rid]["failed_rows"], self.r1[rid]["failed_rows"], rid)

    def test_register_ageing_and_tat(self):  # AC-08
        reg = build_register(self.v1, self.v2)
        by = {i["rule"]: i for i in reg["issues"]}
        self.assertEqual(by["TRN-001"]["status"], "Closed")
        self.assertEqual(by["TRN-001"]["tat_days"], 7)
        self.assertEqual(by["SRC-001"]["status"], "Open")
        self.assertEqual(by["SRC-001"]["age_days"], 7)
        self.assertEqual(reg["mi"], {"open": 5, "closed": 7, "avg_tat_days": 7.0, "oldest_open_days": 7,
                                     "open_by_severity": {"Critical": 0, "High": 3, "Medium": 2, "Low": 0}})
        self.assertNotIn("SRC-006", by)

    def test_output_is_json_serialisable_without_internal_keys(self):
        from dqtower.__main__ import _public
        text = json.dumps(_public(self.v1))
        self.assertNotIn('"_keys"', text)


if __name__ == "__main__":
    unittest.main()
