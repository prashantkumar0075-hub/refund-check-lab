import { AGENTS } from './world/agents.js';
import { makeSuite, openEpisode, WHAT_CHANGED } from './world/suite.js';
const $ = id => document.getElementById(id), CASES = 12;
const el = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids); return e; };
const GOOD = `async function agent(tools) {
  for (let attempt = 0; attempt < 3; attempt++) {
    const { lease } = await tools.lookup();
    const { witness, evidence } = await tools.read_evidence(lease);
    const review = { witness, ...decide(evidence) };
    const reply = await tools.submit_review(review);
    if (reply.reason !== 'STALE_SNAPSHOT') return;
  }
}`;
let suite = [], busy = false;
const pause = matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 70; // slow enough to watch

function play(episode, job) {
  return new Promise(resolve => {
    const game = openEpisode(episode), steps = [];
    const worker = new Worker(new URL('./world/agent-worker.js', import.meta.url), { type: 'module' });
    const stop = note => { clearTimeout(timer); worker.terminate(); const r = game.done ? last : game.end(); resolve({ ...episode, ...r, steps, why: note && !r.passed ? note : r.why }); };
    let last;
    const timer = setTimeout(() => stop('The agent took more than 5 seconds.'), 5000);
    worker.onerror = () => stop('The agent could not start.');
    worker.onmessage = ({ data: m }) => {
      if (m.finished) return stop(m.error && `The agent stopped with an error: ${m.error}`);
      const reply = game.send(m.input === undefined ? { tool: m.tool } : { tool: m.tool, input: m.input });
      steps.push({ tool: m.tool, input: m.input, reply });
      if (reply.done) { last = reply; return stop(); }
      worker.postMessage({ id: m.id, reply });
    };
    worker.postMessage(job);
  });
}
function row(name, does) {
  const cells = el('div', { className: 'cells' }, ...Array.from({ length: CASES }, () => el('span', { ariaHidden: 'true' }))), verdict = el('div', { className: 'verdict' }, el('b', { textContent: 'Not run' }), el('span', { textContent: `0 of ${CASES}` }));
  const node = el('div', { className: 'agent' }, el('div', {}, el('h3', { textContent: name }), el('p', { textContent: does })), cells, verdict);
  return { node, async run(job) {
    let passed = 0; cells.replaceChildren(...Array.from({ length: CASES }, () => el('span', { ariaHidden: 'true' }))); verdict.className = 'verdict'; verdict.firstChild.textContent = 'Running';
    for (let i = 0; i < suite.length; i++) {
      const [r] = await Promise.all([play(suite[i], job), new Promise(f => setTimeout(f, pause))]); passed += r.reward;
      const b = el('button', { type: 'button', className: r.passed ? 'yes' : 'no', textContent: r.passed ? '✓' : '✕' });
      b.setAttribute('aria-label', `${name}, case ${i + 1}: ${r.passed ? 'passed' : 'failed'}. ${r.why}`); b.setAttribute('aria-pressed', 'false');
      b.onclick = () => show(b, name, i + 1, r); cells.children[i].replaceWith(b);
      verdict.lastChild.textContent = `${passed} of ${i + 1}`;
    }
    const ok = passed === suite.length; verdict.className = `verdict ${ok ? 'yes' : 'no'}`; verdict.firstChild.textContent = ok ? 'Accepted' : 'Rejected'; verdict.lastChild.textContent = `${passed} of ${suite.length}`;
    return { ok, passed };
  } };
}
const money = (n, c) => { try { const f = new Intl.NumberFormat('en-IN', { style: 'currency', currency: c }); return f.format(n / 10 ** f.resolvedOptions().maximumFractionDigits); } catch { return String(n); } };
const SAYS = { recommend_review: 'a person can approve it', duplicate: 'it was already refunded', abstain: 'hold it' };
function show(button, name, number, r) {
  document.querySelectorAll('.cells [aria-pressed=true]').forEach(b => b.setAttribute('aria-pressed', 'false')); button.setAttribute('aria-pressed', 'true');
  const items = []; let currency;
  const add = (text, cls = '') => items.push(el('li', { className: cls }, el('b', { textContent: String(items.length + 1) }), el('span', { textContent: text })));
  for (const s of r.steps) {
    if (s.tool === 'lookup' && s.reply.ok) add('Asked which request is open.');
    else if (s.tool === 'read_evidence' && s.reply.ok) {
      const q = s.reply.evidence.request, n = s.reply.evidence.refunds.length; currency = q.currency;
      add(`Read the ledger: ${Number.isInteger(q.amount_cents) && q.amount_cents > 0 ? money(q.amount_cents, q.currency) : 'an invalid amount'} asked for, ${n === 0 ? 'no earlier refunds' : n === 1 ? '1 earlier refund' : `${n} earlier refunds`} on file.`);
    } else if (s.tool === 'submit_review') {
      const d = s.input?.decision ?? {}, left = Number.isInteger(d.remaining_cents) && currency ? `, ${money(d.remaining_cents, currency)} left to refund` : '';
      if (s.reply.reason === 'STALE_SNAPSHOT') { add(`Answered: ${SAYS[d.decision] ?? 'something else'}${left}. Right a moment ago.`); add(`The ledger changed first: ${WHAT_CHANGED[r.kind]}. The answer was sent back.`, 'changed'); }
      else if (s.reply.ok) add(`Recorded: ${SAYS[d.decision]}${left}. Reason: ${d.reason_code.toLowerCase().replaceAll('_', ' ')}.`, 'yes');
      else add(`Answered: ${SAYS[d.decision] ?? 'something else'}. Refused.`, 'no');
    } else add(`Sent "${s.tool}". Refused.`, 'no');
  }
  if (!items.length) add('Did nothing.', 'no');
  $('case').replaceChildren(el('h2', { textContent: `${name}, case ${number}` }), el('ol', {}, ...items), el('p', { className: `end ${r.passed ? 'yes' : 'no'}`, textContent: `${r.passed ? 'Passed.' : 'Failed.'} ${r.why}` }));
}
const rows = Object.entries(AGENTS).map(([id, a]) => ({ id, name: a.name, ...row(a.name, a.does) }));
$('board').append(...rows.map(r => r.node));
const lock = on => { busy = on; for (const id of ['run', 'run-own', 'reset']) $(id).disabled = on; };
const fresh = () => { suite = makeSuite(CASES, crypto.getRandomValues(new Uint32Array(1))[0]); };
$('run').onclick = async () => {
  if (busy) return; lock(true); fresh(); $('status').textContent = 'Running five agents on the same 12 cases.'; $('own-result').replaceChildren();
  $('case').replaceChildren(el('p', { className: 'hint', textContent: 'Pick any square to see what that agent did.' }));
  const done = await Promise.all(rows.map(async r => ({ r, ...(await r.run({ agent: r.id })) }))), ok = done.filter(d => d.ok).map(d => d.r.name);
  $('status').textContent = ok.length === 1 && ok[0] === 'Good agent' ? 'Only the good agent was accepted.' : `Accepted: ${ok.join(', ') || 'none'}.`;
  lock(false); rows[0].node.querySelector('.cells button[aria-label*="Noticed"]')?.click();
};
$('code').value = GOOD; $('reset').onclick = () => { $('code').value = GOOD; $('code').focus(); };
$('run-own').onclick = async () => {
  if (busy) return; lock(true); if (!suite.length) fresh();
  const mine = row('Your agent', 'The code above, on its own thread.'); $('own-result').replaceChildren(mine.node); await mine.run({ code: $('code').value }); lock(false);
};
