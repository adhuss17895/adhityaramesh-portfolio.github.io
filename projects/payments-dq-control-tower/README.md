# Can finance trust a month of taxi payments?

A data-quality audit of **3,475,226 real NYC yellow taxi payment records** (January 2025, $89.01M charged), built with **dbt and DuckDB**.

**[Live dashboard](https://adhuss17895.github.io/adhityaramesh-portfolio.github.io/projects/payments-dq-control-tower/dashboard/)** · [One-pager](docs/one-pager.md) · [90-second demo script](docs/demo-script.md)

![Dashboard](assets/dashboard-desktop.png)

## What I found

| Finding | Records | Money | Owner |
|---|---:|---:|---|
| Line items don't add up to the total charged | 1,111,807 (32%) | $3.36M gross error, only $0.12M net | Data BA |
| One vendor (Creative Mobile Technologies) counts congestion and CBD fees inside `extra` **and** in their own columns | 570,481 | line items overstate by $1.71M | Data BA + vendor |
| Flex-fare trips arrive with no passenger count, rate code, congestion or airport fee | 540,149 (15.5%) | line items understate by $1.51M | Vendor (83.6% Curb Mobility) |
| Refunds (negative charges) with no original sale to reverse | 11,195 | −$225,121 | Vendor (Curb Mobility) |
| Congestion-pricing (CBD) fee charged before it started on 5 Jan 2025 | 401 | | Vendor |
| Cash trips with a recorded tip (the TLC dictionary says cash tips aren't captured) | 189 | | Vendor |
| Trips that end before they start, last over 24 h, or fall outside January | 166 | | Vendor |

**Why it matters:** the two biggest errors run in opposite directions. A revenue figure rebuilt from line items is off by only $0.12M on $89M, small enough to wave through, yet it is wrong on a third of all trips. The fix is a definition, not a formula: revenue comes from `total_amount` (TLC: the total amount charged to passengers), and line items are used for analysis only.

**Outcome:** trusted January revenue of **$89,223,185.09** across 3,463,865 trips. 11,361 records worth −$218,158.29 sit in quarantine with a reason each. The feed reconciles to trusted revenue plus quarantine to the cent, and the daily report ties to trusted trips day by day.

## How it works

```
raw parquet ─► stg_trips ─► int_trip_checks ─┬─► qtn_trips (held back, with reason)
  (as published)  (no fixes)  (derived fields)   └─► fct_trip_revenue ─► rpt_daily_revenue
                                   │
                    15 data checks (dbt tests, failures stored)
                    3 contract checks (must pass or the build fails)
```

- **Data checks** (`tests/dq/`): validity, completeness, consistency, uniqueness and accuracy. Each is a dbt singular test with metadata for its check ID, layer, dimension, priority, tolerance and owner. They are set to `warn` because they describe the vendor feed, and failing rows are stored so every number traces back to trip IDs.
- **Mapping check** (`MAP-01`): shows that the vendor 1 gap is a field-definition difference. For every one of those 570,481 rows, the total matches exactly once congestion and CBD fees are not added a second time.
- **Reversal matching**: a negative record counts as a genuine refund when the same vendor sent a positive twin with the same pickup, drop-off, zones and the exact opposite total. 51,842 match; 11,195 don't.
- **Contract checks** (`tests/contract/`): feed = revenue + quarantine (count and dollars, no overlap); the daily report ties to trusted trips; no orphan refund reaches revenue. These are set to `error`.
- **Independent tests** (`pytests/`): ten tests recompute the headline numbers straight from the raw file with DuckDB, without the dbt models.

## Run it

```bash
python -m venv .venv
.venv/Scripts/pip install -r requirements.txt      # macOS/Linux: .venv/bin/pip
.venv/Scripts/python run.py                         # downloads the month (~60 MB) if missing, runs dbt build, writes results
.venv/Scripts/python -m unittest discover -s pytests -v
```

Results land in `results/results.json` and `dashboard/data.js`. Open `dashboard/index.html` through any static server.

Last run: `dbt build` PASS=16 WARN=14 ERROR=0; 10 of 10 independent tests pass.

## Scope and caveats

- The CBD fee depends on where a trip goes, so a zero fee after 5 January is not flagged as an error.
- "Still unexplained" (66,562 trips, net +$0.13M) is reported as an open item for vendors, not forced into a cause.
- The reversal match is exact. A refund for a partial amount would look like an orphan, which is why orphans are quarantined for review rather than deleted.
- The method was first proven on a controlled synthetic dataset with planted defects: [controlled test](https://adhuss17895.github.io/adhityaramesh-portfolio.github.io/projects/dq-control-tower/dashboard/).

## Data and licence

Data: [NYC Taxi & Limousine Commission trip record data](https://www.nyc.gov/site/tlc/about/tlc-trip-record-data.page), yellow taxi, January 2025, used as published. Field meanings follow the TLC yellow trip data dictionary. This is an independent personal portfolio project, not affiliated with or endorsed by the TLC or any vendor named. Code is MIT licensed.

Built by [Adhitya Ramesh](https://adhuss17895.github.io/adhityaramesh-portfolio.github.io/).
