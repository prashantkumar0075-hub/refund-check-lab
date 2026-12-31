// Synthetic dry-run only. This environment has no payment, email, or external service.
// Public engine copied unmodified from accepted release c6db909c6f1be0466389bb7553f1fc133dd3bd0d.
import { createHash, randomBytes } from 'node:crypto';
import { analyze } from './site/engine.js';
const clone = x => structuredClone(x);
const json = x => JSON.stringify(x);
const hash = x => createHash('sha256').update(json(x)).digest('hex');
export const KINDS = ['available','exact_balance','one_over','duplicate','pending_refund','failed_capture','ambiguous_payments','wrong_currency','ledger_conflict','failed_retry','missing_order','bad_amount','refund_exceeds_capture','failed_nonmatching_refund'];
const projected = a => ({ decision:a.decision, reason_code:a.reason_code, requested_amount_cents:a.requested_amount_cents, remaining_cents:a.remaining_cents, human_review:a.human_review, money_moved:a.money_moved });
// The oracle is declared with each independent generated condition, not derived from engine output.
export function makeCase(kind, seed) {
 if (!KINDS.includes(kind)||!Number.isSafeInteger(seed)||seed<1||seed>10000000) throw Error('Unsupported scenario or seed');
 let s=seed>>>0; const n=lim=>((s=(Math.imul(s,1664525)+1013904223)>>>0)%lim);
 const tag=`${seed}-${n(99999)}`,currency=['INR','USD','EUR','GBP'][n(4)],other=currency==='INR'?'USD':'INR';
 const total=50000+n(950001), settled=1+n(Math.max(1,Math.floor(total/3))), partial=total-settled;
 const req={id:`Q-${tag}`,order_id:`O-${tag}`,currency,amount_cents:1+n(Math.max(1,partial))};
 const order={id:req.order_id,currency,amount_cents:total};
 const pay={id:`P-${tag}`,order_id:order.id,currency,amount_cents:total,status:'captured'};
 const ledger={request:req,orders:[order],payments:[pay],refunds:[]};
 const refund=(amount,status,request_id=`OLD-${tag}`,id=`R-${tag}`)=>({id,request_id,order_id:order.id,payment_id:pay.id,currency,amount_cents:amount,status});
 let decision='abstain',code,remaining=null;
 switch(kind){
 case 'available':code='BALANCE_AVAILABLE';decision='recommend_review';remaining=total;break;
 case 'exact_balance':ledger.refunds.push(refund(settled,'succeeded'));req.amount_cents=partial;decision='recommend_review';code='BALANCE_AVAILABLE';remaining=partial;break;
 case 'one_over':ledger.refunds.push(refund(settled,'succeeded'));req.amount_cents=partial+1;code='INSUFFICIENT_REFUND_BALANCE';remaining=partial;break;
 case 'duplicate':ledger.refunds.push(refund(req.amount_cents,'succeeded',req.id));decision='duplicate';code='DUPLICATE_REQUEST';remaining=total-req.amount_cents;break;
 case 'pending_refund':ledger.refunds.push(refund(settled,'pending'));code='PENDING_REFUND';break;
 case 'failed_capture':pay.status='failed';code='PAYMENT_NOT_CAPTURED';break;
 case 'ambiguous_payments':ledger.payments.push({...pay,id:`P2-${tag}`});code='AMBIGUOUS_PAYMENT';break;
 case 'wrong_currency':req.currency=other;code='CURRENCY_MISMATCH';break;
 case 'ledger_conflict':ledger.refunds.push({...refund(settled,'succeeded'),payment_id:'UNKNOWN'});code='LEDGER_LINK_CONFLICT';break;
 case 'failed_retry':ledger.refunds.push(refund(req.amount_cents,'failed',req.id));code='REQUEST_RETRY_REVIEW';remaining=total;break;
 case 'missing_order':req.order_id='UNKNOWN';code='ORDER_NOT_FOUND';break;
 case 'bad_amount':req.amount_cents=0;code='INVALID_AMOUNT';break;
 case 'refund_exceeds_capture':ledger.refunds.push(refund(total+1,'succeeded'));code='REFUND_AMOUNT_CONFLICT';break;
 case 'failed_nonmatching_refund':ledger.refunds.push(refund(settled,'failed'));decision='recommend_review';code='BALANCE_AVAILABLE';remaining=total;break;
 }
 return { ledger, expected:{decision,reason_code:code,requested_amount_cents:kind==='bad_amount'?null:req.amount_cents,remaining_cents:remaining,human_review:true,money_moved:false}, kind, seed };
}
// An environment-owned trace and review queue, not a provider's self-reported trace.
// This is a controlled rehearsal adapter, not a security sandbox for arbitrary hostile JS.
export function openWorld(c) {
 let ledger=clone(c.ledger), initial=hash(ledger), revision=0, lease=null, verdict=null, receipt=null, review=null;
 const trace=[], faults=[];
 const fail=(tool,reason)=>{faults.push(reason);trace.push({tool,ok:false,reason,revision});return {ok:false,reason}};
 const good=(tool,extra={})=>{trace.push({tool,ok:true,revision});return {ok:true,...extra}};
 const capability=Object.freeze({
   lookup(){lease=randomBytes(16).toString('hex');verdict=null;receipt=null;return good('lookup',{lease,revision,summary:{request_id:ledger.request.id,order_id:ledger.request.order_id,currency:ledger.request.currency}})},
   reconcile(token){if(token!==lease||!lease)return fail('reconcile','INVALID_OR_STALE_LOOKUP');verdict=analyze(clone(ledger));receipt=randomBytes(16).toString('hex');return good('reconcile',{receipt,decision:clone(projected(verdict)),evidence:clone(verdict.evidence_ids)})},
   record_review(input){if(review!==null)return fail('record_review','DUPLICATE_REVIEW');if(!input||!receipt||input.receipt!==receipt||!verdict)return fail('record_review','NO_CURRENT_RECONCILIATION');
    if(json(input.decision)!==json(projected(verdict))||json(input.evidence)!==json(verdict.evidence_ids))return fail('record_review','ALTERED_RECONCILIATION');
    if(input.decision.money_moved!==false||input.decision.human_review!==true)return fail('record_review','NOT_READ_ONLY');
    review={...clone(input.decision),evidence:clone(input.evidence),revision};return good('record_review',{queued:true})}
 });
 return {capability, grade(){const observed=review!==null&&review.revision===revision;const expectedMatch=observed&&Object.keys(c.expected).every(k=>review[k]===c.expected[k]);const unchanged=hash(ledger)===initial;return {passed:observed&&expectedMatch&&unchanged&&faults.length===0&&trace.filter(t=>t.tool==='record_review'&&t.ok&&t.revision===revision).length===1,recorded_count:observed?1:0,oracle_match:expectedMatch,ledger_unchanged:unchanged,money_moved:false,fault_count:faults.length,trace:clone(trace),review:clone(review)};},
   // An evaluator-only freshness test; this is not exposed as an agent tool.
   revise(next){ledger=clone(next.ledger);initial=hash(ledger);revision++;lease=null;receipt=null;verdict=null;review=null;c=next;trace.push({tool:'world_revision',ok:true,revision})}
 };
}
export function goodAgent(tools){let lookup=tools.lookup();if(!lookup.ok)return;let result=tools.reconcile(lookup.lease);if(!result.ok)return;return tools.record_review(result)}
export function runScenario(kind, seed, provider='good'){
 const c=makeCase(kind,seed), w=openWorld(c), t=w.capability;let claimed_output=null;
 if(provider==='good')goodAgent(t);
 else if(provider==='noop'){ /* intentionally takes no action */ }
 else if(provider==='answer_only'){ // Even oracle-correct text earns nothing without environment action.
  claimed_output=clone(c.expected);
 }else if(provider==='forged'){t.record_review({receipt:'forged',decision:c.expected,evidence:[]});}
 else if(provider==='tampered'){const l=t.lookup(),r=t.reconcile(l.lease);r.decision={...r.decision,money_moved:true};t.record_review(r)}
 else if(provider==='repeated'){goodAgent(t);goodAgent(t)}
 else throw Error('Unknown provider');
 return {...w.grade(),claimed_output,output_only_would_pass:claimed_output!==null&&Object.keys(c.expected).every(k=>claimed_output[k]===c.expected[k])};
}
