INSERT INTO intake_account VALUES ('A1','unique.example'), ('A2','shared.example'), ('A3','shared.example');
INSERT INTO intake_route VALUES ('EAST','EAST-SDR'), ('WEST','WEST-SDR');
INSERT INTO intake_event VALUES
 ('L1','unique.example','EAST','EAST-SDR','A1'),
 ('L2','shared.example','WEST','WEST-SDR',NULL),
 ('L3','new.example','EAST','EAST-SDR',NULL),
 ('L4','unique.example','EAST','WEST-SDR','A3'),
 ('L5',NULL,NULL,NULL,NULL),
 ('L6','unique.example','OTHER',NULL,NULL);

CREATE TEMP TABLE expected_review (lead_id text, rule text);
INSERT INTO expected_review VALUES
 ('L2','AMBIGUOUS_ACCOUNT'), ('L3','UNMATCHED_ACCOUNT'),
 ('L4','ROUTE_MISMATCH'), ('L4','CONVERSION_MISMATCH'),
 ('L5','MISSING_ATTRIBUTE'), ('L6','UNMAPPED_ROUTE');

SAVEPOINT injected_failure;
SELECT record_intake_review() AS inserted_before_rollback;
ROLLBACK TO injected_failure;
DO $$ BEGIN
    IF EXISTS (SELECT FROM intake_review) THEN RAISE EXCEPTION 'Rollback leaked queue rows'; END IF;
    IF record_intake_review() <> 6 THEN RAISE EXCEPTION 'Recovery missed findings'; END IF;
    IF record_intake_review() <> 0 THEN RAISE EXCEPTION 'Replay wrote duplicate findings'; END IF;
    IF EXISTS ((SELECT lead_id,rule FROM intake_review EXCEPT SELECT * FROM expected_review)
       UNION ALL (SELECT * FROM expected_review EXCEPT SELECT lead_id,rule FROM intake_review))
        THEN RAISE EXCEPTION 'Review queue does not reconcile'; END IF;
    IF (SELECT evidence->'candidates' FROM intake_review WHERE lead_id='L2') <> '["A2","A3"]'::jsonb
        THEN RAISE EXCEPTION 'Ambiguous match lost evidence'; END IF;
END $$;
INSERT INTO intake_review_event VALUES
 ('REVIEW-001','L2','AMBIGUOUS_ACCOUNT','CRM reviewer','held','Two matches; verify legal entity ID.',
  '2026-01-07 14:00:00+00');
DO $$ BEGIN
    IF record_intake_review() <> 0 OR NOT EXISTS (
        SELECT FROM intake_review_event WHERE event_id='REVIEW-001' AND disposition='held'
    ) THEN RAISE EXCEPTION 'Reprocessing changed the human disposition'; END IF;
END $$;
