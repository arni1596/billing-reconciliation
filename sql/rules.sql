CREATE VIEW exceptions AS
WITH prorated AS (
  SELECT o.id, a.id amendment_id, COALESCE(SUM(i.amount),0) billed,
    ROUND(a.monthly_delta*(s.period_end-a.effective_on)::numeric/(s.period_end-s.period_start),2) expected
  FROM amendment a JOIN sales_order o ON o.contract_id=a.contract_id
  JOIN order_line l ON l.order_id=o.id
  JOIN billing_schedule s ON s.order_line_id=l.id
  LEFT JOIN invoice inv ON inv.order_id=o.id AND inv.posted
  LEFT JOIN invoice_line i ON i.invoice_id=inv.id AND i.order_line_id=l.id AND i.kind='proration' AND i.charge_ref='amendment-'||a.id
  WHERE a.approved AND a.effective_on>=s.period_start AND a.effective_on<s.period_end
  GROUP BY o.id,a.id,s.period_end,s.period_start
), duplicate AS (
 SELECT inv.order_id, i.order_line_id, i.charge_ref, (COUNT(*)-1)*i.amount amount
 FROM invoice_line i JOIN invoice inv ON inv.id=i.invoice_id
 WHERE inv.posted AND i.charge_ref IS NOT NULL
 GROUP BY inv.order_id,i.order_line_id,i.charge_ref,i.kind,i.amount
 HAVING COUNT(*)>1
), findings AS (
 SELECT l.order_id,'R01' rule,'Contract-linked quote and order amounts differ' issue,'confirmed' certainty,'high' severity,
   abs(l.amount-q.amount) exposure,'human approval' disposition
 FROM order_line l JOIN quote_line q ON q.id=l.quote_line_id
 JOIN sales_order o ON o.id=l.order_id JOIN contract c ON c.id=o.contract_id
 WHERE q.quote_id=c.quote_id AND l.amount IS DISTINCT FROM q.amount AND l.amount IS NOT NULL
 UNION ALL SELECT l.order_id,'R02','Schedule frequency differs from contract','confirmed','high',NULL,'human approval'
 FROM order_line l JOIN sales_order o ON o.id=l.order_id JOIN contract c ON c.id=o.contract_id
 JOIN billing_schedule s ON s.order_line_id=l.id WHERE c.standard AND s.frequency IS DISTINCT FROM c.frequency
 UNION ALL SELECT id,'R03','Approved mid-term amendment proration differs','confirmed','high',abs(expected-billed),'human approval'
 FROM prorated WHERE expected<>billed
 UNION ALL SELECT u.order_id,'R04','Usage has no posted invoice line',CASE WHEN u.verified THEN 'confirmed' ELSE 'potential' END,
 CASE WHEN u.verified THEN 'high' ELSE 'medium' END,CASE WHEN u.verified THEN u.amount END,
 CASE WHEN u.verified THEN 'human approval' ELSE 'unresolved' END
 FROM usage_charge u WHERE NOT EXISTS(SELECT 1 FROM invoice_line i JOIN invoice inv ON inv.id=i.invoice_id
 WHERE i.usage_id=u.id AND inv.order_id=u.order_id AND inv.posted)
 UNION ALL SELECT order_id,'R05','Repeated posted charge needs review','potential','high',amount,'human approval' FROM duplicate
 UNION ALL SELECT l.order_id,'R06','Standard order line has no schedule','confirmed','high',NULL,'human approval'
 FROM order_line l JOIN sales_order o ON o.id=l.order_id JOIN contract c ON c.id=o.contract_id
 WHERE l.amount>0 AND c.standard AND NOT EXISTS (SELECT 1 FROM billing_schedule s WHERE s.order_line_id=l.id)
 UNION ALL SELECT o.id,'R07','Zero-dollar quote preserved','informational','info',NULL,'auto classify'
 FROM sales_order o JOIN contract c ON c.id=o.contract_id JOIN quote_line q ON q.quote_id=c.quote_id WHERE q.amount=0
 UNION ALL SELECT o.id,'R08','Non-standard billing terms need evidence','potential','medium',NULL,'unresolved'
 FROM sales_order o JOIN contract c ON c.id=o.contract_id WHERE NOT c.standard
 UNION ALL SELECT inv.order_id,'R09','Posted credit retained as a separate entry','informational','info',NULL,'auto classify'
 FROM credit_adjustment cr JOIN invoice_line i ON i.id=cr.invoice_line_id JOIN invoice inv ON inv.id=i.invoice_id WHERE cr.posted AND inv.posted
 UNION ALL SELECT l.order_id,'R10','Missing or contradictory order evidence','potential','high',NULL,'unresolved'
 FROM order_line l JOIN quote_line q ON q.id=l.quote_line_id
 JOIN sales_order o ON o.id=l.order_id JOIN contract c ON c.id=o.contract_id
 WHERE l.amount IS NULL OR q.quote_id<>c.quote_id
)
SELECT order_id,rule,issue,certainty,severity,exposure::numeric(12,2),disposition FROM findings;
CREATE VIEW reconciliation AS
 SELECT (SELECT SUM(amount) FROM invoice_line l JOIN invoice i ON i.id=l.invoice_id WHERE i.posted) posted_gross,
 (SELECT SUM(c.amount) FROM credit_adjustment c JOIN invoice_line l ON l.id=c.invoice_line_id JOIN invoice i ON i.id=l.invoice_id WHERE c.posted AND i.posted) posted_credits;
