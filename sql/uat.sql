CREATE VIEW uat AS
WITH expected(order_id,rule,certainty,exposure,disposition) AS (VALUES
 (1,'R01','confirmed',25::numeric,'human approval'), (2,'R02','confirmed',NULL,'human approval'),
 (3,'R03','confirmed',10,'human approval'), (4,'R04','confirmed',42,'human approval'),
 (5,'R05','potential',100,'human approval'), (6,'R06','confirmed',NULL,'human approval'),
 (7,'R07','informational',NULL,'auto classify'), (8,'R08','potential',NULL,'unresolved'),
 (9,'R09','informational',NULL,'auto classify'), (10,'R10','potential',NULL,'unresolved'),
 (11,'R04','potential',NULL,'unresolved'), (13,'R10','potential',NULL,'unresolved')
)
SELECT format('%s order %s',e.rule,e.order_id) scenario,
 concat_ws(' / ',e.certainty,coalesce(e.exposure::text,'unquantified'),e.disposition) expected,
 concat_ws(' / ',a.certainty,coalesce(a.exposure::text,'unquantified'),a.disposition) actual,
 a.certainty=e.certainty AND a.exposure IS NOT DISTINCT FROM e.exposure AND a.disposition=e.disposition passed
FROM expected e LEFT JOIN exceptions a USING(order_id,rule)
UNION ALL SELECT 'No unexpected exceptions','12',(SELECT count(*)::text FROM exceptions),(SELECT count(*)=12 FROM exceptions)
UNION ALL SELECT 'Posted net','220.00',(posted_gross-posted_credits)::text,posted_gross-posted_credits=220 FROM reconciliation
UNION ALL SELECT 'Clean order remains unflagged','0',count(*)::text,count(*)=0 FROM exceptions WHERE order_id=12
UNION ALL SELECT 'Posted history remains intact','320.00 / 100.00',posted_gross||' / '||posted_credits,posted_gross=320 AND posted_credits=100 FROM reconciliation;
