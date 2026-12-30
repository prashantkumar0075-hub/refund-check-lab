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
  const orderIds = new Set([...text.matchAll(/\bTL-\d{5}\b/gi), ...ticket.subject.matchAll(/\bTL-\d{5}\b/gi)].map(m => m[0].toUpperCase()));
  if (orderIds.size > 1) return ask('Your message mentions different order numbers. Which single order should we look at?', []);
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
  // A ticket represents a single claim. Never guess which amount to use.
  const markers = [...text.matchAll(/₹|\bRs\b\.?|\bINR\b|\b(?:Rs\.?|INR)(?=\d)/gi)];
  if (markers.length > 1) return ask('I see more than one amount. What single total should we check for this order?', []);
  const money = find(text, /(?:₹|\bRs\.?|\bINR)\s*(\d+(?:,\d+)*(?:\.\d+)?)/i);
  let cents;
  if (markers.length) {
    const raw = money?.m[1] ?? '';
    const tail = money ? text.slice(money.at + money.quote.length) : '';
    const [wholePart, fraction = ''] = raw.split('.');
    cents = Number(wholePart.replace(/,/g, '') + fraction.padEnd(2, '0'));
    if (!/^(?:\d+|\d{1,3}(?:,\d{3})+|\d{1,2}(?:,\d{2})+,\d{3})(?:\.\d{1,2})?$/.test(raw)
        || /^[\w]|^[.,]+\d|^\s*(?:\+|plus|or|and)\s*\d/i.test(tail)
        || !Number.isSafeInteger(cents) || cents <= 0)
      return ask('What exact refund amount should we check? Please use one rupee amount with at most two decimal places.', []);
  }
  const share = find(text, /\b(zero|one|two|three|four|five|six|seven|eight|nine|ten|\d+)\s+of\s+(?:the |my )?(zero|one|two|three|four|five|six|seven|eight|nine|ten|\d+)\b/i);
  let amount, sku = null, what, count = null;
  if ((whole || twice) && money && cents !== order.amount_cents)
    return ask('The amount differs from the full payment. Which amount should we check?', []);
  if (twice) { note(twice, 'a second payment'); amount = order.amount_cents; what = 'one of the two payments'; }
  else if (whole) { note(whole, 'every item'); amount = order.amount_cents; what = 'the whole order'; }
  else {
    const lines = order.items.filter(i => skus.has(i.sku));
    if (lines.length > 1) return ask(`Is it ${lines.map(short).join(' or ')}?`, lines.map(i => ({ label: i.name, sku: i.sku })));
    if (lines.length === 1) {
      const [line] = lines;
      const parseCount = token => NUM[token.toLowerCase()] ?? Number(token);
      // Accept an explicit quantity immediately before the identified product.
      // A fractional, negative, formatted or contradictory quantity must fail closed.
      const productHit = skus.get(line.sku);
      const directAt = at => {
        const prefix = text.slice(0, at);
        const explicit = /(?:^|[\s(])((?:all(?:\s+the)?(?:\s+(?:zero|one|two|three|four|five|six|seven|eight|nine|ten|[+-]?\d[\d,.]*))?|zero|one|two|both|three|four|five|six|seven|eight|nine|ten|a|[+-]?\d[\d,.]*))\s*$/i.exec(prefix);
        return explicit ? {quote: explicit[1], at: explicit.index + explicit[0].indexOf(explicit[1])} : null;
      };
      const direct = directAt(productHit.at);
      const claims = new Map();
      for (const item of named.filter(word => word.sku === line.sku)) {
        for (const match of text.matchAll(new RegExp(`\\b${esc(item.phrase)}\\b`, 'gi'))) {
          const claim = directAt(match.index);
          if (claim) claims.set(claim.at, claim.quote.toLowerCase().replace(/\s+/g, ' '));
        }
      }
      if (new Set(claims.values()).size > 1) {
        return ask('Your message gives different quantities. How many of this item should we look at?', []);
      }
      let n = null, statedTotal = null;
      const quantityHit = share ?? direct;
      if (share) {
        n = parseCount(share.m[1]);
        statedTotal = parseCount(share.m[2]);
      } else if (direct) {
        const phrase = direct.quote.toLowerCase();
        if (/^all(?:\s|$)/.test(phrase)) {
          const tail = phrase.replace(/^all(?:\s+the)?\s*/, '');
          n = tail ? parseCount(tail) : line.qty;
          statedTotal = n;
        } else {
          n = parseCount(phrase);
          if (phrase === 'both') statedTotal = 2;
        }
      }
      if (quantityHit && (!Number.isSafeInteger(n) || n < 1 || n > line.qty ||
          (statedTotal !== null && statedTotal !== line.qty))) {
        note(quantityHit, 'quantity conflicts with the order');
        return ask(`The order has ${line.qty} of this item. How many should we look at?`, []);
      }
      if (!quantityHit && line.qty > 1) {
        return ask(`The order has ${line.qty} of this item. How many should we look at?`, []);
      }
      if (quantityHit) { note(quantityHit, `${n} of ${line.qty}`); amount = line.price * n; } else amount = line.price * line.qty;
      sku = line.sku; what = n && n < line.qty ? `${n} of ${line.qty} × ${line.name}` : line.name; count = n && n < line.qty ? n : null;
    }
    if (money) {
      const said_ = cents; note(money, 'the amount asked for');
      if (amount !== undefined && said_ !== amount) return ask(`You mention ${money.quote}, but the ${what} cost ${rupees(amount)}. Which should we look at?`, []);
      amount ??= said_; what ??= order.id;
    }
    if (amount === undefined && order.items.length === 1 && skus.size === 0) {
      const [line] = order.items;
      if (line.qty > 1) return ask(`The order has ${line.qty} of this item. How many should we look at?`, []);
      amount = line.price * line.qty; sku = line.sku; what = line.name;
    }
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
