# Verification

Run on 10 Dec 2026, Windows 11, Python 3.14.6, Firefox (the user's install, driven through the Firefox MCP).

## Traceability
| Req | Acceptance | Test or check | Result |
|---|---|---|---|
| R1 | AC-01 | `test_seeded_output_is_reproducible`, `test_manifest_counts_match_config` | Pass |
| R2 | AC-02 | `test_every_injected_defect_is_caught_by_its_rule_with_exact_keys` (7 defect types) | Pass |
| R2 | AC-03 | `test_no_false_positives_on_rules_without_injected_defects`, `test_clean_data_passes_every_rule_after_fix` | Pass |
| R3 | AC-04 | `test_threshold_gives_warn_below_and_fail_above` | Pass |
| R4 | AC-05 | `test_target_failures_trace_to_the_layer_that_introduced_them`, `test_accuracy_failures_are_not_blamed_on_duplicates`, `test_downstream_break_is_the_late_settled_rows` | Pass |
| R5 | AC-06 | `test_source_counts_match_an_independent_python_count`, `test_before_fix_does_not_balance_and_after_fix_does` | Pass |
| R5, R6 | AC-07 | `test_fix_closes_mapping_transformation_and_downstream_rules`, `test_source_issues_stay_open_with_unchanged_counts` | Pass |
| R6 | AC-08 | `test_register_ageing_and_tat` | Pass |
| R6 | – | `test_output_is_json_serialisable_without_internal_keys` | Pass |
| R7, R8 | AC-09 | Manual in Firefox, below | Pass |
| R7 | AC-10 | Portfolio card and links, local Firefox check; live check after merge | Local pass; live pending merge |

## Commands run
```
rm -rf data/generated out
python dq.py demo
  Before fix (2026-12-03): 12 of 14 rules not passing: SRC-001 … DWN-001
  After fix (2026-12-10): 5 of 14 rules not passing: SRC-001, SRC-002, SRC-003, SRC-004, SRC-005
  Register: 5 open, 7 closed.
python -m unittest discover -s tests -v
  Ran 15 tests … OK
```

## Firefox checks (served with `python -m http.server` from the portfolio repo root, same paths as GitHub Pages)
| Check | How | Result |
|---|---|---|
| Before-fix run renders | Full-page screenshot `assets/dashboard-before-fix.png` | 2/14 rules, 0/9 currencies, $224,518 misstated, 89 payments missing; all sections drawn |
| Switch to after fix | Click "After fix" | 9/14 rules, 9/9 reconciled, $0, 0 missing; `aria-pressed` updates; screenshot `assets/dashboard-after-fix.png` |
| Rule drill-down by keyboard | Focus SRC-005 row, press Enter | Detail opens, receives focus, shows WARN 0.66% vs 1% limit, SQL and sample keys |
| Register filter | Click Closed, then Open | 7 rows, then 5 rows |
| Mobile 390px | Viewport 390×844 | Found horizontal overflow (page 669px wide) from a grid item; fixed with `min-width: 0`; re-checked: page 390px wide, tables scroll inside their own frame; screenshot `assets/dashboard-mobile.png` |
| Wrapped currency value | Desktop screenshot | "−$210,738" wrapped onto two lines; fixed with `white-space: nowrap` on numeric cells |
| Portfolio card | Local portfolio index, Projects grid | Card shows; filter counts 11 / 5 / 6; links resolve locally |

## Defects found and fixed during QA
1. Test checked for `_keys` as a substring and matched `sample_keys`; fixed the test to look for the JSON key `"_keys"`.
2. `origin_layer` read "mixed: source" when two source rules shared a failure; now reads "source".
3. Mobile overflow and wrapped numbers (above).
4. The "only source rules failing" message said quarantine handled every source issue; reworded to list how each is contained.

## Gaps
- No independent QA reviewer; checks were run by the builder.
- Not run on BigQuery, Snowflake or dbt; portability is argued in delivery.md, not tested.
- Screen-reader pass not done; semantics (captions, labelled groups, `aria-pressed`, `aria-live` summary) are in place but unverified with NVDA.
- Live GitHub Pages link can only be checked after the pull request is merged.
