# Business requirements and traceability

**Decision owner** · A revenue operations analyst prepares the evidence, and a billing owner approves any financial correction. The workflow must preserve posted records and provide enough context to reproduce each finding.

```mermaid
erDiagram
 ACCOUNT ||--o{ OPPORTUNITY : has
 OPPORTUNITY ||--o{ QUOTE : has
 QUOTE ||--o{ QUOTE_LINE : contains
 QUOTE ||--o{ CONTRACT : supports
 CONTRACT ||--o{ AMENDMENT : changes
 CONTRACT ||--o{ SALES_ORDER : authorizes
 SALES_ORDER ||--o{ ORDER_LINE : contains
 QUOTE_LINE ||--o{ ORDER_LINE : supports
 ORDER_LINE ||--o{ BILLING_SCHEDULE : schedules
 SALES_ORDER ||--o{ USAGE_CHARGE : records
 SALES_ORDER ||--o{ INVOICE : bills
 INVOICE ||--o{ INVOICE_LINE : contains
 USAGE_CHARGE o|--o{ INVOICE_LINE : supports
 ORDER_LINE o|--o{ INVOICE_LINE : supports
 INVOICE_LINE ||--o{ CREDIT_ADJUSTMENT : adjusts
```

| Requirement | Rule | UAT and expected decision |
|---|---|---|
| Match a priced order line to its contract-linked quote | R01 | Order 1 confirms a $25 change and requires approval |
| Compare standard contract cadence to the schedule | R02 | Order 2 confirms the wrong frequency, with amount unquantified |
| Verify dated amendment proration | R03 | Order 3 expects $30 for 15 of 31 days, finds $20, and flags $10 |
| Confirm billable usage before flagging a missing invoice | R04 | Order 4 confirms $42. Order 11 lacks verification and stays unresolved |
| Identify repeated posted charge references for review | R05 | Order 5 is potential with $100 of gross exposure |
| Identify missing standard billing schedules | R06 | Order 6 confirms a missing schedule |
| Classify zero-value quotes without requiring a correction | R07 | Order 7 is informational |
| Defer special arrangements for evidence | R08 | Order 8 stays unresolved |
| Retain posted lines and credits | R09 | Order 9 is informational. $320 gross and $100 credits remain intact |
| Resolve missing or conflicting quote and order evidence before valuing it | R10 | Order 10 has a missing amount. Order 13 links a different quote. Both stay unresolved |
| Reconcile posted totals and clean controls | Reconciliation | Posted net equals $220. Order 12 stays clear |

Run the fixture pipeline from the repository root. [UAT results](../outputs/uat.csv) record expected values, actual decisions and pass status. [UAT SQL](../sql/uat.sql) enforces those comparisons, including one clean control.
