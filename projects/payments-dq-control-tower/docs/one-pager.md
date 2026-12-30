# Payments DQ Control Tower: one-pager

**Question:** can finance trust a month of real payment data?

**Data:** NYC TLC yellow taxi trip records, January 2025. 3,475,226 records, $89.01M charged, four vendors.

**Stack:** dbt (models and tests), DuckDB, Python for the results file, a static dashboard.

## Three numbers

- **32%** of trips have line items that don't add up to the total charged. That is $3.36M of gross error, which nets to only $0.12M.
- **−$225k** in refunds with no original sale. 11,195 records are held for review.
- **$89.22M** trusted January revenue, reconciled to the feed to the cent.

## What caused it

1. **A field-definition difference between vendors.** One vendor counts congestion and CBD fees inside `extra` and again in their own columns (570,481 trips, +$1.71M).
2. **Incomplete records.** Flex-fare trips arrive without itemised surcharges (540,149 trips, −$1.51M).
3. **Rule breaks in the feed.** These include the CBD fee charged before it existed, tips on cash trips, and impossible timestamps.

## What I did about it

- Wrote 15 data checks and 3 contract checks as dbt tests, each with an owner, priority and tolerance.
- Quarantined 11,361 records with a reason each. Nothing was deleted.
- Defined revenue from `total_amount`, not from summed line items.
- Proved it: feed = revenue + quarantine, the report ties to trusted trips daily, and ten independent tests recompute the numbers from the raw file.

## What I'd tell the business

- Agree one definition of `extra` with every vendor before using line items for anything.
- Ask vendors to itemise flex fares and to send the original trip for each orphan refund.
- Keep the contract checks in the pipeline so revenue can't drift silently.

Independent personal portfolio project on public data; not affiliated with the TLC.
