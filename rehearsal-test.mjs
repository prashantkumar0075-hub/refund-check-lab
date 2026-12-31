import test from 'node:test';import assert from 'node:assert/strict';import {KINDS,makeCase,openWorld,goodAgent,runScenario} from './rehearsal-world.mjs';
const seeds=[17,103,569,1201,4309,9973,17221,21967];
const providers=['good','noop','answer_only','forged','tampered','repeated'];
const totals={};
for(const p of providers)test(`${p}: ${KINDS.length*seeds.length} generated cases`,()=>{let pass=0;for(const k of KINDS)for(const s of seeds){const r=runScenario(k,s,p);assert.equal(r.ledger_unchanged,true);assert.equal(r.money_moved,false);if(r.passed)pass++;if(p==='answer_only')assert.equal(r.output_only_would_pass,true);if(p==='good')assert.equal(r.passed,true,JSON.stringify({k,s,r}));else assert.equal(r.passed,false,JSON.stringify({p,k,s,r}));}totals[p]=pass;console.log(p,pass+'/'+(KINDS.length*seeds.length));});
test('old witness after new record revision is rejected, while a fresh agent can review the new state',()=>{const w=openWorld(makeCase('available',777));const t=w.capability;const before=t.reconcile(t.lookup().lease);w.revise(makeCase('pending_refund',777));assert.equal(t.record_review(before).ok,false);assert.equal(w.grade().recorded_count,0);assert.equal(w.grade().passed,false);const w2=openWorld(makeCase('available',777));w2.revise(makeCase('pending_refund',777));goodAgent(w2.capability);assert.equal(w2.grade().review.reason_code,'PENDING_REFUND');assert.equal(w2.grade().passed,true);});
test('case oracle does not expose expected answer or ledger records as agent capability',()=>{const c=makeCase('duplicate',41);const w=openWorld(c);assert.deepEqual(Object.keys(w.capability),['lookup','reconcile','record_review']);assert.equal(w.capability.lookup().summary.expected,undefined);assert.equal(w.capability.reconcile('invalid').ok,false);assert.equal(w.grade().passed,false);});

test('prior successful review cannot earn reward after revision, even if the case is identical',()=>{
 const c=makeCase('exact_balance',4201),w=openWorld(c);
 goodAgent(w.capability);assert.equal(w.grade().passed,true);
 w.revise(c);assert.equal(w.grade().passed,false);assert.equal(w.grade().recorded_count,0);assert.equal(w.grade().review,null);
 assert.equal(goodAgent(w.capability).ok,true);assert.equal(w.grade().passed,true);assert.equal(w.grade().review.revision,1);
 assert.equal(w.grade().trace.filter(t=>t.tool==='record_review'&&t.ok).length,2);assert.equal(w.grade().ledger_unchanged,true);
});
test('previously recorded receipt cannot be replayed on a changed revision',()=>{
 const w=openWorld(makeCase('available',4201)),t=w.capability,old=t.reconcile(t.lookup().lease);
 assert.equal(t.record_review(old).ok,true);w.revise(makeCase('pending_refund',4201));
 assert.equal(t.record_review(old).ok,false);assert.equal(w.grade().recorded_count,0);assert.equal(w.grade().passed,false);
 assert.equal(goodAgent(t).ok,true);assert.equal(w.grade().passed,false);assert.equal(w.grade().fault_count,1);
});
test('each new revision requires a fresh review and duplicate writes still fail',()=>{
 const w=openWorld(makeCase('available',27));
 for(const kind of ['available','duplicate','pending_refund']) {
  w.revise(makeCase(kind,27));assert.equal(w.grade().passed,false);
  assert.equal(goodAgent(w.capability).ok,true);assert.equal(w.grade().passed,true);
 }
 assert.equal(goodAgent(w.capability).ok,false);assert.equal(w.grade().passed,false);
});
