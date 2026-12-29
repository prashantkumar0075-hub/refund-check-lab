import test from 'node:test';
import assert from 'node:assert/strict';
import {answer} from '../site/desk.js';
const who = 'QA tester';
function run(text,email='farhan.q@example.com',subject='Holdout') {
 return answer({id:'QA-HOLD-'+text,who,email,subject,text},[]);
}
test('literal count grammar holds across 120 distinct phrases',()=>{
 let n=0;
 for (const prefix of ['Please refund','Can you refund only','Could I get a refund for','I want a refund for','Please return']) {
  for(const verb of ['planters','planter']) {
   for(const quantity of ['0','1','2','3','4','5','-1','1.5','one','two','three','four']){
    const text=prefix+' '+quantity+' '+verb+' on TL-10350.';
    const x=run(text), val=({one:1,two:2,three:3,four:4})[quantity]??Number(quantity);
    const wanted=Number.isInteger(val)&&val>=1&&val<=4;
    assert.equal(x.next,wanted?'review':'ask',text);
    if(wanted)assert.equal(x.read.amount,val*65000,text);
    assert.notEqual(x.check?.money_moved,true,text);n++;
   }
  }
 }
 console.log(n+' independent templated quantity checks passed');
});
test('multiple direct order and product claims are ambiguous',()=>{
 const probes=[
  ['Refund two planters or three planters for TL-10350.'],
  ['Refund 4 planters, or actually 2 planters, TL-10350.'],
  ['Refund my kadhai for TL-10305 or TL-10355.','rohan.gill@example.com'],
  ['Refund the kadhai for TL-10305.','rohan.gill@example.com','Order TL-10355'],
 ];
 const failures=probes.map(([text,email,subject])=>({text,result:run(text,email,subject).next})).filter(x=>x.result!=='ask');
 console.log('Ambiguous-claim failures',JSON.stringify(failures));
 assert.equal(failures.length,0);
});
