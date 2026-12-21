# Quote-to-invoice exception review

[![Billing demo](https://github.com/arni1596/billing-reconciliation/actions/workflows/browser-demo.yml/badge.svg)](https://github.com/arni1596/billing-reconciliation/actions/workflows/browser-demo.yml)

**[Live Demo →](https://arni1596.github.io/projects/billing-reconciliation/)** Load a fictional exception set and inspect the expected amount, the posted amount, and the session review decision. The SQL case that produced the original queue is at [q2i-review](https://arni1596.github.io/projects/q2i-review/).

This tool takes fictional quote, contract, order, usage, invoice, and credit records and outputs a queue of billing exceptions plus a posted-amount reconciliation. It exists so a reviewer can see which charges do not match approved terms before anyone edits posted history.

![Exception queue with 12 charges, 4 findings, and the CH-00001 amount mismatch open](assets/exception-queue.png)

## Run It Locally

```sh
git clone https://github.com/arni1596/billing-reconciliation.git
cd billing-reconciliation && python3 -m pip install pytest
python3 -m pytest test_reports.py -q && node --test tests/engine.test.mjs
```

The committed CSVs and workbook are enough for those tests. Regenerating them needs PostgreSQL `psql`, `initdb`, and `pg_ctl` on PATH or via `--psql`, then `python3 run.py`. The browser demo is `python3 -m http.server 8765` and `http://localhost:8765/web/`.

## How It Works & Trade-offs

```mermaid
flowchart LR
  records[Quote, order, invoice records] --> sql[PostgreSQL rules R01-R10]
  sql --> uat[16 UAT scenarios]
  sql --> queue[Exception queue and workbook]
  charges[Browser charge list] --> engine[Integer-cent reconciliation]
  engine --> review[Session review decisions]
```

- `run.py` starts a throwaway PostgreSQL cluster on loopback, loads `sql/schema.sql` and `sql/fixtures.sql`, runs the views in `sql/rules.sql`, and fails if `sql/uat.sql` disagrees with the expected 16 scenarios. The transaction rolls back; source rows are not rewritten.
- Rules R01–R10 flag quote/order amount drift, schedule frequency, mid-period amendment proration, uninvoiced usage, repeated charge references, missing schedules, zero-dollar quotes, non-standard terms, retained credits, and missing or contradictory order evidence. Confirmed exposure on the sample is $77; a possible duplicate adds $100 of potential exposure. Posted gross $320 minus $100 credits equals $220 net.
- Proration uses elapsed calendar days in the recorded period and excludes the period-end date. It assumes one amendment charge and an explicit `amendment-<id>` reference. Tax, multi-currency SQL, effective-dated rate history, and credits matched back to charges are out of scope.
- The browser engine stores money as integer minor units, keeps currency totals separate, and rejects duplicate invoice IDs, blank IDs, non-integer amounts, and negative posted amounts. Review decisions live in the page session only.
- `workbook.py` writes `.xlsx` with the standard library. Formula cells on Overview point at the Reconciliation sheet so a reviewer can trace the headline totals.
- At larger volume the SQL runs as one transaction in a local cluster, the browser holds the full charge list in memory, and duplicate detection groups on charge reference plus amount. None of those paths paginate, stream, or lock against concurrent billing posts.

## Verification

```
$ python3 run.py
16 PostgreSQL UAT scenarios passed.

$ python3 -m pytest test_reports.py -q
....                                                                     [100%]
4 passed in 0.01s

$ node --test tests/engine.test.mjs
# tests 11
# pass 11
# fail 0
```

The `check` job in `.github/workflows/browser-demo.yml` also opens the local demo, selects a finding, and fails if the review trace or the 5,000-charge fixture breaks.
