import {test} from 'node:test';
import assert from 'node:assert/strict';
import {pipeTrial} from '../revision-pipe-test.mjs';
import {TRANSITIONS} from '../live-revision-world.mjs';
for(const k of TRANSITIONS)test('full process gateway: '+k,async()=>{
 for(const seed of [8421,4500122,9091871]){const r=await pipeTrial(k,seed);assert.equal(r.passed,true,JSON.stringify(r));assert.equal(r.protocol_fault_count,0);assert.equal(r.transcript.at(-1).tool,'finish');assert.equal(r.stale_recoveries,k==='stable'?0:1);}
});
