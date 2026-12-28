import test from 'node:test';
import assert from 'node:assert/strict';
import { answer, score, tryLesson, evalSuite, CASES, SHOP } from '../site/desk.js';
import { PAYMENTS, TICKETS } from '../site/shop.js';

test('the untaught desk gets 19 of 21 right, and is never wrong about money', () => {
  assert.deepEqual(score().filter(r => !r.ok).map(r => r.id), ['REQ-2052', 'REQ-2058']);
  for (const c of CASES) { const a = answer(c); if (a.next === 'review') assert.equal(a.read.amount, c.expect.amount, c.id); }
});
test('teaching “chai pan” once fixes both messages that use it', () => {
  const r = tryLesson({ phrase: ' Chai  pan ', sku: 'SAU1' });
  assert.equal(r.kept, true); assert.deepEqual(r.fixed.map(f => f.id), ['REQ-2052', 'REQ-2058']); assert.equal(r.after.every(a => a.ok), true);
});
test('teaching just “pan” is refused because it breaks an older answer', () => {
  const r = tryLesson({ phrase: 'pan', sku: 'SAU1' });
  assert.equal(r.kept, false); assert.deepEqual(r.broken.map(b => b.id), ['REQ-1961']); assert.deepEqual(r.lessons, []);
});
test('a lesson that is wrong or empty is refused', () => {
  assert.equal(tryLesson({ phrase: 'chai pan', sku: 'TUM6' }).kept, false);
  assert.equal(tryLesson({ phrase: '', sku: 'SAU1' }).kept, false);
  assert.equal(tryLesson({ phrase: 'kettle', sku: 'NOPE' }).kept, false);
});
test('no answer proposes more than is left on the payment', () => {
  for (const c of CASES) { const a = answer(c); if (a.next === 'review') assert.ok(a.read.amount <= a.check.remaining_cents); assert.ok(a.reply.startsWith('Hi ')); assert.doesNotMatch(a.reply + a.why, /undefined|null|NaN/); }
});
test('a customer cannot reach someone else\'s order', () => {
  const a = answer({ ...TICKETS[0], email: 'someone.else@example.com' });
  assert.equal(a.next, 'ask'); assert.doesNotMatch(a.reply, /kettle|₹/);
});
test('odd messages never crash and never invent an amount', () => {
  for (const text of ['', '???', '₹', 'TL-99999 refund', 'refund '.repeat(400), '<img src=x onerror=alert(1)>', '₹99,99,99,99,99,999 for TL-10326', 'three of the 4 planters TL-10350', '0 of the 4 planters TL-10350']) {
    const a = answer({ ...TICKETS[0], subject: '', text }); assert.ok(['ask', 'hold', 'review', 'done_before'].includes(a.next));
    if (a.next === 'review') assert.ok(a.read.amount <= a.check.remaining_cents);
  }
});
test('shop records add up', () => {
  for (const o of SHOP.orders) { const p = PAYMENTS.filter(x => x.order_id === o.id); assert.ok(p.length >= 1, o.id); p.forEach(x => assert.equal(x.amount_cents, o.amount_cents, o.id)); }
  assert.equal(new Set(CASES.map(c => c.id)).size, CASES.length);
});
test('the exported suite holds one test per case', () => assert.equal(evalSuite().tests.length, 21));
