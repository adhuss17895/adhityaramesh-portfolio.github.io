# Payments DQ Control Tower

A data-quality control for a payments feed that moves from a source system, through a source-to-target mapping, into a target table and a daily settlement report. Fourteen SQL rules check it, each failure is traced to the layer where it started, source and target are reconciled by currency, and an issue only closes when a re-run proves the fix.

For data-quality and business analysts, and for reviewers who want to see how DQ root cause and closure work end to end.

**Live dashboard:** https://adhuss17895.github.io/adhityaramesh-portfolio.github.io/projects/dq-control-tower/dashboard/

> Personal portfolio project by Adhitya Ramesh. All data is synthetic, generated from a fixed seed, with defects planted on purpose. Review dates are simulated.

## Quickstart
Needs Python 3 (standard library only; tested on 3.14.6). No installs, no accounts.

```
python dq.py demo                      # regenerate data, run before and after fix, write out/ and dashboard/data.js
python -m unittest discover -s tests -v
python dq.py run --scenario v1         # rule-by-rule results for one run (v1 = before fix, v2 = after)
```
Open `dashboard/index.html` in a browser, or serve the folder (`python -m http.server`).

**Reset:** delete `data/generated/` and `out/`, then `python dq.py demo`. Output is identical every time.

## What's inside
| Path | Contents |
|---|---|
| `config/rules.json` | 14 rules: dimension, layer, severity, threshold, owner, columns, SQL |
| `config/source_to_target.csv` | Mapping spec and column lineage |
| `config/status_map_v1.csv`, `status_map_v2.csv` | Status value map before and after the fix |
| `sql/views.sql` | Spec views: de-duplicated source, in-scope payments, expected USD |
| `sql/transform_v1.sql`, `transform_v2.sql` | Pipeline before and after the fix |
| `src/dqtower/` | Data generator, rule engine, tracer, reconciliation, register, CLI |
| `data/generated/` | Generated CSVs and `defects_manifest.json` (ground truth) |
| `out/` | Run results and issue register as JSON |
| `dashboard/` | Static dashboard |
| `tests/` | 15 acceptance tests |
| `assets/` | Screenshots |

## Documentation
- [Product requirements](docs/prd.md)
- [Backlog, architecture, decisions and data contract](docs/delivery.md)
- [Verification](docs/verification.md)
- [Case study](docs/portfolio-case-study.md)

## Limitations
Lineage is read from a hand-written CSV; there is no anomaly detection, so it only finds what a rule asks about; SQL runs on SQLite (one rule uses `julianday`).
