-- Independent PostgreSQL reconciliation of exported, fictional browser source evidence.
-- All amounts below are integer minor units; NUMERIC avoids floating-point arithmetic.
CREATE TABLE wb_source(payload jsonb NOT NULL);
CREATE VIEW wb_normalized AS
SELECT payload->>'id' id,payload->>'model' model,(payload->>'approved')::boolean approved,
 payload->>'chargeRef' charge_ref,payload->>'priorRef' prior_ref,
 (payload->>'posted')::numeric posted,(payload->>'priorPosted')::numeric prior_posted,
 (payload->>'scheduled')::numeric scheduled,(payload->>'quoteAmount')::numeric quote_amount,
 (payload->>'orderAmount')::numeric order_amount,payload->>'expectedFrequency' expected_frequency,
 payload->>'scheduleFrequency' schedule_frequency,(payload->>'creditIssued')::numeric credit_issued,
 (payload->>'creditApplied')::numeric credit_applied,(payload->>'unpaid')::numeric unpaid,
 (payload->>'rounding')::boolean rounding,
 (payload->>'annual')::numeric annual,(payload->>'rate')::numeric rate,(payload->>'qty')::numeric qty,
 (payload->>'effective')::date effective,(payload->>'periodEnd')::date period_end,payload->>'basis' basis,
 (payload->>'usage')::numeric usage,(payload->>'committed')::numeric committed,
 (payload->>'graceBps')::numeric grace_bps,(payload->>'unitRate')::numeric unit_rate
FROM wb_source;
CREATE VIEW wb_expected AS
SELECT *,CASE WHEN model='proration' THEN round(annual*
 CASE WHEN basis='30E/360' THEN (extract(year FROM period_end)-extract(year FROM effective))*360
  +(extract(month FROM period_end)-extract(month FROM effective))*30
  +least(extract(day FROM period_end),30)-least(extract(day FROM effective),30)
 ELSE (period_end-effective)::numeric END /
 CASE basis WHEN 'ACT/365' THEN 365 WHEN 'ACT/366' THEN 366 WHEN '30E/360' THEN 360 END)
 WHEN model='usage' THEN greatest(0,usage-committed-floor(committed*grace_bps/10000))*unit_rate
 ELSE rate*qty END expected,
 (prior_ref IS NOT NULL AND prior_ref=charge_ref) same_ref,
 posted+CASE WHEN prior_ref IS NOT NULL AND prior_ref=charge_ref THEN prior_posted ELSE 0 END effective_posted
FROM wb_normalized;
CREATE VIEW wb_findings AS
WITH flagged AS (
SELECT *,CASE
 WHEN NOT approved OR charge_ref IS NULL OR charge_ref='' THEN 'EVIDENCE'
 WHEN quote_amount<>order_amount THEN 'ORDER'
 WHEN expected_frequency<>schedule_frequency THEN 'FREQUENCY'
 WHEN same_ref THEN 'DUPLICATE'
 WHEN model='proration' AND expected<>effective_posted THEN 'PRORATION'
 WHEN model='ramp' AND (expected<>effective_posted OR scheduled<>expected) THEN 'RAMP'
 WHEN model='usage' AND expected<>effective_posted THEN 'USAGE'
 WHEN credit_issued<>credit_applied THEN 'CREDIT'
 WHEN unpaid>0 THEN 'RECEIVABLE'
 WHEN expected<>effective_posted THEN CASE WHEN rounding THEN 'ROUNDING' ELSE 'RAMP' END
 END rule FROM wb_expected
)
SELECT id,rule,CASE rule
 WHEN 'EVIDENCE' THEN NULL WHEN 'FREQUENCY' THEN NULL
 WHEN 'ORDER' THEN order_amount-quote_amount WHEN 'CREDIT' THEN credit_applied-credit_issued
 WHEN 'RECEIVABLE' THEN unpaid ELSE effective_posted-expected END::bigint variance,
 expected::bigint expected,effective_posted::bigint posted
FROM flagged WHERE rule IS NOT NULL;
-- The static demo does not connect to this database. This table represents a proposed
-- append-only production integration boundary, not authorization to post financial data.
CREATE TABLE wb_adjustment_events(
 event_id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
 case_id text NOT NULL, event_type text NOT NULL CHECK(event_type IN ('proposed','approved','applied','verified')),
 action text NOT NULL, amount_minor bigint NOT NULL, owner_team text NOT NULL,
 reason text NOT NULL CHECK(length(trim(reason))>0), source_reference text,
 recorded_at timestamptz NOT NULL DEFAULT clock_timestamp()
);
