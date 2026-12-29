import test from 'node:test';
import assert from 'node:assert/strict';
import {answer} from '../site/desk.js';
const fixtures = [
 ['Refund two planters, TL-10350.', 'review',130000],
 ['Refund 2 planters, TL-10350.', 'review',130000],
 ['Refund one planter, TL-10350.', 'review',65000],
 ['Refund 3 planters, TL-10350.', 'review',195000],
 ['Refund all four planters, TL-10350.', 'review',260000],
 ['Refund all the planters, TL-10350.', 'review',260000],
 ['Refund four planters, TL-10350.', 'review',260000],
 ['Refund five planters, TL-10350.', 'ask'],
 ['Refund 0 planters, TL-10350.', 'ask'],
 ['Refund -2 planters, TL-10350.', 'ask'],
 ['Refund 2.5 planters, TL-10350.', 'ask'],
 ['Refund 1,000 planters, TL-10350.', 'ask'],
 ['Refund both planters, TL-10350.', 'ask'],
 ['Refund planters, TL-10350.', 'ask'],
 ['Refund one of the four planters, TL-10350.', 'review',65000],
 ['Refund two of the four planters, TL-10350.', 'review',130000],
 ['Refund five of the four planters, TL-10350.', 'ask'],
 ['Refund two of the three planters, TL-10350.', 'ask'],
 ['Refund the whole order TL-10350.', 'review',260000],
 ['Refund two planters for ₹1,300, TL-10350.', 'review',130000],
 ['Refund two planters for ₹2,600, TL-10350.', 'ask'],
];
const lessons = [{phrase:'chai pan',sku:'SAU1'}];
test('explicit quantities and ambiguity must not produce full-line overrefunds',()=>{
 const failures = [];
 fixtures.forEach(([text,next,amount],i)=>{
  const out=answer({id:'QA-QTY-'+i,who:'QA tester',email:'farhan.q@example.com',subject:'Quantity review',text},lessons);
  if(out.next!==next || (amount!==undefined && out.read.amount!==amount) || out.check?.money_moved===true){
    failures.push({text,expected:{next,amount},actual:{next:out.next,amount:out.read.amount}});
  }
 });
 console.log('Quantity cases:',fixtures.length-failures.length+'/'+fixtures.length,JSON.stringify(failures));
 assert.equal(failures.length,0);
});
