# Billing exception workbench — resolution playbook

| Finding | Owner | Evidence / decision | Verification |
|---|---|---|---|
| Mid-period amendment | Billing Ops | approved effective date, day-count convention, expected vs posted amount | residual zero |
| Repeated charge | Billing Ops | obligation/charge identifiers; don't infer a duplicate from equal amount | verified separate lineage or approved adjusting credit |
| Ramp rate step-up | Deal Desk + Billing Ops | effective price and schedule, posted amount | schedule evidence and financial residual zero |
| Usage overage | Billing Ops | metered units, committed units, grace allowance, unit rate | residual zero |
| Open credit | AR | issued and applied credit records | application residual zero; no second credit |
| Rounding | Billing Ops | approved materiality policy and reason | exact adjusting amount and approval |
| Missing evidence | Deal Desk | source approval and reference | simulated source check |
| Open receivable | AR | payment evidence | outstanding residual zero |
| Billing cadence | Billing Ops | signed frequency and schedule | frequency control satisfied |
| Quote/order mismatch | Deal Desk | approved terms and order record | upstream delta zero |

Manual review can be appropriate for ambiguous exceptions. Deterministic triage
reduces repetitive identification effort but must preserve human judgment for
commercial disputes and policy approvals. A $5 limit is illustrative; tune on
historical reviewed data after measuring error costs. An engine or integration
change requires owners, acceptance tests, rollback plan and controlled pilot;
do not estimate recovery from synthetic discrepancies.

## Interview walkthrough (3–5 minutes)
1. Open **Expanded validation fixture**, filter for amendment proration, inspect evidence.
2. Propose a credit for only half the difference, add a reason, approve and apply it.
3. Re-run: case remains pending. Apply the remaining credit and re-run: verified closed.
4. Inspect a ramp deal to show that even a zero financial residual does not repair a stale schedule.
5. Switch to the 50,000-record synthetic simulation; review the separate exposure buckets.
6. Export the Excel workpaper and explain the workload assumptions, not promised savings.
