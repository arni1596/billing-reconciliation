# Billing Exception Workbench

[Live workbench](https://arni1596.github.io/projects/billing-reconciliation/workbench/)

![Billing Exception Workbench — validation queue, source evidence and resolution form](docs/images/workbench-overview.png)

## Commercial Failure Modes Modeled

| Failure mode | Source-of-truth rule | Downstream AR / GL consequence |
|---|---|---|
| Mid-term proration | Approved amendment dates and contract day-count basis (Actual/365, Actual/366, 30E/360). | Overbilling requires a credit; underbilling requires a catch-up invoice. |
| Repeated charge vs. co-term expansion | Charge reference and approved obligation lineage, not matching amount and date alone. | Duplicate billing overstates AR; suppressing a distinct expansion understates billing. |
| Ramp rate step-up | Contracted rate, quantity and effective period. | A missed increase leaves billing and AR below the contracted amount. |
| Usage grace allowance | Committed units, contractual grace buffer and overage rate. | Charging waived usage inflates AR; missing billable usage leaves an unbilled balance. |
| Unapplied credit memo | Issued credit less applied credit against the receivable. | An open credit must be applied, not issued again; gross posted invoices stay intact. |
| Rounding threshold | Configured materiality policy and an explicit approval reference. | An approved write-off records an adjustment; small balances are not silently cleared. |

## Control Architecture

Contract/Amendment → Billing Schedule → Posted Invoice. Reconciliation compares approved obligations with scheduled and posted charges using integer minor units in the browser, checked against Python Decimal and PostgreSQL NUMERIC.

A proposed adjustment enters Pending Verification. Approval and application append simulated events; they never overwrite the posted invoice. Re-run reconciliation against the original evidence and applied adjustments. A case becomes Verified Closed only when residual variance is $0.00 and its source controls pass (for example, the corrected ramp schedule). Open residual is the sum of quantified rule-level variances, not a revenue recovery estimate. The static workbench stores its simulated workflow in the browser session.

![Verified closure of C-000004 after a $5,000 credit and reconciliation re-run](docs/images/workbench-verified-closed.png)

In C-000004, an approved $5,000 obligation was posted twice. A $5,000 credit reduces the open signed residual from +$6,255.05 to +$1,255.05; the original posted total stays $32,566.08.

## Datasets & Local Verification

| Dataset | Records | Control totals |
|---|---:|---|
| Validation | 12 | $28,077.86 expected; $32,566.08 posted; +$6,255.05 open signed residual |
| Enterprise | 50,000 | Seeded synthetic batch |
| Stress Fixture | 15 | Boundary and negative-control cases |

The original 16 PostgreSQL UAT cases, $77 baseline, CSV reports and Excel export remain in the repository.

Run from the repository root with Python 3, Node.js 24 and PostgreSQL installed:

```sh
python3 -m pip install pytest
python3 run.py
python3 run_intake.py
python3 -m pytest test_reports.py -q
python3 scripts/verify_workbench.py --psql "$(command -v psql)"
node scripts/build_workbench.mjs --check
node --test tests/engine.test.mjs tests/workbench.test.mjs
npm install --no-save --no-package-lock playwright@1.55.0 @sparticuz/chromium@140.0.0
mkdir -p projects/billing-reconciliation/workbench
cp web/workbench/index.html projects/billing-reconciliation/workbench/
python3 -m http.server 8765 --bind 127.0.0.1
```

With the server running, open [the local workbench](http://127.0.0.1:8765/projects/billing-reconciliation/workbench/) and run in another terminal:

```sh
node tests/browser.mjs
node tests/workbench-browser.mjs
node scripts/capture_workbench.mjs
```

The capture script checks the initial and verified-closed totals and writes both README images at 1440×900 CSS pixels, 2× device scale.
