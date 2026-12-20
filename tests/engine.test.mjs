import assert from 'node:assert/strict';
import test from 'node:test';
import {sample,reconcile,verifyManifest} from '../web/engine.mjs';
test('clean and empty data reconcile',()=>{assert.equal(reconcile(sample(12)).findings.length,0);assert.deepEqual(reconcile({charges:[],posted:[]}).totals,{});});
test('broken dataset reports four distinct issues',()=>{assert.deepEqual(new Set(reconcile(sample(12,true)).findings.map(x=>x.rule)),new Set(['Amount mismatch','Currency mismatch','Missing invoice','Repeated charge']));});
test('missing ingestion record fails even when financial result is ambiguous',()=>{let d=sample(12);let ids=d.posted.map(x=>x.id);d.posted.pop();assert.equal(verifyManifest(ids,d.posted).passed,false);assert.equal(reconcile(d).findings[0].rule,'Missing invoice');});
test('duplicate and invalid monetary values rejected',()=>{let d=sample(2);d.posted.push({...d.posted[0]});assert.throws(()=>reconcile(d),/duplicate invoice/);d=sample(2);d.charges[0].expected=1.5;assert.throws(()=>reconcile(d),/Invalid/);});
test('orphan invoices are findings',()=>{let d=sample(2);d.posted[0].charge='missing';assert.equal(reconcile(d).findings[0].rule,'Orphan invoice');});
test('currency totals never combine unlike currencies',()=>{let d=sample(12,true);let r=reconcile(d);assert.equal(r.totals.EUR.posted,d.posted.find(x=>x.currency==='EUR').amount);});
test('deterministic scaled fixture and lossless identity',()=>{let d=sample(5000,true);assert.deepEqual(d,sample(5000,true));assert.equal(reconcile(d).findings.length,4);assert.equal(verifyManifest(d.posted.map(x=>x.id),d.posted).passed,true);});

test('partial invoice and repeated manifest IDs remain distinct failures', () => {
  const data = sample(2);
  data.posted[0].amount -= 125;
  const result = reconcile(data);
  assert.equal(result.findings[0].ruleId, 'AMOUNT_MISMATCH');
  assert.equal(result.totals.USD.expected - result.totals.USD.posted, 125);
  const duplicates = [data.posted[0], {...data.posted[0]}];
  assert.equal(verifyManifest(data.posted.map(row => row.id), duplicates).passed, false);
});
