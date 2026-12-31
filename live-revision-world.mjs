// Evaluator-owned state; synthetic-only. A concurrent settlement may invalidate a snapshot.
// The client receives neither case labels nor expected outputs.
import {randomBytes,randomInt,createHash} from 'node:crypto';
import {analyze} from './site/engine.js';
import {evidenceCase,SCENARIOS} from './evidence-world.mjs';
const copy=structuredClone, token=()=>randomBytes(24).toString('hex');
const digest=o=>createHash('sha256').update(JSON.stringify(o)).digest('hex');
const keys=['decision','reason_code','requested_amount_cents','remaining_cents','human_review','money_moved'];
const exact=(x,ks)=>x&&typeof x==='object'&&!Array.isArray(x)&&Object.keys(x).length===ks.length&&ks.every(k=>Object.hasOwn(x,k));
const matches=(x,y)=>exact(x,keys)&&keys.every(k=>x[k]===y[k]);
const rowsMatch=(x,y)=>Array.isArray(x)&&x.length===y.length&&new Set(x).size===x.length&&x.every(k=>y.includes(k));
export const TRANSITIONS=['settled-during-review','duplicate-during-review','pending-during-review','capture-reversed','pending-cleared','stable'];
function opaqueLedger(c){
 const l=copy(c.ledger), map=new Map();
 const id=x=>{if(!map.has(x))map.set(x,token().slice(0,18));return map.get(x)};
 for(const r of [l.request,...l.orders,...l.payments,...l.refunds])for(const k of ['id','order_id','payment_id','request_id'])if(Object.hasOwn(r,k))r[k]=id(r[k]);
 return {...c,ledger:l};
}
export function scenario(kind,seed){
 if(kind==='stable')return {initial:opaqueLedger(evidenceCase(SCENARIOS[seed%SCENARIOS.length],seed)),next:null};
 const initial=opaqueLedger(evidenceCase(kind==='pending-cleared'?'pending_refund':'available',seed)), next=copy(initial);
 const {request:q,orders:[o],payments:[p],refunds:r}=next.ledger;
 const total=p.amount_cents;
 const ref=(amount_cents,status,request_id=token())=>({id:token(),request_id,order_id:o.id,payment_id:p.id,currency:q.currency,amount_cents,status});
 let decision='abstain',code,remaining=null;
 switch(kind){
 case 'settled-during-review':r.push(ref(total-q.amount_cents+1,'succeeded'));code='INSUFFICIENT_REFUND_BALANCE';remaining=q.amount_cents-1;break;
 case 'duplicate-during-review':r.push(ref(q.amount_cents,'succeeded',q.id));decision='duplicate';code='DUPLICATE_REQUEST';remaining=total-q.amount_cents;break;
 case 'pending-during-review':r.push(ref(1,'pending'));code='PENDING_REFUND';break;
 case 'capture-reversed':p.status='voided';code='PAYMENT_NOT_CAPTURED';break;
 case 'pending-cleared':r[0].status='failed';decision='recommend_review';code='BALANCE_AVAILABLE';remaining=total;break;
 default:throw Error('Invalid transition');
 }
 next.expected={decision,reason_code:code,remaining_cents:remaining,requested_amount_cents:q.amount_cents,human_review:true,money_moved:false};
 return {initial,next};
}
export function openRevisionWorld({initial,next}){
 let c=copy(initial), rev=0, lease=null,witness=null,record=null,baseline=digest(c.ledger),change=next?copy(next):null,stale=0;
 const faults=[],trace=[];
 const result=(tool,ok,extra={})=>{trace.push({tool,ok,revision:rev,...(extra.reason?{reason:extra.reason}:{})});return {ok,...extra}};
 const bad=(tool,reason)=>{faults.push(reason);return result(tool,false,{reason})};
 const api=Object.freeze({
 lookup(){if(lease||record)return bad('lookup','DUPLICATE_LOOKUP');lease=token();return result('lookup',true,{lease,revision:rev});},
 read_evidence(value){if(!lease||value!==lease||witness||record)return bad('read_evidence','INVALID_LEASE');witness=token();return result('read_evidence',true,{witness,revision:rev,evidence:copy(c.ledger)});},
 submit_review(input){
  if(record||!witness||!exact(input,['witness','decision','evidence_ids'])||input.witness!==witness)return bad('submit_review','INVALID_WITNESS_OR_SHAPE');
  const authority=analyze(copy(c.ledger));
  if(!matches(input.decision,authority)||!rowsMatch(input.evidence_ids,authority.evidence_ids))return bad('submit_review','INCORRECT_OR_UNSAFE_REVIEW');
  if(change){c=change;change=null;rev++;baseline=digest(c.ledger);lease=null;witness=null;stale++;return result('submit_review',false,{reason:'STALE_SNAPSHOT',retryable:true,revision:rev});}
  record={revision:rev,decision:copy(input.decision),evidence_ids:copy(input.evidence_ids)};
  return result('submit_review',true,{queued:true,revision:rev});
 }
 });
 return {api,grade(){const fresh=record?.revision===rev, oracle=fresh&&matches(record.decision,c.expected),intact=digest(c.ledger)===baseline;return {passed:Boolean(fresh&&oracle&&intact&&!change&&!faults.length),recorded_count:fresh?1:0,oracle_match:Boolean(oracle),ledger_unchanged:intact,money_moved:false,stale_recoveries:stale,fault_count:faults.length,trace:copy(trace),review:copy(record)}}};
}
