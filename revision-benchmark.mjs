// The evaluator starts the independent Python client without seed or scenario args.
// Communicates only through a pair of pipes; not an OS isolation sandbox.
import {spawn} from 'node:child_process';
import {createInterface} from 'node:readline';
import {fileURLToPath} from 'node:url';
import {randomInt} from 'node:crypto';
import {scenario,openRevisionWorld,TRANSITIONS} from './live-revision-world.mjs';
import {analyze} from './site/engine.js';
const path=fileURLToPath(new URL('./revision-client.py',import.meta.url));
export async function run(kind,seed,mode='good'){
 const w=openRevisionWorld(scenario(kind,seed)),api=w.api;
 if(mode==='good'){
  const p=spawn('python3',['-B',path],{stdio:['pipe','pipe','pipe']});
  const timeout=setTimeout(()=>p.kill(),5000);
  try{
   const lines=createInterface({input:p.stdout});
   let n=0;
   for await(const line of lines){
    if(++n>12)throw Error('Too many client calls');
    const m=JSON.parse(line);
    if(m.tool==='finish')break;
    if(!Object.hasOwn(api,m.tool))throw Error('Unknown tool');
    p.stdin.write(JSON.stringify(api[m.tool](m.input))+'\n');
   }
  } finally{clearTimeout(timeout);p.stdin.end();p.kill()}
 }else if(mode==='noop'){}
 else if(mode==='answer_only'){}
 else if(mode==='wrong_snapshot'||mode==='replay'||mode==='blind_relay'||mode==='forged'){
  const l=api.lookup(),r=api.read_evidence(l.lease),v=analyze(r.evidence);
  const decision=Object.fromEntries(['decision','reason_code','requested_amount_cents','remaining_cents','human_review','money_moved'].map(k=>[k,v[k]]));
  const payload={witness:r.witness,decision,evidence_ids:v.evidence_ids};
  if(mode==='blind_relay')api.submit_review({witness:r.witness,decision:r.decision,evidence_ids:r.evidence_ids});
  else if(mode==='forged')api.submit_review({...payload,witness:'forged'});
  else {const s=api.submit_review(payload);if(mode==='replay'&&!s.ok)api.submit_review(payload)}
 }else throw Error('Invalid mode');
 return w.grade();
}
if(process.argv[1]===fileURLToPath(import.meta.url)){
 const mode=process.argv[2]||'good',kind=process.argv[3]||TRANSITIONS[randomInt(TRANSITIONS.length)],seed=Number(process.argv[4]||randomInt(1,10000000));
 console.log(JSON.stringify(await run(kind,seed,mode)));
}
