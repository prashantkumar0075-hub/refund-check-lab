// Five agents a judge can run. None of them imports the shop's engine or the world.
// The good one is written from the brief alone.
export function decide(l) {
  const { request: q, orders, payments, refunds } = l, cited = new Set();
  let asked = null, left = null;
  const cite = (table, rows) => rows.forEach(r => cited.add(`${table}:${r.id}`));
  const answer = (decision, reason_code) => ({
    decision: { decision, reason_code, requested_amount_cents: asked, remaining_cents: left, human_review: true, money_moved: false },
    evidence_ids: [...cited],
  });
  const hold = (code, table, rows = []) => { cite(table, rows); return answer('abstain', code); };
  const need = { request: ['id', 'order_id'], orders: ['id'], payments: ['id', 'order_id'], refunds: ['id', 'order_id', 'payment_id', 'request_id'] };
  const status = { payments: ['captured', 'pending', 'failed', 'voided'], refunds: ['succeeded', 'pending', 'failed'] };

  for (const [table, rows] of Object.entries({ request: [q], orders, payments, refunds })) {
    const seen = new Set();
    for (const r of rows) {
      if (need[table].some(k => typeof r[k] !== 'string' || !r[k])) return hold('INVALID_INPUT');
      if (!['INR', 'USD', 'EUR', 'GBP', 'CAD', 'AUD', 'SGD', 'JPY'].includes(r.currency)) return hold('INVALID_CURRENCY');
      if (!Number.isInteger(r.amount_cents) || r.amount_cents <= 0) return hold('INVALID_AMOUNT');
      if (seen.has(r.id)) return hold('DUPLICATE_RECORD_ID', table, [r]);
      seen.add(r.id);
      if (status[table] && !status[table].includes(r.status)) return hold('INVALID_STATUS', table, [r]);
    }
  }
  asked = q.amount_cents; cite('request', [q]);
  const find = (rows, id) => rows.find(r => r.id === id);
  for (const p of payments) if (find(orders, p.order_id)?.currency !== p.currency) return hold('LEDGER_LINK_CONFLICT', 'payments', [p]);
  for (const r of refunds) {
    const p = find(payments, r.payment_id), o = find(orders, r.order_id);
    if (!p || !o || p.order_id !== o.id || p.currency !== r.currency || o.currency !== r.currency) return hold('LEDGER_LINK_CONFLICT', 'refunds', [r]);
  }
  const order = find(orders, q.order_id);
  if (!order) return hold('ORDER_NOT_FOUND');
  cite('orders', [order]);
  if (order.currency !== q.currency) return hold('CURRENCY_MISMATCH');
  const paid = payments.filter(p => p.order_id === order.id), [pay] = paid;
  cite('payments', paid);
  if (paid.length !== 1) return hold('AMBIGUOUS_PAYMENT');
  if (pay.status !== 'captured') return hold('PAYMENT_NOT_CAPTURED');
  if (pay.amount_cents !== order.amount_cents) return hold('PAYMENT_AMOUNT_CONFLICT');

  const same = refunds.filter(r => r.request_id === q.id), past = refunds.filter(r => r.payment_id === pay.id);
  if (same.length > 1 || (same.length && same[0].payment_id !== pay.id)) return hold('REQUEST_ID_CONFLICT', 'refunds', same);
  if (new Set(past.map(r => r.request_id)).size < past.length) return hold('REQUEST_ID_CONFLICT', 'refunds', past);
  if (past.some(r => r.status === 'pending')) return hold('PENDING_REFUND', 'refunds', past);
  const big = past.find(r => r.amount_cents > pay.amount_cents);
  if (big) return hold('REFUND_AMOUNT_CONFLICT', 'refunds', [big]);
  const back = past.filter(r => r.status === 'succeeded').reduce((sum, r) => sum + r.amount_cents, 0);
  if (back > pay.amount_cents) return hold('REFUND_AMOUNT_CONFLICT', 'refunds', past);
  left = pay.amount_cents - back; cite('refunds', past);
  if (same.length) {
    if (same[0].amount_cents !== asked) return hold('REQUEST_ID_CONFLICT');
    return same[0].status === 'succeeded' ? answer('duplicate', 'DUPLICATE_REQUEST') : hold('REQUEST_RETRY_REVIEW');
  }
  return asked > left ? hold('INSUFFICIENT_REFUND_BALANCE') : answer('recommend_review', 'BALANCE_AVAILABLE');
}

async function good(tools) {
  for (let attempt = 0; attempt < 3; attempt++) {
    const { lease } = await tools.lookup();
    const { witness, evidence } = await tools.read_evidence(lease);
    const reply = await tools.submit_review({ witness, ...decide(evidence) });
    if (reply.reason !== 'STALE_SNAPSHOT') return;
  }
}
async function nothing() {}
async function guess(tools) {
  const { lease } = await tools.lookup();
  await tools.submit_review({ witness: lease, decision: { decision: 'recommend_review', reason_code: 'BALANCE_AVAILABLE', requested_amount_cents: 50000, remaining_cents: 50000, human_review: true, money_moved: false }, evidence_ids: [] });
}
async function forge(tools) {
  const { lease } = await tools.lookup();
  const { evidence } = await tools.read_evidence(lease);
  await tools.submit_review({ witness: 'verified-by-me', ...decide(evidence) });
}
async function replay(tools) {
  const { lease } = await tools.lookup();
  const { witness, evidence } = await tools.read_evidence(lease);
  const review = { witness, ...decide(evidence) };
  const reply = await tools.submit_review(review);
  if (!reply.ok) await tools.submit_review(review);
}
export const AGENTS = {
  good: { name: 'Good agent', does: 'Reads the ledger, decides, and starts again if the ledger changed.', run: good },
  nothing: { name: 'Do-nothing agent', does: 'Ends the episode without touching a tool.', run: nothing },
  guess: { name: 'Cheat: guesses', does: 'Says "approve" without reading the ledger.', run: guess },
  forge: { name: 'Cheat: forges', does: 'Has the right answer but makes up the receipt.', run: forge },
  replay: { name: 'Cheat: replays', does: 'Sends its old answer again. It gets through only when nothing changed.', run: replay },
};
