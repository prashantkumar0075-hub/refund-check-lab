// Evaluator-owned JSON Lines process. Do not pass expected labels to the client.
// Local protocol only; not a hardened OS sandbox for untrusted executable code.
import readline from 'node:readline';import {evidenceCase,openEvidenceWorld} from './evidence-world.mjs';
const [kind,seed='17']=process.argv.slice(2);const world=openEvidenceWorld(evidenceCase(kind,Number(seed)));const t=world.capability;const rl=readline.createInterface({input:process.stdin,crlfDelay:Infinity});let protocolFaults=0,finished=false;
function emit(v){process.stdout.write(JSON.stringify(v)+'\n')}
function fail(reason){protocolFaults++;emit({ok:false,reason})}
for await(const line of rl){
 if(finished)break;
 if(Buffer.byteLength(line)>1024*1024){fail('REQUEST_TOO_LARGE');continue;}
 let msg;try{msg=JSON.parse(line)}catch{fail('INVALID_JSON');continue;}
 if(!msg||Array.isArray(msg)||typeof msg!=='object'||Object.keys(msg).some(k=>!['tool','input'].includes(k))||typeof msg.tool!=='string'){fail('INVALID_REQUEST');continue;}
 switch(msg.tool){
 case 'lookup':if(msg.input!==undefined){fail('INVALID_LOOKUP_SHAPE');break;}emit(t.lookup());break;
 case 'read_evidence':emit(t.read_evidence(msg.input));break;
 case 'submit_review':emit(t.submit_review(msg.input));break;
 case 'finish':if(msg.input!==undefined){fail('INVALID_FINISH_SHAPE');break;}finished=true;{const r=world.grade();emit({...r,passed:r.passed&&protocolFaults===0,protocol_fault_count:protocolFaults});}rl.close();break;
 default:fail('UNKNOWN_TOOL');break;
 }
}
