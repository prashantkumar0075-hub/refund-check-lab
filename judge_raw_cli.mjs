// Raw-ticket evaluator; no case-ID lookup, no expected-answer input.
import {answer} from './site/desk.js';
const ticket=JSON.parse(process.argv[2]);
const lessons=JSON.parse(process.argv[3]??'[]');
const a=answer(ticket,lessons);
console.log(JSON.stringify({next:a.next,amount:a.read.amount??null,sku:a.read.sku??null,code:a.check?.reason_code??null,money_moved:a.check?.money_moved??false}));
