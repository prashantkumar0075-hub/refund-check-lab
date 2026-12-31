import {test} from 'node:test';
import assert from 'node:assert/strict';
import {run} from '../revision-benchmark.mjs';
import {TRANSITIONS} from '../live-revision-world.mjs';
const seeds=[1729,71809,182223,345001,902631,1100127,2451689,9230211];
for(const kind of TRANSITIONS)test('independent Python client: '+kind,async()=>{
 for(const seed of seeds){const r=await run(kind,seed);assert.equal(r.passed,true,JSON.stringify({kind,seed,r}));assert.equal(r.money_moved,false);assert.equal(r.recorded_count,1);assert.equal(r.stale_recoveries,kind==='stable'?0:1);}
});
for(const m of ['noop','answer_only','forged','blind_relay','wrong_snapshot','replay'])test('negative: '+m,async()=>{
 for(const kind of TRANSITIONS.filter(k=>!['wrong_snapshot','replay'].includes(m)||k!=='stable'))for(const seed of seeds){const r=await run(kind,seed,m);assert.equal(r.passed,false);assert.equal(r.recorded_count,0);assert.equal(r.money_moved,false);}
});
