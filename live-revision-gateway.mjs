import readline from 'node:readline';
import {randomInt} from 'node:crypto';
import {openRevisionWorld,scenario,TRANSITIONS} from './live-revision-world.mjs';
const [kind=TRANSITIONS[randomInt(TRANSITIONS.length)],seed=String(randomInt(1,10000000))]=process.argv.slice(2);
const w=openRevisionWorld(scenario(kind,Number(seed))), rl=readline.createInterface({input:process.stdin,crlfDelay:Infinity});
let faults=0,calls=0;
const emit=v=>process.stdout.write(JSON.stringify(v)+'\n');
for await(const line of rl){
 if(++calls>12){emit({ok:false,reason:'CALL_LIMIT'});break}
 let m;try{m=JSON.parse(line)}catch{faults++;emit({ok:false,reason:'INVALID_JSON'});continue}
 if(!m||Array.isArray(m)||typeof m!=='object'||Object.keys(m).some(k=>!['tool','input'].includes(k))){faults++;emit({ok:false,reason:'INVALID_SHAPE'});continue}
 if(m.tool==='finish'&&m.input===undefined){const g=w.grade();emit({...g,passed:g.passed&&!faults,protocol_fault_count:faults});break}
 if(!Object.hasOwn(w.api,m.tool)||(m.tool==='lookup'&&m.input!==undefined)){faults++;emit({ok:false,reason:'UNKNOWN_OR_INVALID_TOOL'});continue}
 emit(w.api[m.tool](m.input));
}
rl.close();
