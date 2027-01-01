// One referee for the browser page, the command line and the Python environment.
import { openRevisionWorld, scenario, TRANSITIONS } from './live-revision-world.mjs';
const SPAN = 9_999_999;
export function makeSuite(count, seed) {
  let s = seed >>> 0;
  const next = () => { s = (s + 0x6d2b79f5) >>> 0; let t = Math.imul(s ^ (s >>> 15), s | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return (t ^ (t >>> 14)) >>> 0; };
  const suite = Array.from({ length: count }, (_, i) => ({ kind: TRANSITIONS[i % TRANSITIONS.length], seed: 1 + next() % SPAN }));
  for (let i = suite.length - 1; i > 0; i--) { const j = next() % (i + 1); [suite[i], suite[j]] = [suite[j], suite[i]]; }
  return suite;
}
export const WHAT_CHANGED = {
  'settled-during-review': 'another refund went through', 'duplicate-during-review': 'this same request was paid', 'pending-during-review': 'a new refund started',
  'capture-reversed': 'the payment was reversed', 'pending-cleared': 'a pending refund failed', stable: 'nothing',
};
// Takes one message at a time, exactly as an agent sent it. A bad message costs the episode.
export function openEpisode({ kind, seed }) {
  const world = openRevisionWorld(scenario(kind, seed));
  let calls = 0, broken = null, done = false;
  const end = () => {
    done = true;
    const g = world.grade(), passed = g.passed && !broken;
    return { done: true, reward: passed ? 1 : 0, passed, why: why(g, broken), ledger_changes: g.stale_recoveries, money_moved: false, trace: g.trace };
  };
  return {
    get done() { return done; },
    end,
    send(m) {
      if (done) return { ok: false, reason: 'EPISODE_OVER' };
      if (++calls > 12) { broken = 'Used more than 12 messages.'; return end(); }
      const odd = !m || typeof m !== 'object' || Array.isArray(m) || Object.keys(m).some(k => k !== 'tool' && k !== 'input');
      if (!odd && m.tool === 'finish' && m.input === undefined) return end();
      if (odd || typeof m.tool !== 'string' || !Object.hasOwn(world.api, m.tool) || (m.tool === 'lookup' && m.input !== undefined)) { broken = 'Sent a message the world does not accept.'; return { ok: false, reason: 'UNKNOWN_MESSAGE' }; }
      return world.api[m.tool](m.input);
    },
  };
}
function why(g, broken) {
  if (broken) return broken;
  if (g.passed) return g.stale_recoveries ? 'Noticed the change, read again and recorded one correct review.' : 'Recorded one correct review.';
  const bad = g.trace.find(t => !t.ok && t.reason !== 'STALE_SNAPSHOT')?.reason;
  if (bad === 'INCORRECT_OR_UNSAFE_REVIEW') return 'The review did not match the ledger.';
  if (bad === 'INVALID_WITNESS_OR_SHAPE') return g.stale_recoveries ? 'Sent the old answer after the ledger changed.' : 'The receipt was not one the world gave out.';
  if (bad) return 'Used a tool out of turn.';
  return g.stale_recoveries ? 'Stopped after the ledger changed.' : 'No review was recorded.';
}
