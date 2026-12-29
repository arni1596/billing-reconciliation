import test from 'node:test';
import assert from 'node:assert/strict';
import {fixture,enterprise,stress,detect,evaluate,reconcile,prorate,newWorkflow,investigate,propose,approve,apply,verifyCase,controlTieOut} from '../web/workbench/model.mjs';
const get=kind=>{let r=fixture().find(r=>r.label===kind);return [r,detect(r)];};
const draft=(w,c,action,amount,reference='',approval='')=>propose(w,c,{action,amount,reference,note:'Reviewed source',owner:c.owner,approval});
const applied=(w,c,action,amount,reference='',approval='')=>apply(approve(draft(w,c,action,amount,reference,approval)));
test('50k deterministic and sums from individual cases',()=>{let r=enterprise(),a=reconcile(r);assert.equal(r.length,50000);assert.deepEqual(a,reconcile(enterprise()));assert.equal(a.totals.confirmed,a.cases.filter(c=>c.category==='Billing discrepancy'&&c.rule!=='DUPLICATE'&&c.variance!==null).reduce((n,c)=>n+Math.abs(c.variance),0));assert.ok(a.cases.length>500);});
test('fixture distinguishes valid same-date co-term and grace allowance',()=>{const rows=fixture();assert.equal(detect(rows[4]),null);assert.equal(detect(rows[5]),null);assert.equal(detect(rows[3]).rule,'DUPLICATE');assert.equal(detect(rows[2]).variance,-4200);assert.equal(detect(rows[1]).variance,1000);});
test('three day-count conventions and leap-year boundary',()=>{assert.equal(prorate(36500,'2026-12-15','2027-01-01','ACT/365').cents,1700);assert.equal(prorate(36600,'2028-02-15','2028-03-01','ACT/366').cents,1500);assert.equal(prorate(36000,'2026-01-30','2026-02-28','30E/360').cents,2800);assert.equal(prorate(365,'2026-12-15','2026-12-16','ACT/365').cents,1);});
test('wrong credit stays open; proposal and approval do not alter source; exact remainder closes',()=>{const [r,c]=get('PRORATION'),original=JSON.stringify(r);let w=investigate(newWorkflow(c));assert.throws(()=>apply(w));w=draft(w,c,'Credit memo',-500);assert.throws(()=>verifyCase(w,c,r));w=approve(w);assert.throws(()=>verifyCase(w,c,r));w=apply(w);w=verifyCase(w,c,r);assert.equal(w.status,'Pending Verification');assert.equal(w.residual,500);w=verifyCase(applied(w,c,'Credit memo',-500),c,r);assert.equal(w.status,'Verified Closed');assert.equal(JSON.stringify(r),original);assert.equal(w.applied.length,2);});
test('frequency requires correct source and cannot be closed by a zero-dollar adjustment',()=>{const [r,c]=get('FREQUENCY');let w=investigate(newWorkflow(c));w=verifyCase(applied(w,c,'Correct schedule frequency',0,'annual'),c,r);assert.equal(w.status,'Pending Verification');w=verifyCase(applied(w,c,'Correct schedule frequency',0,'monthly'),c,r);assert.equal(w.status,'Verified Closed');});
test('ramp correction requires both invoice delta and schedule evidence',()=>{const [r,c]=get('RAMP');let w=investigate(newWorkflow(c));w=verifyCase(applied(w,c,'Catch-up invoice',-c.variance),c,r);assert.equal(w.residual,0);assert.notEqual(w.status,'Verified Closed');w=verifyCase(applied(w,c,'Correct scheduled rate',0,'rate:'+c.expected),c,r);assert.equal(w.status,'Verified Closed');});
test('credit and receivables require their own actions',()=>{for(const [k,action] of [['CREDIT','Apply open credit'],['RECEIVABLE','Record payment']]){const [r,c]=get(k);let w=investigate(newWorkflow(c));assert.throws(()=>draft(w,c,'Credit memo',-100));w=verifyCase(applied(w,c,action,Math.abs(c.variance)),c,r);assert.equal(w.status,'Verified Closed');}});
test('policy write-off requires explicit approval and threshold',()=>{const [r,c]=get('ROUNDING');const w=investigate(newWorkflow(c));assert.throws(()=>draft(w,c,'Policy write-off',-c.variance));assert.throws(()=>draft(w,c,'Policy write-off',-501,'','APPROVAL'));assert.equal(verifyCase(applied(w,c,'Policy write-off',-c.variance,'','APPROVAL'),c,r).status,'Verified Closed');});
test('synthetic hand-authored stress evaluation reports all counts',()=>{const e=evaluate(stress());assert.equal(e.tp+e.tn+e.fn+e.fp,stress().length);assert.equal(e.fn,0);assert.equal(e.fp,0);});

test('tie-out is source-derived, pending stays open, only verified amount moves to closed',()=>{
 const rec=reconcile(fixture()),ws=new Map(rec.cases.map(c=>[c.id,newWorkflow(c)])),[r,c]=get('PRORATION');
 const before=controlTieOut(rec.cases,ws).all;
 assert.equal(before.net,rec.cases.reduce((a,c)=>a+(c.variance??0),0));
 assert.equal(before.absolute,rec.cases.reduce((a,c)=>a+Math.abs(c.variance??0),0));
 let w=draft(investigate(ws.get(c.id)),c,'Credit memo',-500);ws.set(c.id,w);
 assert.equal(w.status,'Pending Verification');assert.equal(w.proposals.length,1);assert.deepEqual(controlTieOut(rec.cases,ws).all,before);
 w=apply(approve(w));ws.set(c.id,w);assert.deepEqual(controlTieOut(rec.cases,ws).all,before);
 w=verifyCase(w,c,r);ws.set(c.id,w);assert.equal(controlTieOut(rec.cases,ws).all.absolute,before.absolute-500);
 w=verifyCase(applied(w,c,'Credit memo',-500),c,r);ws.set(c.id,w);
 const after=controlTieOut(rec.cases,ws);assert.equal(after.all.net,before.net-1000);assert.equal(after.all.absolute,before.absolute-1000);assert.equal(after.all.closedMagnitude,1000);assert.equal(w.proposals.length,2);assert.equal(w.applied.length,2);
});

test('duplicate fixture has matching quote, order, expected and scheduled amounts',()=>{
 const [r,c]=get('DUPLICATE');
 assert.equal(r.quoteAmount,500000);assert.equal(r.orderAmount,500000);assert.equal(r.scheduled,500000);
 assert.equal(c.expected,500000);assert.equal(c.posted,1000000);assert.equal(c.variance,500000);
});
