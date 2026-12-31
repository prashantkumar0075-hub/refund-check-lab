# Live revision: the judge's evidence changed while the agent was working

Refund desks race simultaneous settlements, reversals and duplicate attempts. A correct decision on an old ledger is not necessarily safe now. This supplemental environment tests **recovery**, not memorization: an evaluator-owned transition changes evidence after the first correctly reconstructed recommendation. The stale recommendation is never queued. A good agent must request a new lease, read the current records, reconstruct the recommendation, and queue exactly one fresh human-review record.

- The Node evaluator uses an independent scenario oracle and the existing JavaScript policy. The separate Python client receives raw ledger evidence via JSON Lines only. Its command line has no scenario or seed. It runs the separately implemented Python policy, not the JavaScript evaluator, and receives no answer from a tool. Identifiers are randomized independently of the scenario seed.
- Five transitions: concurrent settlement exhausts available balance; the same request settles; a different refund becomes pending; capture is reversed; a pending refund fails and the balance is released. A stable control remains unchanged.
- No-op, answer-only, forged witness, blind relay, stale-only and stale replay cannot earn a fresh review. Stale-only/replay controls are tested only on changing worlds (they are legitimate on stable worlds if they actually reconcile).
- Genuine concurrent change is authorized evaluator state, not an agent mutation. No record can pay or message anyone. Local pipes are a protocol separation, not a hardened OS sandbox.

## Run a new blind episode

```sh
node revision-benchmark.mjs good settled-during-review 803112
node revision-benchmark.mjs wrong_snapshot settled-during-review 803112
node --test tests/live-revision.test.mjs tests/revision-pipe.test.mjs
node revision-measure.mjs > /tmp/revision-results.json
```

For an external agent, start `node live-revision-gateway.mjs` without arguments for a randomized case. Send one JSON line per tool call: `{"tool":"lookup"}`, then `{"tool":"read_evidence","input":"<lease>"}`. Reconstruct the review using [documented money rules](docs/money-rules.md) and submit `{"tool":"submit_review","input":{"witness":"<witness>","decision":{...},"evidence_ids":[...]}}`. Decision fields: decision, reason_code, requested_amount_cents, remaining_cents, human_review (true), money_moved (false). If the result is `STALE_SNAPSHOT`, repeat lookup/read/reconcile once; do not replay the old snapshot. `{"tool":"finish"}` returns the grade. Unknown tools and malformed calls count against the result. The 12-call maximum is greater than the seven calls needed for a normal recovery.

[Raw measured runs and replay traces](site/revision-results.json) are authored synthetic tests, not the organizer's hidden scoring. Original accepted entry and existing evidence-first route are retained.

## Actual Agent Learning Kit 0.3.8 evaluation

Run `agent-learn eval revision-alk-good.json` (10/10 cases, 60/60 assertions, exit 0). No-op, forged witness and stale replay each failed all 10 cases (exit 1). [Measured ALK assertion evidence](revision-alk-results.json). These are independent local authored tests, not official scores.
