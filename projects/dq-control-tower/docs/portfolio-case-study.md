# Case study: Payments DQ Control Tower

Personal portfolio project, December 2026. Synthetic data; no employer data or systems.

## The problem
A settlement report is wrong. Is it the source system, the mapping spec, the pipeline code or the report itself? Data-quality BA roles ask for root cause across exactly those layers, source-to-target mapping, reconciliation and proof that a fix worked. I built a small, complete version of that control so I could show the method, not just describe it.

## What I did
- Wrote the source-to-target mapping spec for a payments feed (11 target columns, each with its source columns and business rule).
- Generated 3,025 synthetic payments with seven planted defects, recorded in a manifest so every check can be tested against a known answer.
- Wrote 14 SQL rules across six dimensions (completeness, validity, uniqueness, consistency, timeliness, accuracy) and four layers, each with an owner, severity and threshold.
- Built a tracer that uses the mapping spec's column lineage to say where each failure started.
- Reconciled source to target plus quarantine, by currency, on count and value.
- Ran the pipeline before and after a fix and built an issue register with ageing, turnaround and closure evidence.
- Published a dashboard that runs in any browser.

## Decisions
- **Rules return failing keys, not counts.** Keys let me trace a failure upstream, size its value and show samples.
- **Lineage plus key overlap for root cause.** A target rule is blamed on an upstream rule only if that rule flags the same rows *and* checks a column the target column is built from. Duplicated JPY rows fail the amount check too, but duplicates are a `txn_id` problem, not an `amount_usd` one, so the amount error stays with the transformation.
- **Source issues stay open after the fix.** The pipeline can contain them (de-duplicate, quarantine, keep unknown merchants as UNKNOWN, restate the report), but only the source owner can fix them. Turning everything green would have been dishonest.
- **Standard library only.** Anyone can run it with one command; the SQL ports to BigQuery or Snowflake with one function changed.

## Results (verified on synthetic data)
| | Before fix (3 Dec) | After fix (10 Dec) |
|---|---|---|
| Rules passing | 2 of 14 | 9 of 14 (the 5 failing are source issues with the source owner) |
| Currencies reconciled | 0 of 9 | 9 of 9 |
| USD misstated in target | $224,518 (mostly JPY divided by 100) | $0 |
| Payments missing from target or report | 89 | 0 |
| Planted defects caught with exact keys | 7 of 7 | – |
| Failures traced to the right layer | 6 of 6 | – |

15 automated tests cover these numbers. Dates are simulated review dates.

## Screenshots
- `assets/dashboard-before-fix.png`
- `assets/dashboard-after-fix.png`
- `assets/dashboard-mobile.png`

## Two-minute demo
1. Open the dashboard on "Before fix". Read the four tiles.
2. "Where the failures started": TRN-002 lost 70 payments; 40 trace to missing merchant ids and 30 to merchants not in the master. The inner join dropped them silently.
3. Click TRN-001: 461 JPY payments are 100× too small because the code divided every currency by 100.
4. Reconciliation: JPY is off by about $210,738.
5. Switch to "After fix". Everything outside the source passes and every currency balances.
6. Issue register: 7 closed with re-run evidence and a 7-day turnaround; 5 open with the source owner, aged 7 days.

## What I would do next
Run the same rules as dbt tests on BigQuery; add volume and freshness monitors; add an AI step that drafts the RCA note from the trace for an analyst to confirm (the "RCA Copilot" idea on my portfolio).
