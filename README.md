# Billing reconciliation

A fictional revenue operations investigation that compares approved quote and contract terms with orders, billing schedules, usage, posted invoices, and credits. PostgreSQL produces an evidence queue and checks that posted amounts reconcile. The pipeline uses a disposable database and rolls back its transaction.


The original SQL study found 12 issues across 13 fictional orders, including five confirmed discrepancies.

```mermaid
flowchart LR
  A[Sample charges and invoices] --> B[Input and identity controls]
  B --> C[Charge reconciliation]
  C --> D[Review queue and audit trace]
```

## Interactive charge review

Run the small browser demo locally (Node 20+ for tests):

```sh
node --test tests/engine.test.mjs
python -m http.server 8765
# Open http://localhost:8765/web/
```

Load clean or failing fictional charges, inspect discrepancies, and drop a posted invoice to prove the ingestion manifest detects missing records. The browser uses integer minor units, keeps currencies separate, and accepts no real customer data. The audit trace records fixture loads, input removal, control results, rule IDs and review decisions. It resets on fixture load and is not a durable audit log. Review decisions are session-only; the browser demonstration covers five charge-level checks, not every rule in the original PostgreSQL contract study.

## Original PostgreSQL investigation

## Review the case

- [Visual exception queue](https://arni1596.github.io/projects/q2i-review/)
- [Executive workbook](outputs/q2i_review.xlsx) with formulas linked to the reconciliation tab
- [Exception findings](outputs/exceptions.csv), [reconciliation](outputs/summary.csv), and [executed UAT](outputs/uat.csv)
- [Business requirements, relationship diagram and traceability](docs/requirements.md)
- [Investigation and decision framework](docs/investigation.md)

The sample exposes 12 findings across 13 fictional orders. Five discrepancies are confirmed, five are potential, and two are informational. The confirmed amounts total $77 in absolute differences. A possible duplicate adds $100 of potential exposure, measured before any credit matching. These amounts describe flags for review. Posted gross charges of $320 and $100 of credits reconcile to $220 net.

## Reproduce

Use Python 3.10 or later and the PostgreSQL command-line binaries. From the repository root:

```powershell
python run.py --psql 'C:/Program Files/PostgreSQL/18/bin/psql.exe'
```

Use your PostgreSQL installation path on other platforms. The runner builds a temporary, loopback-only PostgreSQL instance, loads [fictional SQL fixtures](sql/fixtures.sql), runs [the rules](sql/rules.sql), and fails on any mismatch between expected and actual [UAT results](sql/uat.sql). Successful runs generate the CSVs, workbook, and portable HTML review. Dollar amounts use USD. The source tables and posted history are never patched by the evaluator.

## Provenance and limitations

The fixture SQL was authored for this independent simulation. Customer names, identifiers, prices, dates and financial evidence are fictional. The schema is generic and the project has no Salesforce dependency. Ishani specified the workflow, business exceptions and review safeguards. AI assisted with implementation, documentation and testing.

The proration rule uses elapsed calendar days within the recorded period and excludes the period-end date. It assumes one represented amendment charge and an explicit reference. A production design would need effective-dated rate history, tax, currencies, verified posting keys, credits matched to charges and controls for multiple amendments. Rules cover only the documented scenarios.
