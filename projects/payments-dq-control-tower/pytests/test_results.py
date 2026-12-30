"""Independent checks: recompute the headline numbers straight from the raw parquet with DuckDB
(no dbt models involved) and compare them with results/results.json.

    python -m unittest discover -s pytests -v      (after python run.py)
"""
import json
import unittest
from pathlib import Path

import duckdb

ROOT = Path(__file__).resolve().parents[1]
RAW = (ROOT / "data" / "raw" / "yellow_tripdata_2025-01.parquet").as_posix()
RESULTS = json.loads((ROOT / "results" / "results.json").read_text(encoding="utf-8"))
H = RESULTS["headline"]
CHECKS = {c["id"]: c for c in RESULTS["checks"]}


class Base(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.con = duckdb.connect()
        cls.con.execute(f"create view raw as select * from read_parquet('{RAW}')")

    def one(self, sql):
        return self.con.execute(sql).fetchone()


class TestFeed(Base):
    def test_row_count_and_amount_match_raw_file(self):
        n, amt = self.one("select count(*), round(sum(total_amount), 2) from raw")
        self.assertEqual(H["feed"]["rows"], n)
        self.assertAlmostEqual(H["feed"]["amount"], amt, places=2)

    def test_feed_reconciles_to_trusted_plus_quarantine(self):
        self.assertEqual(H["trusted"]["rows"] + H["quarantine"]["rows"], H["feed"]["rows"])
        self.assertAlmostEqual(H["trusted"]["amount"] + H["quarantine"]["amount"], H["feed"]["amount"], places=1)

    def test_daily_report_equals_trusted_total(self):
        self.assertAlmostEqual(H["trusted"]["report_amount"], H["trusted"]["amount"], places=2)

    def test_contract_checks_pass(self):
        for cid in ("CTR-01", "CTR-02", "CTR-03"):
            self.assertEqual(CHECKS[cid]["status"], "PASS", cid)


class TestFindings(Base):
    def test_simple_source_checks_match_raw_counts(self):
        cases = {
            "SRC-01": "tpep_pickup_datetime < '2025-01-01' or tpep_pickup_datetime >= '2025-02-01'",
            "SRC-02": "tpep_dropoff_datetime < tpep_pickup_datetime",
            "SRC-04": "trip_distance > 200",
            "SRC-08": "payment_type = 5",
            "SRC-10": "payment_type = 2 and tip_amount > 0",
            "SRC-11": "tpep_pickup_datetime < '2025-01-05' and cbd_congestion_fee <> 0",
        }
        for cid, where in cases.items():
            with self.subTest(check=cid):
                self.assertEqual(CHECKS[cid]["rows"], self.one(f"select count(*) from raw where {where}")[0])

    def test_vendor_rule_explains_its_rows_and_only_vendor_1(self):
        # Naive sum is off by exactly congestion + CBD on these rows, and they are all vendor 1.
        n = self.one("""
            select count(*) from raw
            where VendorID = 1 and payment_type <> 0
              and abs(total_amount - (fare_amount+extra+mta_tax+tip_amount+tolls_amount+improvement_surcharge
                    +coalesce(congestion_surcharge,0)+coalesce(Airport_fee,0)+coalesce(cbd_congestion_fee,0))) > 0.01
              and abs(total_amount - (fare_amount+extra+mta_tax+tip_amount+tolls_amount+improvement_surcharge
                    +coalesce(Airport_fee,0))) <= 0.01""")[0]
        self.assertEqual(CHECKS["MAP-01"]["rows"], n)
        self.assertEqual([v["vendor"] for v in CHECKS["MAP-01"]["by_vendor"]], ["Creative Mobile Technologies"])

    def test_mismatch_buckets_add_up(self):
        li = H["line_items"]
        self.assertEqual(li["vendor_rule"]["rows"] + li["flex"]["rows"] + li["unexplained"]["rows"], li["mismatch_rows"])

    def test_reversal_split_adds_up_to_all_negative_rows(self):
        n, amt = self.one("select count(*), round(sum(total_amount), 2) from raw where total_amount < 0")
        r = H["reversals"]
        self.assertEqual(r["paired"]["rows"] + r["unpaired"]["rows"], n)
        self.assertAlmostEqual(r["paired"]["amount"] + r["unpaired"]["amount"], amt, places=1)

    def test_flex_rows_are_exactly_payment_type_zero(self):
        self.assertEqual(CHECKS["SRC-09"]["rows"], self.one("select count(*) from raw where payment_type = 0")[0])

    def test_naive_overstatement_is_net_of_two_opposite_errors(self):
        li = H["line_items"]
        net = li["vendor_rule"]["overstated"] + li["flex"]["overstated"] + li["unexplained"]["overstated"]
        # Naive report sums line items on every raw row; trusted removes quarantine. The gap between them
        # is the net line-item error plus the (negative) quarantined amount: naive - (feed - qtn) = net + qtn.
        self.assertAlmostEqual(H["naive_report"]["overstated_vs_trusted"], net + H["quarantine"]["amount"], delta=1.0)


if __name__ == "__main__":
    unittest.main()
