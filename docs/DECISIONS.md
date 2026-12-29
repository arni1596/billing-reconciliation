# Architecture and operating decisions

## ADR-001 — Posted records are read-only
A proposed adjustment, explicit approval and applied simulated event are separate. The
browser never edits an original invoice. A failed verification remains pending and a
second adjustment may correct the residual. The demo's event log is session-only and
not an authenticated or immutable production ledger.

## ADR-002 — Identity beats amount/date heuristics
Identical invoice amounts may represent separate base and expansion obligations.
A repeated reference is a potential duplicate, not a confirmed loss. The example
requires evidence or a separately approved credit. Production matching requires
source-system identifiers, effective-dated line versions, and independent validation.

## ADR-003 — Contract rules determine amounts and controls
The workbench uses integer cents, half-up rounding and explicit ACT/365, ACT/366
or 30E/360 denominators (end date exclusive for actual-day conventions).
These are modeled contract options, not universal billing rules.
The centrally configurable $5 example materiality routing policy still requires explicit approval and
an adjustment; no automatic write-off is authorized.

## ADR-004 — Separate billing, order, credit and collections
Signed and absolute discrepancy amounts are shown independently. Potential
duplicates, upstream order differences and AR items are excluded from confirmed
billing magnitude. Recurring-revenue/ARR and booked recovery are not estimated.
The synthetic dataset has correlated cases and a limited rule vocabulary, not
a statistically representative enterprise distribution.

## ADR-005 — Evidence, not the user, closes cases
Financial residuals must reach zero, ramp deals also require a schedule fix,
frequency rules require the correct frequency, and missing-evidence cases need
a source reference. Source-reference checks are simulated validation, not real
ERP proof. Static hosting cannot run a PostgreSQL service: the JS implementation
is cross-checked against an independent Python Decimal evaluator and a SQL parity
view in CI. In a production rollout, use separate authorized approvers, a verified
ERP export, signed policy versions, durable event storage, RBAC and period locks.
