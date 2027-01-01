// The agent runs here, on its own thread. It can only send messages; the world and the scoring stay on the page.
import { AGENTS, decide } from './agents.js';
const waiting = new Map(); let n = 0;
const ask = (tool, input) => new Promise(r => { waiting.set(++n, r); postMessage({ id: n, tool, input }); });
const tools = { lookup: () => ask('lookup'), read_evidence: x => ask('read_evidence', x), submit_review: x => ask('submit_review', x) };
onmessage = async ({ data }) => {
  if (data.reply) { waiting.get(data.id)?.(data.reply); return waiting.delete(data.id); }
  try {
    const run = data.code ? new Function('decide', `"use strict"; ${data.code}\nreturn agent;`)(decide) : AGENTS[data.agent].run;
    await run(tools); postMessage({ finished: true });
  } catch (e) { postMessage({ finished: true, error: String(e?.message ?? e).slice(0, 200) }); }
};
