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
 WHEN 'EVIDENCE' THEN CASE WHEN a.evidence_ok THEN 0 END WHEN 'FREQUENCY' THEN CASE WHEN a.frequency_ok THEN 0 END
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
 reason text NOT NULL CHECK(length(trim(reason))>0), reason_code text NOT NULL DEFAULT 'OTHER' CHECK(length(trim(reason_code))>0), source_reference text,
 recorded_at timestamptz NOT NULL DEFAULT clock_timestamp()
);

-- Derived verification: only applied event rows contribute. This is a reference
-- simulation; callers must enforce approval identity and permissions in production.
CREATE VIEW wb_resolution AS
WITH applied AS (
 SELECT case_id,
 coalesce(sum(amount_minor) FILTER(WHERE action IN ('Credit memo','Catch-up invoice','Policy write-off')),0) invoice_delta,
 coalesce(sum(amount_minor) FILTER(WHERE action='Apply open credit'),0) credit_delta,
 coalesce(sum(amount_minor) FILTER(WHERE action='Record payment'),0) payment_delta,
 coalesce(sum(amount_minor) FILTER(WHERE action='Correct order amount' AND source_reference=n.payload->>'contract'),0) order_delta,
 bool_or(action='Correct schedule frequency' AND source_reference=n.payload->>'expectedFrequency') frequency_ok,
 bool_or(action='Correct scheduled rate' AND source_reference='rate:'||f.expected::text) rate_ok,
 bool_or(action='Supply source evidence' AND source_reference=n.payload->>'contract') evidence_ok,
 max(event_id) last_applied
 FROM wb_adjustment_events e JOIN wb_source n ON n.payload->>'id'=e.case_id
 JOIN wb_findings f ON f.id=e.case_id
 WHERE event_type='applied' GROUP BY case_id
), activity AS (
 SELECT case_id, max(event_id) FILTER (WHERE event_type='verified') last_verified,
 max(event_id) FILTER (WHERE event_type='proposed') last_proposed
 FROM wb_adjustment_events GROUP BY case_id
), residuals AS (
 SELECT f.*,a.last_applied,x.last_verified,x.last_proposed,
 CASE f.rule WHEN 'ORDER' THEN f.variance-coalesce(a.order_delta,0)
 WHEN 'CREDIT' THEN f.variance+coalesce(a.credit_delta,0)
 WHEN 'RECEIVABLE' THEN f.variance-coalesce(a.payment_delta,0)
 WHEN 'EVIDENCE' THEN CASE WHEN a.evidence_ok THEN 0 END WHEN 'FREQUENCY' THEN CASE WHEN a.frequency_ok THEN 0 END
 ELSE f.variance+coalesce(a.invoice_delta,0) END residual,
 coalesce(a.frequency_ok,false) frequency_ok,coalesce(a.evidence_ok,false) evidence_ok,
 (n.scheduled=f.expected OR coalesce(a.rate_ok,false)) schedule_ok
 FROM wb_findings f JOIN wb_normalized n USING(id) LEFT JOIN applied a ON a.case_id=f.id LEFT JOIN activity x ON x.case_id=f.id
)
SELECT id,rule,residual,
 CASE WHEN last_proposed IS NULL AND last_applied IS NULL THEN 'Detected'
 WHEN last_verified IS NULL OR last_applied IS NULL OR last_verified < last_applied OR last_verified < coalesce(last_proposed,0) THEN 'Pending Verification'
 WHEN rule='FREQUENCY' AND frequency_ok THEN 'Verified Closed'
 WHEN rule='EVIDENCE' AND evidence_ok THEN 'Verified Closed'
 WHEN residual=0 AND (rule<>'RAMP' OR schedule_ok) THEN 'Verified Closed'
 ELSE 'Pending Verification' END status
FROM residuals;
