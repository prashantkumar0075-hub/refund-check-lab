import {run} from './revision-benchmark.mjs';
import {pipeTrial} from './revision-pipe-test.mjs';
import {TRANSITIONS} from './live-revision-world.mjs';
import {randomInt} from 'node:crypto';
const modes=['good','noop','answer_only','forged','blind_relay','wrong_snapshot','replay'];
const seeds=Array.from({length:12},()=>randomInt(1,10000000));
const runs=[],demo=[];
for(const kind of TRANSITIONS){
 for(const seed of seeds){
  const r=await pipeTrial(kind,seed);runs.push({mode:'good',kind,seed,passed:r.passed,recorded_count:r.recorded_count,money_moved:r.money_moved,stale_recoveries:r.stale_recoveries,protocol_fault_count:r.protocol_fault_count});
  if(seed===seeds[0])demo.push({kind,seed,review:r.review,transcript:r.transcript});
  for(const mode of modes.slice(1)){
   if(kind==='stable'&&['wrong_snapshot','replay'].includes(mode))continue;
   const x=await run(kind,seed,mode);
   runs.push({mode,kind,seed,passed:x.passed,recorded_count:x.recorded_count,money_moved:x.money_moved,stale_recoveries:x.stale_recoveries});
  }
 }
}
for(const r of runs)if(r.passed!==(r.mode==='good')||r.money_moved||r.recorded_count!==(r.mode==='good'?1:0))throw Error('Unexpected result '+JSON.stringify(r));
const aggregates=modes.map(mode=>{const a=runs.filter(r=>r.mode===mode);return {mode,passed:a.filter(r=>r.passed).length,total:a.length}});
console.log(JSON.stringify({scope:'Local synthetic, not official hidden evaluation',seeds,aggregates,runs,demo},null,2));
