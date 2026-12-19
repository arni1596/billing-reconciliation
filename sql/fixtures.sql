-- Fictional scenarios written for this independent simulation.
INSERT INTO account SELECT n,'Fictional account '||n FROM generate_series(1,13) n;
INSERT INTO opportunity SELECT id,id FROM account;
INSERT INTO quote SELECT id,id FROM opportunity;
INSERT INTO quote_line SELECT id,id,CASE WHEN id=7 THEN 0 ELSE 100 END FROM quote;
INSERT INTO contract SELECT id,id,'monthly',id<>8 FROM quote;
INSERT INTO amendment VALUES (1,3,62,'2026-01-17',true);
INSERT INTO sales_order SELECT id,id FROM contract;
INSERT INTO order_line SELECT id,id,CASE WHEN id=13 THEN 12 ELSE id END,CASE WHEN id=1 THEN 125 WHEN id=10 THEN NULL ELSE amount END FROM quote_line;
INSERT INTO billing_schedule SELECT id,id,CASE WHEN id=2 THEN 'annual' ELSE 'monthly' END,'2026-01-01','2026-02-01' FROM order_line WHERE id<>6;
INSERT INTO usage_charge VALUES (1,4,42,true),(2,11,22,false);
INSERT INTO invoice SELECT id,id,true FROM sales_order;
INSERT INTO invoice_line VALUES (1,3,3,NULL,'amendment-1','proration',20),
 (2,5,5,NULL,'subscription-Jan','subscription',100),(3,5,5,NULL,'subscription-Jan','subscription',100),
 (4,9,9,NULL,'subscription-Jan','subscription',100);
INSERT INTO credit_adjustment VALUES (1,4,100,true);
