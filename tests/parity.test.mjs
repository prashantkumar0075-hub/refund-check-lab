// The browser rules and the Python rules must agree on everything, including the trace.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { analyze } from '../site/engine.js';

const root = new URL('..', import.meta.url).pathname;
const python = inputs => JSON.parse(execFileSync('python3', ['-B', '-c',
  'import json,sys\nfrom refund_check import analyze\nprint(json.dumps([analyze(x) for x in json.load(sys.stdin)]))'], { cwd: root, input: JSON.stringify(inputs), maxBuffer: 1 << 28 }));
const plain = x => JSON.parse(JSON.stringify(x));

test('same result on all 29 fixtures', () => {
  const inputs = readdirSync(`${root}/fixtures`).filter(f => f.endsWith('.json')).map(f => JSON.parse(readFileSync(`${root}/fixtures/${f}`)));
  assert.equal(inputs.length, 29);
  python(inputs).forEach((want, i) => assert.deepEqual(plain(analyze(inputs[i])), want));
});
test('same result on 3,000 random ledgers', () => {
  let s = 20270107; const r = n => (s = (s * 1103515245 + 12345) % 2147483648) % n, pick = a => a[r(a.length)];
  const cur = () => r(120) ? 'INR' : pick(['USD', 'inr', 'XYZ', null, 5]), amt = () => r(90) ? pick([50000, 100000, 150000, 200000]) : pick([0, -5, 1.5, '7', true, 1e13, null]);
  const id = (p, n) => r(150) ? `${p}-${r(n)}` : pick(['', ' x', 'a\nb', 'é', null, 7, 'x'.repeat(129)]);
  const inputs = Array.from({ length: 3000 }, () => {
    const orders = Array.from({ length: 1 + r(2) }, (_, i) => ({ id: r(60) ? `O-${i}` : id('O', 2), currency: cur(), amount_cents: amt() }));
    const payments = orders.flatMap((o, i) => r(15) ? [{ id: `P-${i}`, order_id: o.id, currency: r(80) ? o.currency : cur(), amount_cents: r(8) ? o.amount_cents : amt(), status: r(16) ? 'captured' : pick(['pending', 'failed', 'odd']) }] : []);
    const refunds = payments.flatMap((p, i) => Array.from({ length: r(3) }, (_, k) => ({ id: r(25) ? `R-${i}-${k}` : 'R-0-0', order_id: p.order_id, payment_id: r(60) ? p.id : id('P', 3), request_id: `Q-${r(6)}`, currency: p.currency, amount_cents: amt(), status: pick(['succeeded', 'succeeded', 'failed', 'pending']) })));
    const c = { request: { id: id('Q', 6), order_id: id('O', 2), currency: cur(), amount_cents: amt() }, orders, payments, refunds };
    if (!r(30)) delete c[pick(Object.keys(c))]; if (!r(40)) c.refunds = pick([{}, null, [1]]);
    return c;
  });
  const codes = new Set();
  python(inputs).forEach((want, i) => { codes.add(want.reason_code); assert.deepEqual(plain(analyze(inputs[i])), want, JSON.stringify(inputs[i])); });
  assert.ok(codes.size >= 12, `only reached ${[...codes]}`);
});
