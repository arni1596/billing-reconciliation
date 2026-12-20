# Quote-to-invoice reconciliation

## What it does

Compares approved commercial terms with orders, invoice charges and credits. A browser review exposes discrepancies and the original PostgreSQL case produces an Excel evidence queue.

## Quickstart

```sh
node --version && python --version
python -m http.server 8765
node --test tests/engine.test.mjs
```

## Architecture & trade-offs

The browser checks five charge-level controls with integer minor units, keeping currencies separate; it uses fictional fixtures, session-only review decisions and a resettable audit trace. For the SQL study separately install PostgreSQL and run `python run.py --psql /path/to/psql`; it uses a disposable database. Scope and proration assumptions are in [requirements](docs/requirements.md) and [investigation](docs/investigation.md).

## Live demo / proof

[Interactive charge review](https://arni1596.github.io/projects/q2i-review/) (local: http://localhost:8765/web/) · [Executed SQL UAT](outputs/uat.csv) · [Workbook](outputs/q2i_review.xlsx). The original fictional sample found five confirmed discrepancies among 13 orders.
