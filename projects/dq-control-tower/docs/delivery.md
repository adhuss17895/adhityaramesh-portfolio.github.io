# Delivery: backlog, decisions and data contract

## Backlog
| ID | Story | Acceptance criteria | Req | Milestone | Status |
|---|---|---|---|---|---|
| B1 | As a reviewer I can regenerate the exact same data | AC-01: two generations with seed 42 are byte-identical | R1 | M1 data | Done |
| B2 | As a DQ analyst every planted defect is caught by the rule meant for it | AC-02: for each manifest defect, the rule's failing keys equal the manifest keys | R1, R2 | M2 rules | Done |
| B3 | As a DQ analyst I don't get false alarms | AC-03: SRC-006 and MAP-002 pass on defect data; every rule passes on clean data after the fix | R2 | M2 rules | Done |
| B4 | As a DQ lead thresholds separate warnings from failures | AC-04: SRC-005 (0.66%, limit 1%) is WARN; SRC-001 (1.32%, limit 0.5%) is FAIL | R3 | M2 rules | Done |
| B5 | As a DQ analyst I see where a target failure started | AC-05: TRN-001 → transformation; TRN-002 → source (SRC-001, SRC-004); TRN-003 → source (SRC-002); TRN-004 → mapping (MAP-001); TRN-005 → source (SRC-003); DWN-001 → source (SRC-005); origin counts add up to failing keys | R4 | M3 trace | Done |
| B6 | As a finance user I see source vs target by currency | AC-06: engine source counts equal an independent Python count from the CSV; before fix JPY does not balance | R5 | M4 recon | Done |
| B7 | As a DQ lead a fix is closed only on proof | AC-07: after fix, every non-source rule passes, all 9 currencies balance, quarantine = 55 rows (40 + 15), source rule counts unchanged | R5, R6 | M4 recon | Done |
| B8 | As a data owner I see ageing and TAT | AC-08: 5 open (age 7 d), 7 closed (TAT 7 d), passing rules not in register | R6 | M5 register | Done |
| B9 | As a reviewer I can explore results in a browser | AC-09: dashboard renders both runs, rule detail opens by click and Enter, register filters, no horizontal scroll at 390px | R7, R8 | M6 dashboard | Done (Firefox) |
| B10 | Published on the portfolio | AC-10: card in "Projects I built" links to the live dashboard and code; both load | R7 | M7 handoff | Pending PR merge |

## Milestones
M1 data → M2 rules → M3 trace → M4 recon → M5 register → M6 dashboard → M7 portfolio handoff.

## Architecture
```
generate.py ──> data/generated/*.csv + defects_manifest.json
                     │
engine.load ── SQLite (in memory) ── views.sql (spec: dedup, in-scope, expected USD)
                     │              └─ transform_v1.sql | transform_v2.sql  (+ status_map_v1|v2.csv)
engine.run_rules ─ config/rules.json (14 SQL rules) ─> failing keys per rule
engine.trace ──── config/source_to_target.csv (column lineage) ─> origin layer per failing key
engine.reconcile ─> by currency: source vs target + quarantine
__main__.demo ──> out/run_v1.json, out/run_v2.json, out/register.json, dashboard/data.js
dashboard/ (static HTML, CSS, JS) reads data.js
```

### How origin tracing works
For a failing rule, expand its columns through the mapping spec to every upstream column it depends on. Walk the layers in order (source, mapping, transformation, downstream). Any failing upstream rule that checks one of those columns and flags some of the same keys takes those keys. Keys no upstream rule explains are "introduced here". Example: TRN-001 (amount_usd wrong) also fails on duplicated JPY rows, but SRC-002 checks `txn_id`, which is not in amount_usd's lineage, so those keys stay with the transformation. That is covered by a test.

## Decisions and trade-offs
| Decision | Why | Rejected |
|---|---|---|
| Python standard library + SQLite | Runs anywhere with no installs; SQLite supports CTEs and window functions | DuckDB or pandas (extra installs, not needed at 3k rows); Great Expectations or Soda (would hide the logic this project is meant to show) |
| Rules as SQL in JSON config | Mirrors dbt tests and Soda checks; readable by a BA; portable | Rules in Python code |
| Rules return failing keys, not counts | Keys make tracing, value-at-risk and sampling possible | Count-only checks |
| Fix scenario as a second transform file | Shows closure validation honestly: same source data, different pipeline | Editing data to make checks pass |
| Source issues stay open after the fix | Realistic: the pipeline can contain source defects (dedupe, quarantine, UNKNOWN, restatement) but only the source owner can fix them | Marking everything green |
| Static dashboard with embedded JSON | Works on GitHub Pages and from a file, no server or keys | Power BI / Tableau (not viewable without accounts) |

## Data contract
| Table | Grain | Columns |
|---|---|---|
| `src_transactions` | one row per load event (replays possible) | txn_id, merchant_id (nullable), created_at (UTC ISO), amount_minor (int, minor units), currency, status, channel, loaded_at |
| `src_merchants` | merchant | merchant_id, merchant_name, country, mcc, onboarded_date |
| `ref_currencies` | currency | currency, minor_exponent (JPY 0, others 2), rate_to_usd (synthetic) |
| `ref_status_codes` | status | code, in_scope (1/0), description |
| `map_status` | source status | source_status, target_status (v1 lacks CHARGEBACK) |
| `tgt_payments` | payment (should be unique) | payment_id, merchant_id, merchant_country, payment_date, currency, amount_local, amount_usd, status, loaded_at |
| `qtn_payments` | quarantined payment | payment_id, reason |
| `rpt_settlement_lines` | settled payment in the daily report | payment_id, payment_date, currency, amount_usd |

Full column lineage: `config/source_to_target.csv` (also shown on the dashboard).

## Injected defects (seed 42)
| Defect | Rows | Layer | Caught by |
|---|---|---|---|
| Missing merchant_id | 40 | source | SRC-001 → TRN-002 |
| Replayed txn_id | 25 | source | SRC-002 → TRN-003 |
| Invalid currency code (US$, EURO, XXX) | 15 | source | SRC-003 → TRN-005 |
| Merchant not in master | 30 | source | SRC-004 → TRN-002 |
| Loaded 31-72 h late | 20 | source | SRC-005 → DWN-001 (19 of them were settled) |
| CHARGEBACK status not in the mapping | 18 | mapping | MAP-001 → TRN-004 |
| JPY divided by 100 (exponent is 0) | 461 payments | transformation | TRN-001 |

## Data provenance and reset
All data is generated by `src/dqtower/generate.py` with `random.Random(42)`. Merchant names are "Merchant 001" style; FX rates are round synthetic numbers. Reset: delete `data/generated/` and `out/`, then `python dq.py demo`.

## Portability note
Only SRC-005 uses a SQLite-specific function (`julianday`). On BigQuery it would be `TIMESTAMP_DIFF(loaded_at, created_at, HOUR) > 24`; on Snowflake `DATEDIFF('hour', created_at, loaded_at) > 24`.
