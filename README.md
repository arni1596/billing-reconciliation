# Billing Exception Workbench

[Open the interactive workbench](https://arni1596.github.io/projects/billing-reconciliation/workbench/) · [Resolution playbook](docs/RESOLUTION_PLAYBOOK.md) · [Design decisions](docs/DECISIONS.md)

A billing analyst needs evidence that a proposed correction actually reconciles, not just a flag or a status button. The workbench pairs an expanded 12-record fixture, a 15-record synthetic stress fixture and a seeded 50,000-record simulation with an evidence inspector, approval/application steps, rule-specific re-verification and a downloadable Excel workpaper. Original posted amounts are preserved. All data is fictional; session events and approvals are simulation-only.

Generate the self-contained Pages artifact with `node scripts/build_workbench.mjs` (CI checks it is current). The embedded baseline is available before JavaScript executes; no workbench asset fetches are required. Run `python3 -m http.server 8765` and open `http://localhost:8765/web/workbench/`. Verify with `node --test tests/engine.test.mjs tests/workbench.test.mjs` and `python3 scripts/verify_workbench.py`. For independent PostgreSQL parity, pass `--psql /path/to/psql` to the latter. The browser cannot query PostgreSQL on static GitHub Pages. The original 16-case $77 fixture and its workbook remain unchanged below.

## Original quote-to-invoice exception review

This tool takes fictional quote, contract, order, usage, invoice, and credit records and outputs a queue of billing exceptions plus a posted-amount reconciliation. It exists so a reviewer can see which charges do not match approved terms before anyone edits posted history.

## Run It Locally

```sh
git clone https://github.com/arni1596/billing-reconciliation.git
cd billing-reconciliation && python3 -m pip install pytest
python3 -m pytest test_reports.py -q && node --test tests/engine.test.mjs
```

The committed CSVs and workbook are enough for those tests. Regenerating them needs PostgreSQL `psql`, `initdb`, and `pg_ctl` on PATH or via `--psql`, then `python3 run.py`. The browser demo is `python3 -m http.server 8765` and `http://localhost:8765/web/`.

## How It Works & Trade-offs

- `run.py` starts a throwaway PostgreSQL cluster on loopback, loads `sql/schema.sql` and `sql/fixtures.sql`, runs the views in `sql/rules.sql`, and fails if `sql/uat.sql` disagrees with the expected 16 scenarios. The transaction rolls back; source rows are not rewritten.
- Rules R01–R10 flag quote/order amount drift, schedule frequency, mid-period amendment proration, uninvoiced usage, repeated charge references, missing schedules, zero-dollar quotes, non-standard terms, retained credits, and missing or contradictory order evidence. Confirmed exposure on the sample is $77; a possible duplicate adds $100 of potential exposure. Posted gross $320 minus $100 credits equals $220 net.
- Proration uses elapsed calendar days in the recorded period and excludes the period-end date. It assumes one amendment charge and an explicit `amendment-<id>` reference. Tax, multi-currency SQL, effective-dated rate history, and credits matched back to charges are out of scope.
- The browser engine in `web/engine.mjs` stores money as integer minor units, keeps currency totals separate, and rejects duplicate invoice IDs, blank IDs, non-integer amounts, and negative posted amounts. A partial payment shows up as an amount mismatch. Review decisions live in the page session only.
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

Original SQL fixture: [https://arni1596.github.io/projects/q2i-review/](https://arni1596.github.io/projects/q2i-review/)

The [lead-to-account review](docs/intake.md) extends the investigation upstream. It reproduces six routing, data-quality and conversion findings from six fictional leads, including one clean conversion, and tests recovery after a rolled-back run. The billing and intake findings are separate evidence queues; no billing discrepancy is attributed to a lead without a verified record link.
