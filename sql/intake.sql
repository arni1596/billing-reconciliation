CREATE TABLE intake_account (
    account_id text PRIMARY KEY,
    email_domain text NOT NULL
);
CREATE TABLE intake_route (
    region text PRIMARY KEY,
    queue text NOT NULL
);
CREATE TABLE intake_event (
    lead_id text PRIMARY KEY,
    email_domain text,
    region text,
    observed_queue text,
    converted_account text
);
CREATE TABLE intake_review (
    lead_id text NOT NULL REFERENCES intake_event,
    rule text NOT NULL,
    priority integer NOT NULL,
    evidence jsonb NOT NULL,
    PRIMARY KEY (lead_id, rule)
);

CREATE VIEW intake_expected AS
WITH candidate AS (
    SELECT email_domain, array_agg(account_id ORDER BY account_id) AS ids
    FROM intake_account GROUP BY email_domain
)
SELECT e.lead_id, findings.rule, findings.priority, findings.evidence
FROM intake_event e
LEFT JOIN candidate c USING (email_domain)
LEFT JOIN intake_route r USING (region)
CROSS JOIN LATERAL (
    VALUES
      ('MISSING_ATTRIBUTE', 2, e.email_domain IS NULL OR e.region IS NULL,
       jsonb_build_object('domain',e.email_domain,'region',e.region)),
      ('AMBIGUOUS_ACCOUNT', 1, cardinality(c.ids)>1,
       jsonb_build_object('candidates',c.ids)),
      ('UNMATCHED_ACCOUNT', 2, e.email_domain IS NOT NULL AND c.ids IS NULL,
       jsonb_build_object('domain',e.email_domain)),
      ('UNMAPPED_ROUTE', 2, e.region IS NOT NULL AND r.queue IS NULL,
       jsonb_build_object('region',e.region)),
      ('ROUTE_MISMATCH', 2, r.queue IS NOT NULL AND e.observed_queue IS DISTINCT FROM r.queue,
       jsonb_build_object('expected',r.queue,'observed',e.observed_queue)),
      ('CONVERSION_MISMATCH', 1, cardinality(c.ids)=1 AND
       e.converted_account IS NOT NULL AND e.converted_account <> c.ids[1],
       jsonb_build_object('expected',c.ids[1],'observed',e.converted_account))
) AS findings(rule,priority,triggered,evidence)
WHERE findings.triggered;

CREATE FUNCTION record_intake_review() RETURNS integer LANGUAGE sql AS $$
WITH written AS (
    INSERT INTO intake_review SELECT * FROM intake_expected
    ON CONFLICT (lead_id,rule) DO NOTHING
    RETURNING 1
)
SELECT count(*)::integer FROM written;
$$;

CREATE TABLE intake_review_event (
    event_id text PRIMARY KEY,
    lead_id text NOT NULL,
    rule text NOT NULL,
    reviewer_role text NOT NULL CHECK (length(trim(reviewer_role))>0),
    disposition text NOT NULL CHECK (disposition IN ('held','approved','closed')),
    reason text NOT NULL CHECK (length(trim(reason))>0),
    recorded_at timestamptz NOT NULL,
    FOREIGN KEY (lead_id,rule) REFERENCES intake_review
);
