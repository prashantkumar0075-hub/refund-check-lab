// Runs one of the five built-in agents as its own process: node agents/builtin.mjs good
import { createInterface } from 'node:readline';
import { AGENTS } from '../site/world/agents.js';
const lines = createInterface({ input: process.stdin })[Symbol.asyncIterator]();
await lines.next(); // the brief
const send = (tool, input) => process.stdout.write(JSON.stringify(input === undefined ? { tool } : { tool, input }) + '\n');
const call = async (tool, input) => { send(tool, input); return JSON.parse((await lines.next()).value); };
await AGENTS[process.argv[2] ?? 'good'].run({ lookup: () => call('lookup'), read_evidence: x => call('read_evidence', x), submit_review: x => call('submit_review', x) });
send('finish');
process.stdin.destroy();
