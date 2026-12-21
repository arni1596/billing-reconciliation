import assert from 'node:assert/strict';
import test from 'node:test';
import {sample, reconcile, verifyManifest} from '../web/engine.mjs';

const acmeCharge = {
  id: 'CH-ACME/2026-01/Q-4419',
  order: 'ORD-ACME-4419',
  currency: 'USD',
  expected: 187550,
};
const acmeInvoice = {
  id: 'INV-ACME-2026-01-0091',
  charge: acmeCharge.id,
  currency: 'USD',
  amount: 187550,
};

test('clean and empty data reconcile', () => {
  assert.equal(reconcile(sample(12)).findings.length, 0);
  assert.deepEqual(reconcile({charges: [], posted: []}).totals, {});
});

test('broken dataset reports four distinct issues', () => {
  assert.deepEqual(
    new Set(reconcile(sample(12, true)).findings.map((row) => row.rule)),
    new Set(['Amount mismatch', 'Currency mismatch', 'Missing invoice', 'Repeated charge']),
  );
});

test('missing ingestion record fails even when financial result is ambiguous', () => {
  const data = sample(12);
  const ids = data.posted.map((row) => row.id);
  data.posted.pop();
  assert.equal(verifyManifest(ids, data.posted).passed, false);
  assert.equal(reconcile(data).findings[0].rule, 'Missing invoice');
});

test('duplicate invoice IDs and non-integer amounts are rejected', () => {
  const data = {charges: [acmeCharge], posted: [acmeInvoice]};
  data.posted.push({...acmeInvoice});
  assert.throws(() => reconcile(data), /duplicate invoice/);

  const fractional = {
    charges: [{...acmeCharge, expected: 1875.50}],
    posted: [{...acmeInvoice}],
  };
  assert.throws(() => reconcile(fractional), /Invalid/);
});

test('negative invoice adjustments are rejected', () => {
  const refundPostedAsNegative = {
    charges: [acmeCharge],
    posted: [{...acmeInvoice, id: 'INV-ACME-2026-01-0091-CR', amount: -4250}],
  };
  assert.throws(() => reconcile(refundPostedAsNegative), /Invalid or duplicate invoice ID/);
});

test('partial underbilling is an amount mismatch', () => {
  const partial = {
    charges: [acmeCharge],
    posted: [{...acmeInvoice, amount: 145000}],
  };
  const result = reconcile(partial);
  assert.equal(result.findings[0].rule, 'Amount mismatch');
  assert.equal(result.findings[0].expected, 187550);
  assert.equal(result.findings[0].actual, 145000);
  assert.equal(result.totals.USD.expected - result.totals.USD.posted, 42550);
});

test('orphan invoices with messy charge keys are findings', () => {
  const data = {
    charges: [acmeCharge],
    posted: [{...acmeInvoice, charge: 'CH-MISSING/legacy\\0091'}],
  };
  assert.equal(reconcile(data).findings[0].rule, 'Orphan invoice');
});

test('currency totals never combine unlike currencies', () => {
  const data = sample(12, true);
  const result = reconcile(data);
  assert.equal(result.totals.EUR.posted, data.posted.find((row) => row.currency === 'EUR').amount);
});

test('null or blank invoice IDs are rejected', () => {
  assert.throws(
    () => reconcile({charges: [acmeCharge], posted: [{...acmeInvoice, id: ''}]}),
    /Invalid or duplicate invoice ID/,
  );
  assert.throws(
    () => reconcile({charges: [acmeCharge], posted: [{...acmeInvoice, id: null}]}),
    /Invalid or duplicate invoice ID/,
  );
});

test('repeated manifest IDs fail identity even when amounts match', () => {
  const posted = [acmeInvoice, {...acmeInvoice}];
  const check = verifyManifest([acmeInvoice.id], posted);
  assert.equal(check.passed, false);
  assert.equal(check.duplicates, 1);
});

test('scaled fixture stays stable and keeps invoice identity', () => {
  const data = sample(5000, true);
  assert.deepEqual(data, sample(5000, true));
  assert.equal(reconcile(data).findings.length, 4);
  assert.equal(verifyManifest(data.posted.map((row) => row.id), data.posted).passed, true);
});
