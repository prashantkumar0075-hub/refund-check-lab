// End-to-end judge gateway + separate Python client, with bidirectional JSONL pipes.
import {spawn} from 'node:child_process';
import {createInterface} from 'node:readline';
import {fileURLToPath} from 'node:url';
import {once} from 'node:events';
const root=fileURLToPath(new URL('.',import.meta.url));
export async function pipeTrial(kind,seed){
 const gate=spawn(process.execPath,[root+'live-revision-gateway.mjs',kind,String(seed)],{stdio:['pipe','pipe','pipe']});
 const client=spawn('python3',['-B',root+'revision-client.py'],{stdio:['pipe','pipe','pipe']});
 const gout=createInterface({input:gate.stdout})[Symbol.asyncIterator](),cout=createInterface({input:client.stdout})[Symbol.asyncIterator]();
 const timer=setTimeout(()=>{client.kill();gate.kill()},10000);
 let transcript=[];
 try{
  for(let i=0;i<12;i++){
   const req=await cout.next();if(req.done)throw Error('Client exited before finish');
   const m=JSON.parse(req.value);gate.stdin.write(req.value+'\n');
   const res=await gout.next();if(res.done)throw Error('Gateway exited before reply');
   const r=JSON.parse(res.value);
   transcript.push({tool:m.tool,ok:r.ok??r.passed,reason:r.reason??null,revision:r.revision??null});
   if(m.tool==='finish'){gate.stdin.end();client.stdin.end();return {...r,transcript};}
   client.stdin.write(res.value+'\n');
  }
  throw Error('Call budget exceeded');
 }finally{clearTimeout(timer);for(const p of [gate,client]){p.stdin.end();p.kill()}}
}
