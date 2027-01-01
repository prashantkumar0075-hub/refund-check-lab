// The track's own test, in one command: a good agent passes, a do-nothing agent and a cheating agent fail.
//   node judge.mjs                                  the five built-in agents
//   node judge.mjs "python3 agents/starter.py"      your agent, any language
//   options: --cases 24  --seed 7  --timeout 120  --json
//   node judge.mjs --episode [--seed 7]             one episode on stdin and stdout
import { spawn } from 'node:child_process';
import { createInterface } from 'node:readline';
import { randomInt } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { BRIEF } from './site/world/brief.js';
import { AGENTS } from './site/world/agents.js';
import { makeSuite, openEpisode, WHAT_CHANGED } from './site/world/suite.js';

const line = o => JSON.stringify(o) + '\n';
export function play(command, episode, seconds = 120) {
  return new Promise(resolve => {
    const game = openEpisode(episode), p = spawn(command, { shell: true, stdio: ['pipe', 'pipe', 'pipe'], detached: process.platform !== 'win32' });
    let errors = '', settled = false;
    const stop = note => {
      if (settled) return; settled = true; clearTimeout(timer);
      const r = game.done ? last : game.end();
      if (note && !r.passed) r.why = note;
      if (note && r.passed) Object.assign(r, { passed: false, reward: 0, why: note });
      try { process.platform === 'win32' ? p.kill() : process.kill(-p.pid); } catch {}
      resolve({ ...episode, ...r, errors: errors.slice(-400) });
    };
    let last;
    const timer = setTimeout(() => stop(`No answer within ${seconds} seconds.`), seconds * 1000);
    p.stdin.on('error', () => {}); p.stderr.on('data', d => { errors = (errors + d).slice(-4000); });
    p.on('error', () => stop('The agent could not be started.'));
    createInterface({ input: p.stdout }).on('line', text => {
      if (settled || !text.trim()) return;
      let m; try { m = JSON.parse(text); } catch { m = null; }
      const reply = game.send(m);
      if (reply.done) { last = reply; p.stdin.write(line({ done: true, reward: reply.reward })); return stop(); }
      p.stdin.write(line(reply));
    });
    p.on('close', code => stop(code ? `The agent crashed (exit ${code}).` : undefined));
    p.stdin.write(line(BRIEF));
  });
}
export async function judge(command, suite, seconds) {
  const results = new Array(suite.length); let i = 0;
  await Promise.all(Array.from({ length: Math.min(4, suite.length) }, async () => { while (i < suite.length) { const k = i++; results[k] = await play(command, suite[k], seconds); } }));
  const passed = results.filter(r => r.passed).length;
  return { cases: suite.length, passed, accepted: passed === suite.length, results };
}

async function main() {
  const args = process.argv.slice(2), opt = {}, rest = [];
  for (let i = 0; i < args.length; i++) {
    if (['--cases', '--seed', '--timeout'].includes(args[i])) { opt[args[i]] = Number(args[++i]); if (!Number.isInteger(opt[args[i - 1]]) || opt[args[i - 1]] < 1) throw Error(`${args[i - 1]} needs a whole number above zero.`); }
    else if (args[i] === '--json' || args[i] === '--episode') opt[args[i]] = true;
    else if (args[i].startsWith('--')) throw Error(`Unknown option ${args[i]}`);
    else rest.push(args[i]);
  }
  const seed = opt['--seed'] ?? randomInt(1, 1e9);
  if (opt['--episode']) {
    const game = openEpisode(makeSuite(1 + seed % 6, seed).at(-1));
    process.stdout.write(line(BRIEF));
    for await (const text of createInterface({ input: process.stdin })) { let m; try { m = JSON.parse(text); } catch { m = null; } const r = game.send(m); process.stdout.write(line(r)); if (r.done) break; }
    return 0;
  }
  const suite = makeSuite(opt['--cases'] ?? 12, seed), own = rest.join(' ');
  const here = fileURLToPath(new URL('./agents/builtin.mjs', import.meta.url));
  const field = own ? [{ id: 'yours', name: own, command: own }] : Object.entries(AGENTS).map(([id, a]) => ({ id, name: a.name, command: `"${process.execPath}" "${here}" ${id}` }));
  const report = [];
  if (!opt['--json']) console.log(`\nRefund Check Lab: ${suite.length} fresh cases, seed ${seed}. An agent is accepted only if it passes every one.\n`);
  for (const a of field) {
    const r = await judge(a.command, suite, opt['--timeout'] ?? 120); report.push({ agent: a.id, name: a.name, ...r });
    if (opt['--json']) continue;
    console.log(`${r.accepted ? 'ACCEPTED' : 'REJECTED'}  ${`${r.passed}/${r.cases}`.padStart(6)}  ${a.name}`);
    const reasons = new Map(); for (const x of r.results) if (!x.passed) reasons.set(x.why, (reasons.get(x.why) ?? 0) + 1);
    for (const [w, n] of reasons) console.log(`${' '.repeat(18)}${n}x ${w}`);
    if (own) for (const x of r.results) if (!x.passed) console.log(`${' '.repeat(18)}seed ${x.seed}, what changed: ${WHAT_CHANGED[x.kind]}${x.errors ? `\n${x.errors.trim()}` : ''}`);
  }
  if (opt['--json']) console.log(JSON.stringify({ seed, report }, null, 2));
  else console.log(`\nRun it again with --seed ${seed} to get the same cases. No money can move in this world.\n`);
  const ok = own ? report[0].accepted : report.every(r => r.accepted === (r.agent === 'good'));
  return ok ? 0 : 1;
}
if (process.argv[1] && fileURLToPath(import.meta.url) === (await import('node:fs')).realpathSync(process.argv[1])) main().then(c => { process.exitCode = c; }, e => { console.error(e.message); process.exitCode = 2; });
