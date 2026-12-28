// The refund rules, step for step the same as refund_check.py. tests/parity.test.mjs runs both on
// every fixture and on random ledgers and compares the whole result. Read-only: nothing here can pay.
export const POLICY_VERSION = 'refund-check/1.0';
const MAX_ROWS = 1000;
const CURRENCIES = new Set(['INR', 'USD', 'EUR', 'GBP', 'CAD', 'AUD', 'SGD', 'JPY']);
const PAYMENT = new Set(['captured', 'pending', 'failed', 'voided']);
const REFUND = new Set(['succeeded', 'pending', 'failed']);
const FIELDS = {
  request: ['id', 'order_id', 'currency', 'amount_cents'], orders: ['id', 'currency', 'amount_cents'],
  payments: ['id', 'order_id', 'currency', 'amount_cents', 'status'],
  refunds: ['id', 'order_id', 'payment_id', 'request_id', 'currency', 'amount_cents', 'status'],
};
const isObject = v => v !== null && typeof v === 'object' && !Array.isArray(v);
const goodAmount = v => typeof v === 'number' && Number.isInteger(v) && v > 0 && v <= 1e12;
const goodCurrency = v => typeof v === 'string' && /^[A-Z]{3}$/.test(v);
const goodId = v => typeof v === 'string' && [...v].length > 0 && [...v].length <= 128 && v.trim() === v && !/[\p{C}\p{Zl}\p{Zp}]|(?! )\p{Zs}/u.test(v);
const cite = (table, row) => `${table}:${row.id}`;

class Stop extends Error {
  constructor(code, reason, evidence = []) { super(reason); this.code = code; this.reason = reason; this.evidence = evidence; }
}

export function analyze(input) {
  const trace = [], evidence = [];
  let currency = null, requested = null, remaining = null;
  const step = (tool, outcome, ids = [], detail = '') => {
    const items = [...new Set(ids)];
    for (const i of items) if (!evidence.includes(i)) evidence.push(i);
    trace.push({ step: trace.length + 1, tool, outcome, evidence_ids: items, detail });
  };
  const fail = (code, reason, ids) => { throw new Stop(code, reason, ids); };
  const finish = (decision, code, reason) => {
    step('human_review_gate', decision, [], 'Recommendation only. No transaction API exists.');
    return {
      policy_version: POLICY_VERSION, decision, reason_code: code, reason, human_review: true, money_moved: false,
      currency, requested_amount_cents: requested, remaining_cents: remaining,
      remaining_after_requested_cents: decision === 'recommend_review' && remaining !== null && requested !== null ? remaining - requested : null,
      evidence_ids: evidence, trace,
    };
  };
  try {
    step('plan', 'ready', [], 'Validate → link order/payment → check refund history → human review.');
    if (!isObject(input)) fail('INVALID_INPUT', 'Case must be a JSON object.');
    if (!isObject(input.request)) fail('INVALID_INPUT', 'A request object is required.');
    const all = { request: [input.request] };
    for (const t of ['orders', 'payments', 'refunds']) {
      const rows = input[t];
      if (!Array.isArray(rows) || rows.length > MAX_ROWS || rows.some(r => !isObject(r))) fail('INVALID_INPUT', `${t} must be a list of objects (max ${MAX_ROWS}).`);
      all[t] = rows;
    }
    for (const [t, rows] of Object.entries(all)) {
      const ids = new Set();
      for (const row of rows) {
        if (FIELDS[t].some(k => !Object.hasOwn(row, k))) fail('INVALID_INPUT', `${t} record has missing required fields.`);
        if (!['id', 'order_id', 'payment_id', 'request_id'].filter(k => FIELDS[t].includes(k)).every(k => goodId(row[k]))) fail('INVALID_INPUT', `${t} record contains an invalid identifier.`);
        if (!goodCurrency(row.currency) || !CURRENCIES.has(row.currency)) fail('INVALID_CURRENCY', `${t} record uses an unsupported or malformed currency.`);
        if (!goodAmount(row.amount_cents)) fail('INVALID_AMOUNT', `${t} record amount must be a positive integer in minor units.`);
        if (ids.has(row.id)) fail('DUPLICATE_RECORD_ID', `${t} contains repeated record identifiers.`, [cite(t, row)]);
        ids.add(row.id);
        if (t === 'payments' || t === 'refunds') {
          const ok = t === 'payments' ? PAYMENT : REFUND;
          if (typeof row.status !== 'string' || !ok.has(row.status)) fail('INVALID_STATUS', `${t} has an unknown status.`, [cite(t, row)]);
        }
      }
    }
    const { request } = input, { orders, payments, refunds } = all;
    currency = request.currency; requested = request.amount_cents;
    step('validate', 'passed', [cite('request', request)], 'Types, IDs, currency and minor units validated.');

    const orderBy = new Map(orders.map(r => [r.id, r])), payBy = new Map(payments.map(r => [r.id, r]));
    for (const p of payments) {
      const o = orderBy.get(p.order_id);
      if (!o || o.currency !== p.currency) fail('LEDGER_LINK_CONFLICT', 'Payment points to a missing order or incompatible currency.', [cite('payments', p)]);
    }
    for (const r of refunds) {
      const p = payBy.get(r.payment_id), o = orderBy.get(r.order_id);
      if (!p || !o || p.order_id !== r.order_id || new Set([r.currency, p.currency, o.currency]).size !== 1) fail('LEDGER_LINK_CONFLICT', 'Refund contradicts its linked order or payment.', [cite('refunds', r)]);
    }
    const order = orderBy.get(request.order_id);
    if (!order) fail('ORDER_NOT_FOUND', 'No order matches the request.');
    const oe = cite('orders', order);
    if (order.currency !== request.currency) fail('CURRENCY_MISMATCH', 'Requested currency differs from the order currency.', [oe]);
    const paid = payments.filter(p => p.order_id === request.order_id), pe = paid.map(p => cite('payments', p));
    if (paid.length !== 1) fail('AMBIGUOUS_PAYMENT', 'Expected exactly one payment; missing or split/multiple payments need review.', [oe, ...pe]);
    const [payment] = paid;
    if (payment.status !== 'captured') fail('PAYMENT_NOT_CAPTURED', 'Payment is not confirmed captured.', [oe, ...pe]);
    if (payment.amount_cents !== order.amount_cents) fail('PAYMENT_AMOUNT_CONFLICT', 'Captured payment does not match the order total.', [oe, ...pe]);
    step('lookup_order_payment', 'linked', [oe, ...pe], 'Exactly one captured payment matches order and currency.');

    const same = refunds.filter(r => r.request_id === request.id), past = refunds.filter(r => r.payment_id === payment.id), re = past.map(r => cite('refunds', r));
    if (same.length > 1) fail('REQUEST_ID_CONFLICT', 'Multiple refunds use the same request ID.', same.map(r => cite('refunds', r)));
    if (same.length && !past.includes(same[0])) fail('REQUEST_ID_CONFLICT', 'Request ID already belongs to a different order or payment.', [cite('refunds', same[0])]);
    if (new Set(past.map(r => r.request_id)).size !== past.length) fail('REQUEST_ID_CONFLICT', 'Refund history contains repeated request IDs.', re);
    if (past.some(r => r.status === 'pending')) fail('PENDING_REFUND', 'Refund history includes an unsettled refund; refresh payment records.', re);
    for (const r of past) if (r.amount_cents > payment.amount_cents) fail('REFUND_AMOUNT_CONFLICT', 'Refund exceeds captured amount.', [cite('refunds', r)]);
    const settled = past.filter(r => r.status === 'succeeded').reduce((t, r) => t + r.amount_cents, 0);
    if (settled > payment.amount_cents) fail('REFUND_AMOUNT_CONFLICT', 'Successful refund history exceeds capture.', re);
    remaining = payment.amount_cents - settled;
    step('reconcile_refund_history', 'calculated', re, 'Remaining = captured payment minus settled refunds; failed refunds do not reduce balance.');
    if (same.length) {
      const [old] = same;
      if (old.amount_cents !== request.amount_cents) fail('REQUEST_ID_CONFLICT', 'Existing request ID has a different amount.', [cite('refunds', old)]);
      if (old.status !== 'succeeded') fail('REQUEST_RETRY_REVIEW', 'Prior attempt did not settle; a human must confirm retry eligibility.', [cite('refunds', old)]);
      return finish('duplicate', 'DUPLICATE_REQUEST', 'Identical request is already settled. Do not repeat it.');
    }
    if (request.amount_cents > remaining) fail('INSUFFICIENT_REFUND_BALANCE', 'Requested amount exceeds verified remaining refundable balance.', re);
    return finish('recommend_review', 'BALANCE_AVAILABLE', 'Evidence supports the requested amount. Human must confirm refund policy and approve any action.');
  } catch (e) {
    if (!(e instanceof Stop)) throw e;
    step('exception_gate', 'held', e.evidence, e.reason);
    return finish('abstain', e.code, e.reason);
  }
}
