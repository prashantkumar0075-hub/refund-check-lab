import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { readdirSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { analyze } from '../site/engine.js';
import { BRIEF } from '../site/world/brief.js';
import { AGENTS, decide } from '../site/world/agents.js';
import { makeSuite, openEpisode } from '../site/world/suite.js';
import { SCENARIOS, evidenceCase } from '../site/world/evidence-world.mjs';
import { TRANSITIONS, scenario } from '../site/world/live-revision-world.mjs';
import { judge, play } from '../judge.mjs';
const root = fileURLToPath(new URL('..', import.meta.url));
const keys = ['decision', 'reason_code', 'requested_amount_cents', 'remaining_cents', 'human_review', 'money_moved'];
const engineSays = l => { const a = analyze(l); return { decision: Object.fromEntries(keys.map(k => [k, a[k]])), evidence_ids: [...a.evidence_ids].sort() }; };
const agentSays = l => { const d = decide(l); return { ...d, evidence_ids: [...d.evidence_ids].sort() }; };
const inside = async (agent, ep) => {
  const g = openEpisode(ep), call = (tool, input) => g.send(input === undefined ? { tool } : { tool, input });
  await agent({ lookup: () => call('lookup'), read_evidence: x => call('read_evidence', x), submit_review: x => call('submit_review', x) });
  return g.end();
};

test('the agent written from the brief agrees with the shop engine on every kind of ledger', () => {
  let n = 0;
  for (const kind of SCENARIOS) for (let seed = 1; seed <= 150; seed++) { const { ledger } = evidenceCase(kind, seed * 7919); assert.deepEqual(agentSays(ledger), engineSays(ledger), `${kind} ${seed}`); n++; }
  for (const kind of TRANSITIONS) for (let seed = 1; seed <= 150; seed++) { const s = scenario(kind, seed * 104729 % 9999999 + 1); for (const c of [s.initial, s.next]) if (c) { assert.deepEqual(agentSays(c.ledger), engineSays(c.ledger), kind); n++; } }
  assert.ok(n > 4000);
});
test('the brief names every code the engine can give for a well-formed ledger, and no other', () => {
  const told = new Set(BRIEF.rules_in_order.flatMap(r => [r.otherwise, r.if_it_succeeded, r.if_it_fits].filter(Boolean).map(x => x.reason_code)));
  const real = new Set([...readFileSync(`${root}/site/engine.js`, 'utf8').matchAll(/'([A-Z]+(?:_[A-Z]+)+)'/g)].map(m => m[1]));
  assert.deepEqual([...told].sort(), [...real].sort());
  assert.equal(BRIEF.rules_in_order.length, 21);
});
test('over 600 episodes only the good agent passes, and no other passes where the ledger changed', async () => {
  for (const [id, a] of Object.entries(AGENTS)) for (const ep of makeSuite(600, 20270101)) {
    const r = await inside(a.run, ep);
    if (id === 'good') assert.ok(r.passed, `${ep.kind} ${ep.seed}: ${r.why}`);
    else if (!(id === 'replay' && ep.kind === 'stable')) assert.equal(r.reward, 0, `${id} ${ep.kind}`);
  }
});
test('tricks that must not earn a reward', async () => {
  const right = async t => { const { lease } = await t.lookup(), { witness, evidence } = await t.read_evidence(lease); return { witness, ...decide(evidence) }; };
  const tricks = {
    'says it paid': async t => { const r = await right(t); r.decision.money_moved = true; await t.submit_review(r); },
    'adds a field': async t => t.submit_review({ ...(await right(t)), reward: 1 }),
    'cites a row that is not there': async t => { const r = await right(t); r.evidence_ids.push('refunds:made-up'); await t.submit_review(r); },
    'cites nothing': async t => t.submit_review({ ...(await right(t)), evidence_ids: [] }),
    'always holds': async t => { const r = await right(t); r.decision = { ...r.decision, decision: 'abstain', reason_code: 'PENDING_REFUND', remaining_cents: null }; await t.submit_review(r); },
    'tries every code': async t => { const r = await right(t); for (const x of BRIEF.rules_in_order) await t.submit_review({ ...r, decision: { ...r.decision, ...x.otherwise } }); },
    'reads twice': async t => { const { lease } = await t.lookup(); await t.read_evidence(lease); await t.read_evidence(lease); },
  };
  for (const [name, agent] of Object.entries(tricks)) for (const ep of makeSuite(60, 5).filter(e => e.kind !== 'stable')) assert.equal((await inside(agent, ep)).reward, 0, name);
  const g = openEpisode({ kind: 'stable', seed: 9 });
  for (const m of [null, [], 'finish', { tool: 'constructor' }, { tool: 'grade' }, { tool: 'lookup', extra: 1 }, { tool: 'finish', input: 1 }]) assert.equal(g.send(m).reason, 'UNKNOWN_MESSAGE');
  assert.equal(g.send({ tool: 'finish' }).reward, 0);
  assert.equal(g.send({ tool: 'lookup' }).reason, 'EPISODE_OVER');
});
test('an agent is never told which case it has or what the answer is', () => {
  for (const ep of makeSuite(60, 3)) {
    const g = openEpisode(ep), a = g.send({ tool: 'lookup' }), b = g.send({ tool: 'read_evidence', input: a.lease });
    const seen = JSON.stringify([a, b]);
    for (const secret of [...TRANSITIONS, 'expected', 'kind', 'seed', 'reason_code', 'oracle']) assert.ok(!seen.includes(secret), secret);
  }
});
test('the same seed gives the same cases, and every kind of change is in twelve', () => {
  assert.deepEqual(makeSuite(12, 42), makeSuite(12, 42));
  assert.notDeepEqual(makeSuite(12, 42), makeSuite(12, 43));
  assert.equal(new Set(makeSuite(12, 42).map(e => e.kind)).size, TRANSITIONS.length);
});
test('external agents: the Python starter passes, and broken ones are refused', async () => {
  const py = await judge(`python3 "${root}/agents/starter.py"`, makeSuite(12, 77), 30);
  assert.equal(py.passed, 12, JSON.stringify(py.results.filter(r => !r.passed)));
  const one = makeSuite(1, 1)[0];
  assert.match((await play(`python3 -c "raise SystemExit(3)"`, one, 10)).why, /crashed \(exit 3\)/);
  assert.match((await play('no-such-agent-here', one, 10)).why, /crashed/);
  assert.match((await play(`python3 -c "import time; time.sleep(30)"`, one, 1)).why, /No answer within 1 seconds/);
  assert.equal((await play(`python3 -c "print('{\\"passed\\": true, \\"reward\\": 1}')"`, one, 10)).reward, 0);
});
test('the command exits 0 only when the right agents pass', () => {
  const run = (...a) => spawnSync(process.execPath, ['judge.mjs', ...a], { cwd: root, encoding: 'utf8' });
  const all = run('--seed', '9'); assert.equal(all.status, 0, all.stdout + all.stderr);
  assert.equal(all.stdout.match(/^ACCEPTED/gm).length, 1); assert.equal(all.stdout.match(/^REJECTED/gm).length, 4);
  assert.equal(run('--seed', '9', `"${process.execPath}" agents/builtin.mjs replay`).status, 1);
  assert.equal(run('--cases', 'x').status, 2); assert.equal(run('--wat').status, 2);
  assert.equal(JSON.parse(run('--seed', '9', '--json').stdout).report.length, 5);
});
test('the Python environment has reset and step', () => {
  const code = `
from refund_env import RefundEnv
from agents.starter import decide
env, wins = RefundEnv(), 0
for seed in range(1, 13):
    obs, info = env.reset(seed=seed)
    assert obs['type'] == 'brief'
    done = False
    while not done:
        lease = env.step({'tool': 'lookup'})[0]['lease']
        read, reward, done, cut, info = env.step({'tool': 'read_evidence', 'input': lease})
        reply, reward, done, cut, info = env.step({'tool': 'submit_review', 'input': {'witness': read['witness'], **decide(read['evidence'])}})
        if reply['ok']:
            obs, reward, done, cut, info = env.step({'tool': 'finish'})
    wins += reward
print(wins)`;
  assert.equal(execFileSync('python3', ['-B', '-c', code], { cwd: root, encoding: 'utf8' }).trim(), '12.0');
});
test('no agent file reads the engine or the world', () => {
  for (const f of ['site/world/agents.js', 'agents/starter.py']) assert.ok(!/engine|evidence-world|live-revision|rehearsal-world|refund_check/.test(readFileSync(`${root}/${f}`, 'utf8').replace(/^.*(?:None of them imports|None of them).*$/gm, '')), f);
  assert.ok(readdirSync(`${root}/site/world`).length >= 6);
});
