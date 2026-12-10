# PRD: Payments DQ Control Tower

Status: shipped as a portfolio demo (stage `ready`). Owner: Adhitya Ramesh. Data: synthetic only.

## Problem
A payments feed travels from a core payments system (source), through a source-to-target mapping spec, into a transformed table (target) and on to a daily settlement report (downstream). When a number in the report is wrong, analysts lose days working out where it broke, and fixes are often marked done without proof. Data-quality BA and data analyst job postings I reviewed in December 2026 ask for exactly this: root cause across source, mapping, transformation and downstream; source-to-target mapping; DQ controls; reconciliation; closure validation; DQ MI with ageing and turnaround.

## Users and jobs to be done
| User | Job |
|---|---|
| DQ business analyst | "When a check fails, show me which layer introduced it and which rows, so I can send it to the right owner." |
| Data owner (source, mapping, pipeline, report) | "Tell me what is mine, how big it is and how long it has been open." |
| DQ lead / reviewer | "Prove a fix worked before the issue is closed." |
| Hiring manager (portfolio audience) | "Can this candidate reason about DQ end to end, not just write a query?" |

## Assumptions
- A1. Rules written as plain SQL that return failing keys are portable to BigQuery, Snowflake or dbt tests. (Reasonable; not tested on those engines.)
- A2. Column-level lineage can be read from the mapping spec. True here because the spec lists source columns per target column.
- A3. Synthetic data with injected defects is acceptable for a portfolio, if labelled. (Labelled on the dashboard and in every doc.)

## Goals and success criteria
| ID | Goal | Metric (formula, source) | Target | Result |
|---|---|---|---|---|
| G1 | Catch every injected defect | Recall = injected keys flagged by the expected rule / injected keys, from `defects_manifest.json` vs rule output | 100% | **100%** (7 of 7 defect types, exact key match; test AC-02) |
| G2 | No false alarms | Rules failing on clean data after the fix | 0 | **0** (AC-03) |
| G3 | Correct origin layer | Target/downstream failures whose traced origin equals the expected layer / all such failures | 100% | **6 of 6** (AC-05) |
| G4 | Reconciliation that proves a fix | Currencies balanced after fix / currencies | 9 of 9 | **9 of 9**; before fix 0 of 9 (AC-06, AC-07) |
| G5 | DQ MI | Register shows open/closed, ageing, TAT per issue | Present | Present (AC-08) |
| G6 | Anyone can reproduce | Steps from clean clone to dashboard | One command, no installs | `python dq.py demo` with the Python 3 standard library (tested on 3.14.6) |

These are verified results on synthetic data, not business impact. No time or money saved is claimed.

## Scope
In: seeded data generator with 7 defect types; 14 SQL rules across 6 dimensions and 4 layers; lineage-based origin tracing; reconciliation by currency; two transform versions (before and after fix); issue register with ageing and TAT; static dashboard; unit tests.

Non-goals: anomaly detection or ML monitors; scheduling or alerting; a live database or cloud warehouse; editing rules from the UI; real merchant or customer data.

## User journey
1. Open the dashboard on "Before fix (3 Dec)". Headline tiles show 2 of 14 rules passing, 0 of 9 currencies reconciled, USD misstated, payments missing.
2. "Where the failures started" shows each failing target or report rule and the layer it traces to (for example TRN-002 → source via SRC-001 and SRC-004).
3. Select a rule to read its SQL, threshold, owner, value affected and sample keys.
4. Check reconciliation by currency (JPY is off by about $210k: the exponent bug).
5. Switch to "After fix (10 Dec)". Mapping, transformation and downstream rules pass; currencies reconcile; source rules stay open with the source owner.
6. Read the issue register: 7 closed with closure evidence and 7-day TAT, 5 open with 7-day age.

Alternate and failure paths: if `data.js` is missing, the page says how to rebuild it; with JavaScript off, a notice points to `out/`. A rule that finds nothing shows "Nothing to trace". When only source rules fail, the trace table explains how the pipeline contains them.

## Requirements
| ID | Requirement |
|---|---|
| R1 | Generate the same data every time from seed 42, with a manifest of every injected defect and its keys. |
| R2 | Store rules as config (id, dimension, layer, severity, threshold, owner, columns, SQL, population). |
| R3 | Status: PASS at 0 failures, WARN at or under threshold, FAIL above. |
| R4 | Trace each failing rule to the earliest upstream layer that flags the same keys on a column in its lineage; unexplained keys originate in the rule's own layer. |
| R5 | Reconcile source in-scope payments to target plus quarantine by currency, counts and value. |
| R6 | Run the pipeline before and after the fix and build an issue register with ageing, TAT and closure evidence. |
| R7 | Dashboard: run switch, headline tiles, origin view, dimension scorecard, reconciliation, rule drill-down with SQL, register with filter, mapping spec. Keyboard usable, responsive to 390px. |
| R8 | Label all data as synthetic and all dates as simulated. |

## Risks
| Risk | Mitigation |
|---|---|
| Looks like a toy because defects are planted | Tests check exact keys against a manifest, and the lineage tracing is general, not hard-coded per defect. Interview guide covers how it would work on real data. |
| Lineage from a CSV spec is simpler than real lineage tools | Stated as a limitation; the method (column lineage + key overlap) is the same idea. |
| Could be read as employer work | Every surface says personal portfolio work on synthetic data. |
| SQLite dialect differs from BigQuery/Snowflake | Rules use standard SQL (CTEs, window functions); `julianday` in SRC-005 is the one SQLite-specific function, noted in delivery.md. |
