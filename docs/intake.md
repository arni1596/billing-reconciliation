# Revenue Operations Exception Management

A converted lead can send an order into the wrong account hierarchy. Missing routing attributes can delay follow-up and an ambiguous match can misdirect later billing. This study uses six intentionally different intake records to show which decisions are safe to flag and which need a person. The billing controls use the separate PostgreSQL quote-to-invoice fixture. Both are fictional.

**Current state** · Lead arrives → routing and matching occur in different systems → reviewer compares records manually → conversion can proceed with unresolved discrepancies.

**Proposed state** · Validate native attributes → compare explicit routing inputs and normalized account candidates → record a review item → resolve or hold → release validated account associations downstream. Billing follows its own reconciliation checks across quote, order, schedule, invoice and credit. A lead finding alone does not prove a billing error.

| Requirement and user story | Rule and acceptance evidence |
| --- | --- |
| As intake owner, I need to see records missing attributes required for routing. | L5 yields MISSING_ATTRIBUTE. No default route is invented. |
| As CRM reviewer, I need all plausible accounts and the ability to withhold a match. | L2 retains both candidate IDs. L3 is unmatched. No records are merged. |
| As queue owner, I need to identify bad assignments and unsupported regions. | L4 yields ROUTE_MISMATCH. L6 yields UNMAPPED_ROUTE. |
| As conversion reviewer, I need to compare the expected account and the actual account. | L4 also yields CONVERSION_MISMATCH. Clean L1 yields no item. |
| As release owner, I need reruns to preserve the queue and failed writes to recover. | Savepoint rollback leaves zero items, retry recreates six, identical replay adds zero. |

Priority 1 means an account identity or conversion association could be wrong. Priority 2 means an operator needs more routing or record evidence. Investigate by priority, then lead ID and rule. A reviewer uses authenticated source records to accept a correction, request evidence, or close without action. The replay stores a first-seen finding and evidence keyed by lead and rule. It uses immutable fixture inputs. A separate reviewer event records a hold with a reason and timestamp, and the regression check confirms a rerun preserves it. Production needs run IDs, policy versions and enforced reviewer write permissions. The replay has no write path to Salesforce and does not implement a reviewer authorization screen.

## Run and recover

Use Python 3.10+ and the PostgreSQL command-line binaries. Run:

```text
python run_intake.py --psql /path/to/psql
```

The runner reuses the disposable cluster from the billing workflow. The PostgreSQL script tests rollback, recovery, rerun idempotency, exact equality to the expected findings, and evidence completeness for the ambiguous match. It prints prioritized findings and PostgreSQL EXPLAIN ANALYZE execution time so reviewers can measure the query on their own machine. A six-lead fixture gives no evidence about production throughput.

## Salesforce design for a sandbox

1. Use a validation rule scoped to the stage that requires regional routing data. Permit a controlled integration bypass through a custom permission and separately monitor its use.
2. Configure an active matching rule on vetted, normalized CRM identifiers and a duplicate rule with Alert or Block according to the conversion path. Shared email domains are a candidate signal in the demo. Establish acceptance fixtures with legal entity IDs, known aliases and shared domains before choosing a production key. Cross-object duplicate rules do not fire during lead conversion. Verify the conversion settings and put an explicit review gate before conversion if cross-object matching is required. [Salesforce lead-conversion considerations](https://help.salesforce.com/s/articleView?id=sf.leads_notes.htm&language=en_US&type=0).
3. Trigger a Flow after save on relevant Lead changes. Store supported regional routing in custom metadata. For a deterministic lead route, compare the expected queue and the actual owner and create an exception keyed by producer, source record, control and policy version. Keep the routing assignment and review queue transitions explicit. Verify Lead conversion behavior in the sandbox, including ConvertedAccountId visibility and automation order.
4. Use a read-only SOQL check such as SELECT Id, OwnerId, ConvertedAccountId FROM Lead WHERE IsConverted = true for reconciliation, with the integration user limited to necessary objects and fields. Expose human review through a restricted permission set and sharing rules. Identity disputes require confirmation before merges or ownership changes.
5. Keep external SQL for source-to-source matches that need invoice and credit extracts, stable snapshots, complex joins and control totals. Native validation and Flow handle in-record controls. Pilot only after sandbox UAT proves routing, duplicate alerts, conversion attribution, least privilege and rerun behavior. No org access was used.

## Interview walk-through

**30 seconds.** I scoped two points where Revenue Operations needs evidence before taking action: deciding which account owns a converted lead and deciding whether an invoice disagrees with the approved terms. The PostgreSQL replays show which items need review and why. The intake fixture also proves that an interrupted run can be retried without creating duplicate findings.

**Two minutes.** Show L2 and its candidate array, then L4 with independent route and conversion findings. Explain why a shared domain cannot establish parentage. Show the savepoint recovery and the unique lead/rule key. Switch to a confirmed billing discrepancy and a potential duplicate, and explain why their amounts are exposure rather than savings. Native rules should handle input validation; external SQL is useful for reconciling immutable extracts across systems. Use these commands to reproduce the findings before demonstrating. AI helped implement and validate this project.
