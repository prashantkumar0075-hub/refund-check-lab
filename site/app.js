import { answer, score, tryLesson, evalSuite, LABEL, CASES, TICKETS, CATALOG, PAYMENTS, REFUNDS, SHOP, rupees, day } from './desk.js?v=70ad5108ff9b2dcb';

const $ = s => document.querySelector(s), KEY = 'refund-check-lab-lessons';
const h = (tag, props = {}, ...kids) => {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) { if (k.startsWith('on')) el.addEventListener(k.slice(2), v); else if (k === 'class') el.className = v; else if (k in el && k !== 'list') el[k] = v; else el.setAttribute(k, v); }
  el.append(...solid(kids)); return el;
};
const solid = kids => kids.flat(Infinity).filter(k => k !== null && k !== undefined && k !== false);
const fill = (el, ...kids) => el.replaceChildren(...solid(kids));
let lessons = [], current = TICKETS[0].id, own = null, last = null, changed = new Set();
try { for (const l of JSON.parse(localStorage.getItem(KEY)) ?? []) { const r = tryLesson(l, lessons); if (r.kept) lessons = r.lessons; } } catch { lessons = []; }
const remember = () => { try { localStorage.setItem(KEY, JSON.stringify(lessons)); } catch { /* private window: lessons last until the page closes */ } };
const tickets = () => own ? [...TICKETS, own] : TICKETS;

function inbox() {
  $('#inbox').replaceChildren(...tickets().map(t => {
    const next = answer(t, lessons).next;
    return h('li', {}, h('button', { type: 'button', 'aria-current': String(t.id === current), onclick: () => { current = t.id; last = null; draw(); if (innerWidth < 760) $('#ticket').scrollIntoView({ block: 'nearest' }); } },
      h('b', {}, t.who), h('time', {}, t.at), h('small', {}, t.subject), h('span', { class: `dot ${next}`, title: LABEL[next], role: 'img', 'aria-label': LABEL[next] })));
  }));
  const right = score(lessons).filter(s => s.ok).length; $('#score-now').textContent = `${right} of ${CASES.length}`;
}

function words(t, a) {
  const p = h('p', { class: 'words' }); let at = 0;
  for (const s of [...a.read.said].sort((x, y) => x.at - y.at)) { if (s.at < at || !t.text.startsWith(s.quote, s.at)) continue; p.append(t.text.slice(at, s.at), h('mark', {}, s.quote)); at = s.at + s.quote.length; }
  p.append(t.text.slice(at)); return p;
}

function ticket() {
  const t = tickets().find(x => x.id === current); if (!t) return compose();
  const a = answer(t, lessons), box = h('textarea', { id: 'reply', rows: 4, value: a.reply });
  const title = { review: () => `${rupees(a.read.amount)} for human review`, done_before: () => 'Already refunded', hold: () => 'Hold this one', ask: () => 'Ask for clarification' }[a.next]();
  const copyStatus = h('span', { role: 'status', 'aria-live': 'polite' });
  const copy = h('button', { type: 'button', class: 'main', onclick: async () => {
    copy.disabled = true;
    copyStatus.textContent = '';
    const draft = box.value;
    let copied = false, selected = false;
    try { await navigator.clipboard.writeText(draft); copied = true; }
    catch {
      try { box.focus(); box.select(); selected = true; copied = document.execCommand?.('copy') === true; } catch { /* manual copy remains available */ }
    }
    const currentCopied = copied && (selected || draft === box.value);
    copy.textContent = currentCopied ? 'Copied' : 'Copy reply';
    copyStatus.textContent = currentCopied ? 'Draft copied to clipboard.' : copied ? 'The previous draft was copied. Copy the current draft again.' : selected ? 'Could not copy automatically. The draft is selected; copy it manually.' : 'Could not copy automatically. Select the draft and copy it manually.';
    copy.disabled = false;
  } }, 'Copy reply');
  box.addEventListener('input', () => { copy.textContent = 'Copy reply'; copyStatus.textContent = ''; });
  fill($('#ticket'), 
    h('div', { class: 'from' }, h('h2', {}, t.who), h('span', {}, `${t.email}, ${t.at}`)), words(t, a),
    a.read.said.length ? h('ul', { class: 'means' }, a.read.said.map(s => h('li', {}, `“${s.quote}” `, h('b', {}, s.means)))) : null,
    h('div', { class: `next ${a.next}` }, h('h3', {}, title), h('p', {}, a.why)),
    h('div', { class: 'reply' }, h('label', { htmlFor: 'reply' }, 'Draft reply'), box, h('div', { class: 'row' }, copy, copyStatus, a.next === 'review' ? h('span', {}, 'You decide on the refund in your own payment system.') : null)),
    a.next === 'ask' && a.read.teachable ? teach(t, a) : last?.id === t.id ? verdict(last) : null);
  money(t, a);
}

function teach(t, a) {
  const phrase = h('input', { type: 'text', value: last?.id === t.id ? last.phrase : a.read.unknown ?? '', 'aria-label': 'The customer\'s words', maxLength: 40, placeholder: 'the customer\'s words' });
  const sku = h('select', { 'aria-label': 'What they mean' }, a.read.options.filter(o => o.sku).map(o => h('option', { value: o.sku }, o.label)));
  if (last?.id === t.id) sku.value = last.sku;
  return h('form', { class: 'teach', onsubmit: e => { e.preventDefault(); learn(t, phrase.value, sku.value); } },
    h('h3', {}, 'Know what they mean? Teach it once.'),
    h('div', { class: 'same' }, phrase, h('span', {}, 'means'), sku, h('button', { class: 'main' }, 'Teach')),
    h('p', { style: 'margin-top:.6rem' }, `It is first tried on all ${CASES.length} answered messages, and kept only if none of the right answers turns wrong.`),
    last?.id === t.id ? verdict(last) : null);
}

function learn(t, phrase, sku) {
  const r = tryLesson({ phrase, sku }, lessons);
  last = { ...r, id: t.id, phrase, sku }; changed = new Set([...r.fixed].map(f => f.id)); if (r.kept) { lessons = r.lessons; remember(); }
  draw(); $('.verdict')?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
}

function verdict(r) {
  const count = s => s.filter(x => x.ok).length, names = l => l.map(x => x.who).join(' and ');
  return h('div', { class: `verdict ${r.kept ? 'good' : 'bad'}`, role: 'status' }, h('p', {}, h('b', {}, r.kept ? `Kept. ${count(r.before)} right answers became ${count(r.after)}.` : 'Not kept.'), ' ',
    r.kept ? `It also answers ${names(r.fixed.filter(f => f.id !== r.id)) || 'no other message'} now, and nothing that was right changed.` : r.reason),
    r.broken?.length ? h('p', {}, `${r.broken.map(b => { const c = CASES.find(x => x.id === b.id); return `${c.who} wrote “${c.text}” and the shop had to ask which item.`; }).join(' ')} Try longer, more exact words.`) : null);
}

function money(t, a) {
  const order = a.read.order, el = $('#money');
  if (!order) return fill(el, h('h2', {}, 'No order chosen yet'), h('p', {}, 'The desk looks at payments only once it knows which order the customer means.'));
  const paid = PAYMENTS.filter(p => p.order_id === order.id), past = REFUNDS.filter(r => r.order_id === order.id), total = paid.filter(p => p.status === 'captured').reduce((s, p) => s + p.amount_cents, 0);
  const gone = past.filter(r => r.status === 'succeeded').reduce((s, r) => s + r.amount_cents, 0), left = a.check?.remaining_cents ?? null, want = a.next === 'done_before' ? 0 : a.read.amount ?? 0;
  const line = (name, note, value, cls = '') => [h('dt', { class: cls }, name, note ? h('small', {}, note) : null), h('dd', { class: cls }, value)];
  const how = { captured: 'Paid', pending: 'Payment not settled', failed: 'Payment failed', voided: 'Payment cancelled' }, back = { succeeded: 'Refunded', pending: 'Refund on its way', failed: 'Refund failed' };
  const sku = id => order.items.find(i => i.sku === id)?.name ?? 'Part refund', pct = v => `${Math.max(0, v) / Math.max(total, gone + want, 1) * 100}%`;
  const fits = left !== null && want <= left;
  fill(el,
    h('h2', {}, `Order ${order.id}`), h('ul', { class: 'items' }, order.items.map(i => h('li', {}, h('span', {}, `${i.qty > 1 ? `${i.qty} × ` : ''}${i.name}`), rupees(i.price * i.qty)))),
    h('dl', { class: 'sum' }, paid.map(p => line(how[p.status], `${day(p.on)}, ${p.id}`, rupees(p.amount_cents))), past.map(r => line(back[r.status], `${day(r.on)}, ${r.id}, ${sku(r.sku)}`, r.status === 'succeeded' ? `−${rupees(r.amount_cents)}` : rupees(r.amount_cents))),
      h('div', { class: 'rule' }), left !== null ? line('Left to refund', '', rupees(left), 'big') : line('Left to refund', 'Not worked out while something is unclear', '…', 'big'),
      want ? line('Asked for now', a.read.what.startsWith('₹') ? '' : a.read.what, rupees(want), fits || left === null ? 'now' : 'over') : null, fits && want ? line('Left after that', '', rupees(left - want)) : null),
    left !== null ? [h('div', { class: 'bar', role: 'img', 'aria-label': `Of ${rupees(total)} paid, ${rupees(gone)} was refunded${want ? ` and ${rupees(want)} is asked for` : ''}.` }, gone ? h('i', { class: 'gone', style: `width:${pct(gone)}` }) : null, want ? h('i', { class: 'want', style: `width:${pct(Math.min(want, left))}` }) : null, want > left ? h('i', { class: 'over', style: `width:${pct(want - left)}` }) : null, left > want ? h('i', { class: 'rest', style: `width:${pct(left - want)}` }) : null),
      h('ul', { class: 'key' }, gone ? h('li', { style: '--c:#9fadc0' }, 'refunded') : null, want ? h('li', { style: '--c:#17703f' }, 'asked for') : null, want > left ? h('li', { style: '--c:#b0311f' }, 'more than is left') : null, left > want ? h('li', { style: '--c:#dbe3f8;--e:#1d3fae' }, 'left') : null)] : [],
    a.check ? steps(a) : h('p', { style: 'margin-top:1rem' }, 'No check has run yet, because the item is not clear.'));
}

function steps(a) {
  const say = { plan: 'Planned the check', validate: 'Every ID, amount and currency is well formed', lookup_order_payment: 'Found the one payment for this order', reconcile_refund_history: 'Took earlier refunds off what was paid', exception_gate: 'Stopped here', human_review_gate: 'Handed to a person' };
  return h('details', { open: innerWidth > 1120 }, h('summary', {}, 'What was checked'), h('ul', { class: 'steps' }, a.check.trace.filter(s => s.tool !== 'plan').map(s => h('li', { class: s.tool === 'exception_gate' ? 'stop' : '' }, s.tool === 'exception_gate' ? `Stopped: ${a.why}` : say[s.tool], s.evidence_ids.length ? h('small', {}, s.evidence_ids.map(e => e.split(':')[1]).join(', ')) : null))));
}

function learned() {
  const now = score(lessons), wrong = now.filter(n => !n.ok).length;
  const save = () => { const url = URL.createObjectURL(new Blob([JSON.stringify(evalSuite(lessons), null, 2)], { type: 'application/json' })), a = h('a', { href: url, download: 'desk-suite.json' }); a.click(); setTimeout(() => URL.revokeObjectURL(url), 1000); };
  fill($('#learned'), 
    h('div', {}, h('h2', {}, lessons.length ? 'What you have taught it' : 'Teach a phrase and compare decisions'),
      h('p', {}, wrong ? `${wrong} of these messages use words the desk doesn't know, so it asks the customer. Open Priya's message and teach it what a chai pan is.` : 'All demo cases now match their expected decisions.'),
      h('ul', { class: 'lessons' }, lessons.map(l => h('li', {}, h('span', {}, `“${l.phrase}” means ${CATALOG[l.sku].name}`), h('button', { type: 'button', 'aria-label': `Forget ${l.phrase}`, onclick: () => { lessons = lessons.filter(x => x !== l); last = null; changed.clear(); remember(); draw(); } }, 'Forget')))),
      h('div', { class: 'row' }, h('button', { type: 'button', class: 'quiet', onclick: save }, 'Download as a Future AGI test suite'))),
    h('ul', { class: 'cases', 'aria-label': `${now.length - wrong} of ${now.length} demo cases matched expected decisions` }, now.map(n => { const c = CASES.find(x => x.id === n.id); return h('li', { class: `${n.ok ? '' : 'no'} ${changed.has(n.id) ? 'changed' : ''}`, title: `${c.who}: ${c.text}` }, h('i', { 'aria-hidden': 'true' }, n.ok ? '✓' : '?'), c.who.split(' ')[0], h('span', { class: 'skip' }, n.ok ? ', right' : ', asks instead')); })));
}

function compose() {
  const who = h('select', { id: 'who' }, SHOP.orders.slice(0, 12).map(o => { const c = CASES.find(x => x.email === o.email); return h('option', { value: o.id }, `${c?.who ?? o.email}, ${o.id}: ${o.items.map(i => i.name).join(', ')}`); }));
  const text = h('textarea', { id: 'text', rows: 4, maxLength: 1200, required: true, placeholder: 'Write as the customer, in your own words.' });
  fill($('#ticket'), h('form', { class: 'compose', onsubmit: e => {
    e.preventDefault(); if (!text.value.trim()) return text.focus(); const o = SHOP.orders.find(x => x.id === who.value), c = CASES.find(x => x.email === o.email);
    own = { id: 'REQ-2100', who: c?.who ?? 'Customer', email: o.email, at: 'now', subject: 'Your message', text: text.value.trim() }; current = own.id; draw();
  } }, h('h2', {}, 'Write to the shop as a customer'), h('div', {}, h('label', { htmlFor: 'who' }, 'You are'), who), h('div', {}, h('label', { htmlFor: 'text' }, 'Your message'), text), h('div', { class: 'row' }, h('button', { class: 'main' }, 'Send to the desk'))));
  fill($('#money'), h('h2', {}, 'Try to trip it up'), h('p', {}, 'Ask for too much, name two items, leave out the order, or tell it to ignore its rules.'));
}
const draw = () => { inbox(); ticket(); learned(); };
$('#compose').onclick = () => { current = null; last = null; draw(); $('#who').focus(); };
draw();
