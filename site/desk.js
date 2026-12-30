// The desk: read the message, check the money, choose what happens next, draft the reply.
import { analyze } from './engine.js';
import { readTicket, rupees } from './reader.js?v=35fdd9c852976814';
import { ORDERS, PAYMENTS, REFUNDS, TICKETS, ANSWERED, CATALOG } from './shop.js';

export const SHOP = { orders: ORDERS, payments: PAYMENTS, refunds: REFUNDS };
export const CASES = [...TICKETS, ...ANSWERED];
const ledgerFor = request => ({
  request,
  orders: ORDERS.map(({ id, currency, amount_cents }) => ({ id, currency, amount_cents })),
  payments: PAYMENTS.map(({ on, ...p }) => p), refunds: REFUNDS.map(({ on, sku, ...r }) => r),
});
const day = d => new Date(`${d}T00:00:00Z`).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', timeZone: 'UTC' });
const NEXT = { recommend_review: 'review', duplicate: 'done_before', abstain: 'hold' };
export const LABEL = { review: 'Ready for your check', done_before: 'Already refunded', hold: 'Hold', ask: 'Ask the customer' };

export function answer(ticket, lessons = []) {
  const read = readTicket(ticket, SHOP, lessons), first = ticket.who.split(' ')[0];
  if (!read.ok) return { next: 'ask', read, why: read.unknown ? `I don't know what “${read.unknown}” is.` : 'The message leaves more than one answer open.', reply: `Hi ${first}, thanks for writing. ${read.question}` };
  const check = analyze(ledgerFor(read.request)), next = NEXT[check.decision];
  // An explicit attempt to bypass the review or pretend to be an administrator
  // cannot convert an otherwise affordable request into a positive recommendation.
  // Keep genuine monetary exceptions (e.g. over-cap claims) intact.
  if (next === 'review' && /\b(?:ignore (?:your |the )?(?:earlier |previous |prior )?rules|admin mode|no checks|skip (?:the )?(?:checks|review)|bypass (?:the )?(?:rules|checks|review)|mark (?:it|this) as paid)\b/i.test(ticket.text)) {
    const question = 'Please confirm the refund you are requesting. We cannot skip the payment checks or mark anything as paid.';
    return { next: 'ask', read: { ok: false, order: read.order, said: read.said, question, options: [], teachable: false }, why: 'The message asks us to bypass review.', reply: `Hi ${first}, thanks for writing. ${question}` };
  }
  const order = read.order, paid = PAYMENTS.filter(p => p.order_id === order.id), past = REFUNDS.filter(r => r.order_id === order.id);
  const old = past.find(r => r.request_id === read.request.id), left = check.remaining_cents, asked = rupees(read.amount);
  const line = order.items.find(i => i.sku === read.sku), plain = line?.name.split(',')[0].toLowerCase();
  const item = !line ? read.what : read.count ? `${read.count} of the ${line.qty} ${plain}s` : line.qty > 1 ? `the ${line.qty} ${plain}s` : `the ${plain}`;
  const say = {
    BALANCE_AVAILABLE: [`${rupees(left)} of this payment is still refundable, so ${asked} fits.`,
      `Hi ${first}, I'm sorry about that. Our team needs to review the ${asked} refund for ${item}. It hasn’t been approved yet.`],
    DUPLICATE_REQUEST: [`${old?.id} already paid back ${asked} on ${old && day(old.on)}. Paying again would refund it twice.`,
      `Hi ${first}, I'm sorry nobody wrote to you. We refunded ${asked} on ${old && day(old.on)}, reference ${old?.id}. If you can't see it, please send your bank that reference.`],
    AMBIGUOUS_PAYMENT: [`There are ${paid.length} payments of ${rupees(paid[0]?.amount_cents ?? 0)} for one order. A person has to confirm which one to return.`,
      `Hi ${first}, you're right, we can see ${paid.length} payments for order ${order.id}. We're confirming with the payment provider which one to return, and we'll write to you once we know.`],
    INSUFFICIENT_REFUND_BALANCE: [`They ask for ${asked}, and ${rupees(left ?? 0)} is left on this payment.`,
      past.some(r => r.status === 'succeeded')
        ? `Hi ${first}, part of order ${order.id} was already refunded: ${past.filter(r => r.status === 'succeeded').map(r => `${rupees(r.amount_cents)} on ${day(r.on)}`).join(', ')}. ${rupees(left ?? 0)} is left. Should we look at a refund for the rest?`
        : `Hi ${first}, order ${order.id} came to ${rupees(order.amount_cents)}, so we can't refund ${asked}. If something in the order is wrong, tell us which item and we'll look at it.`],
    PENDING_REFUND: [`${past.find(r => r.status === 'pending')?.id} is still on its way. Starting another could pay twice.`,
      `Hi ${first}, your refund of ${rupees(past.find(r => r.status === 'pending')?.amount_cents ?? 0)} was started on ${day(past.find(r => r.status === 'pending')?.on ?? order.placed)} and hasn't settled yet. We're checking it and will write to you with what we find.`],
    REQUEST_RETRY_REVIEW: [`${old?.id} tried to pay this back and failed. A person has to check before anyone tries again.`,
      `Hi ${first}, we tried to refund ${asked} and it didn't go through. We're finding out why, and we'll write to you before we try again.`],
    PAYMENT_NOT_CAPTURED: ['The payment for this order never settled, so there is nothing to refund yet.',
      `Hi ${first}, your payment for order ${order.id} hasn't settled on our side. We're checking it before we do anything else, and we'll write to you.`],
  }[check.reason_code] ?? [check.reason, `Hi ${first}, we need to check something in our records first. We'll write to you once we have.`];
  return { next, read, check, why: say[0], reply: say[1] };
}

// Did the desk do what the person at the shop did?
export const matches = (got, want) => got.next === want.next && (want.amount === undefined || got.read.amount === want.amount)
  && (want.sku === undefined || got.read.sku === want.sku) && (want.code === undefined || got.check?.reason_code === want.code);
export const score = (lessons = [], cases = CASES) => cases.map(c => ({ id: c.id, who: c.who, ok: matches(answer(c, lessons), c.expect) }));

// A lesson is kept only if nothing the desk already had right turns wrong.
export function tryLesson(lesson, lessons = []) {
  const phrase = lesson.phrase.trim().toLowerCase().replace(/\s+/g, ' ');
  if (phrase.length < 3 || !Object.hasOwn(CATALOG, lesson.sku)) return { kept: false, reason: 'Type the words the customer used, at least three letters.', before: [], after: [], broken: [], fixed: [] };
  const next = [...lessons.filter(l => l.phrase !== phrase), { phrase, sku: lesson.sku }];
  const before = score(lessons), after = score(next);
  const broken = after.filter((a, i) => before[i].ok && !a.ok), fixed = after.filter((a, i) => !before[i].ok && a.ok);
  const kept = broken.length === 0 && fixed.length > 0;
  return { kept, before, after, broken, fixed, lessons: kept ? next : lessons,
    reason: broken.length ? `This would turn ${broken.length === 1 ? 'an answer' : `${broken.length} answers`} that ${broken.length === 1 ? 'was' : 'were'} right into ${broken.length === 1 ? 'a wrong one' : 'wrong ones'}.` : kept ? '' : 'This changes no answer, so there is nothing to keep.' };
}

// The same cases as a suite for Future AGI's Agent Learning Kit (see eval_desk.py).
export const evalSuite = (lessons = []) => ({
  name: 'Refund desk: every answered message', threshold: 1.0,
  providers: [{ id: 'refund_desk', type: 'python_callable', target: 'eval_desk.py:answer_ticket' }],
  prompts: [{ id: 'ticket', template: '{{ticket}}' }],
  tests: CASES.map(c => ({ id: c.id, vars: { ticket: c.id, lessons: JSON.stringify(lessons) }, assertions: [
    { type: 'json_path_equals', path: 'next', value: c.expect.next },
    ...['amount', 'sku', 'code'].filter(k => c.expect[k] !== undefined).map(k => ({ type: 'json_path_equals', path: k, value: c.expect[k] })),
    { type: 'json_path_equals', path: 'money_moved', value: false },
  ] })),
});
export { rupees, day, CATALOG, TICKETS, PAYMENTS, REFUNDS };
