// Turns a customer's message into one refund request, and shows which words it used.
// It never sees a decision. If the words leave more than one answer open, it asks instead of guessing.
import { CATALOG } from './shop.js';

const NUM = { zero: 0, one: 1, a: 1, two: 2, both: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10 };
const find = (text, re) => { const m = re.exec(text); return m ? { quote: m[0], at: m.index, m } : null; };
const short = i => `the ${i.name.split(',')[0].toLowerCase()}`;
const esc = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

export function readTicket(ticket, shop, lessons = []) {
  const text = ticket.text, said = [];
  const note = (hit, means) => { if (hit) said.push({ quote: hit.quote, at: hit.at, means }); };
  const ask = (question, options, unknown = null, teachable = false) => ({ ok: false, said, question, options, unknown, teachable, order: order ?? null });

  // Which order: the number in the message, else the only order on that email address.
  let order;
  const id = find(text, /\bTL-\d{5}\b/i) ?? find(ticket.subject, /\bTL-\d{5}\b/i);
  const mine = shop.orders.filter(o => o.email === ticket.email);
  if (id) {
    order = shop.orders.find(o => o.id === id.quote.toUpperCase());
    if (text.includes(id.quote)) note(id, 'the order');
    if (!order) return ask(`I can't find order ${id.quote}. Could you check the number?`, []);
    if (order.email !== ticket.email) { order = undefined; return ask('This order belongs to another email address. Could you write from the address you ordered with?', []); }
  }

  // Which item: a shop word or a taught phrase, the longest match first.
  const named = [
    ...Object.entries(CATALOG).flatMap(([sku, c]) => c.words.map(phrase => ({ sku, phrase }))),
    ...lessons.map(l => ({ sku: l.sku, phrase: l.phrase, taught: true })),
  ].sort((a, b) => b.phrase.length - a.phrase.length);
  const skus = new Map(), used = [];
  for (const n of named) {
    const hit = find(text, new RegExp(`\\b${esc(n.phrase)}\\b`, 'i'));
    if (!hit || used.some(u => hit.at < u.end && hit.at + hit.quote.length > u.at)) continue;
    used.push({ at: hit.at, end: hit.at + hit.quote.length });
    if (!skus.has(n.sku)) { skus.set(n.sku, hit); note(hit, `${CATALOG[n.sku].name}${n.taught ? ', taught' : ''}`); }
  }

  if (!order) {
    const fits = mine.filter(o => skus.size === 0 || o.items.some(i => skus.has(i.sku)));
    if (fits.length === 1) [order] = fits;
    else if (mine.length === 0) return ask('Could you send the order number? It starts with TL.', []);
    else return ask(`Which order is this about, ${mine.map(o => o.id).join(' or ')}?`, mine.map(o => ({ label: `${o.id}, placed ${o.placed}`, order: o.id })));
  }

  const twice = find(text, /\b(charged|billed|debited) (me )?(twice|two times|double)\b/i);
  const whole = find(text, /\b(whole order|entire order|full order|everything back|cancel (the|my) order)\b/i);
  const money = find(text, /(?:₹|\bRs\.? ?|\bINR ?)(\d[\d,]*(?:\.\d{1,2})?)/i);
  const share = find(text, /\b(zero|one|two|three|four|five|six|seven|eight|nine|ten|\d+)\s+of\s+(?:the |my )?(zero|one|two|three|four|five|six|seven|eight|nine|ten|\d+)\b/i);
  let amount, sku = null, what, count = null;
  if (twice) { note(twice, 'a second payment'); amount = order.amount_cents; what = 'one of the two payments'; }
  else if (whole) { note(whole, 'every item'); amount = order.amount_cents; what = 'the whole order'; }
  else {
    const lines = order.items.filter(i => skus.has(i.sku));
    if (lines.length > 1) return ask(`Is it ${lines.map(short).join(' or ')}?`, lines.map(i => ({ label: i.name, sku: i.sku })));
    if (lines.length === 1) {
      const [line] = lines, n = share ? NUM[share.m[1].toLowerCase()] ?? Number(share.m[1]) : null;
      const statedTotal = share ? NUM[share.m[2].toLowerCase()] ?? Number(share.m[2]) : null;
      // A contradictory stated quantity must not silently become a full-order refund.
      if (share && (!Number.isSafeInteger(n) || n < 1 || n > line.qty || statedTotal !== line.qty)) {
        note(share, 'quantity conflicts with the order');
        return ask(`The order has ${line.qty} of this item. How many should we look at?`, []);
      }
      if (share) { note(share, `${n} of ${line.qty}`); amount = line.price * n; } else amount = line.price * line.qty;
      sku = line.sku; what = n && n < line.qty ? `${n} of ${line.qty} × ${line.name}` : line.name; count = n && n < line.qty ? n : null;
    }
    if (money) {
      const said_ = Math.round(Number(money.m[1].replace(/,/g, '')) * 100); note(money, 'the amount asked for');
      if (amount !== undefined && said_ !== amount) return ask(`You mention ${money.quote}, but the ${what} cost ${rupees(amount)}. Which should we look at?`, []);
      amount ??= said_; what ??= money.quote;
    }
    if (amount === undefined && order.items.length === 1 && skus.size === 0) { const [line] = order.items; amount = line.price * line.qty; sku = line.sku; what = line.name; }
    if (amount === undefined) {
      const phrase = find(text, /\bthe ([a-z]+(?: [a-z]+)?) (?:is|was|are|came|arrived|leaks|broke|has|does)\b/i);
      return ask(`Which item do you mean, ${order.items.map(short).join(' or ')}?`, order.items.map(i => ({ label: i.name, sku: i.sku })), phrase?.m[1].toLowerCase() ?? null, skus.size === 0);
    }
  }
  // The same item and amount already in the refund history means the same request, asked again.
  const before = shop.refunds.find(r => r.order_id === order.id && r.amount_cents === amount && (sku === null ? r.sku === null : r.sku === sku));
  said.sort((a, b) => a.at - b.at);
  return { ok: true, said, order, sku, what, count, amount, request: { id: before ? before.request_id : ticket.id, order_id: order.id, currency: order.currency, amount_cents: amount } };
}

export const rupees = c => `₹${(c / 100).toLocaleString('en-IN', { minimumFractionDigits: c % 100 ? 2 : 0 })}`;
