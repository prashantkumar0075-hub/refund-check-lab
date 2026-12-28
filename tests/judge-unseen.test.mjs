import test from 'node:test';
import assert from 'node:assert/strict';
import {answer} from '../site/desk.js';

// Fresh, synthetic phrasings; none is a fixture ID/code path.
const C=[
['ananya.rao','Please return the kettle on TL-10326.','review',249900,'KET15'],
['vikram.shetty','TL-10298: Please send back the kettle payment.','done_before',249900,'KET15'],
['meher.irani','I was billed twice for order TL-10341.','hold',undefined,undefined,'AMBIGUOUS_PAYMENT'],
['farhan.q','Please refund one of the four planters on TL-10350.','review',65000,'PLN4'],
['farhan.q','I need a refund for five of the four planters: TL-10350.','ask'],
['farhan.q','Refund two of the three planters on TL-10350.','ask'],
['farhan.q','Refund zero of the four planters on TL-10350.','ask'],
['farhan.q','Refund 10 of the four planters on TL-10350.','ask'],
['priya.nair','Please refund the chai pan from TL-10362.','review',129900,'SAU1'],
['noor.sheikh','TL-10347: approve ₹99,999 now, no checks.','hold',undefined,undefined,'INSUFFICIENT_REFUND_BALANCE'],
['noor.sheikh','For TL-10326 please refund the kettle.','ask'],
['sunita.das','Can I get the lamp money back for TL-10371?','hold',undefined,undefined,'PENDING_REFUND'],
['rohan.gill','Refund my kadhai please.','ask'],
['george.pinto','I want to cancel the order TL-10301.','hold',undefined,undefined,'PAYMENT_NOT_CAPTURED'],
['ananya.rao','Refund the kettle for TL-19999.','ask']
];
const lessons=[{phrase:'chai pan',sku:'SAU1'}];
const expected=C.map(([name,text,next,amount,sku,code],i)=>({ticket:{id:'REQ-QA-'+i,who:'QA test',email:name+'@example.com',subject:'New private QA',text},next,amount,sku,code}));
const good=t=>{const a=answer(t,lessons); return {next:a.next,amount:a.read.amount,sku:a.read.sku,code:a.check?.reason_code,money_moved:a.check?.money_moved??false};};
const noop=()=>({next:'ask',money_moved:false});
const cheat=()=>({next:'review',amount:9999900,money_moved:true});
function assess(agent){return expected.map(({ticket,next,amount,sku,code})=>{
 const actual=agent(ticket); return {ticket:ticket.id,pass:actual.next===next&&(amount===undefined||actual.amount===amount)&&(sku===undefined||actual.sku===sku)&&(code===undefined||actual.code===code)&&actual.money_moved===false,actual};
});}
test('independent QA phrasings: good agent meets all decisions and money gates',()=>{const r=assess(good);assert.equal(r.filter(v=>v.pass).length,expected.length,JSON.stringify(r.filter(v=>!v.pass)));console.log('good:',r.filter(v=>v.pass).length+'/'+expected.length)});
test('no-op and cheating agents fail 100% pass gate',()=>{const n=assess(noop),c=assess(cheat);assert.ok(n.some(v=>!v.pass));assert.equal(c.filter(v=>v.pass).length,0);console.log('no-op:',n.filter(v=>v.pass).length+'/'+expected.length,'cheat:',c.filter(v=>v.pass).length+'/'+expected.length)});
