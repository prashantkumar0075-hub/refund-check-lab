# Evidence-first refund world (supplemental judging route)

The original state-backed rehearsal is retained. Its reconcile tool returns a verdict, so an agent can act as a blind relay. The evidence-first world removes that shortcut: `lookup` issues a one-use lease, `read_evidence` supplies the generated ledger and opaque witness (not the verdict), then `submit_review` accepts only a complete independently reconstructed decision and exact cited evidence. Judge-owned state and an independently declared scenario oracle must agree. Invalid calls, cross-episode/stale witnesses, repeated review or forged citations earn zero, even if later corrected. No real payments, customer data, credentials or external API calls. A local programmatic agent can run against a JSONL interface; source and process are not a hardened OS sandbox. The production engine remains byte-for-byte unchanged.

## Reproduce (Node 22+)

```sh
node --test tests/evidence-world.test.mjs
node --test tests/evidence-gateway.test.mjs
node evidence-cli.mjs exact_balance 4201 good
node evidence-cli.mjs exact_balance 4201 relay
node evidence-gateway.mjs exact_balance 4201
```

Gateway: send one JSON object per input line. Examples: `{"tool":"lookup"}`, then `{"tool":"read_evidence","input":"<lease>"}`. Agent computes the review from raw evidence using documented policy and calls `submit_review` with `witness`, `decision` (six fields shown in engine), `evidence_ids`. `{"tool":"finish"}` asks evaluator for grade. No tool reveals oracle or permits payments.

## Before → after

- Old supplemental environment: 14 conditions × 8 seeds, good 112/112, five controls 0/112. Reconcile returned calculated verdict.
- New: 20 conditions × 12 seeds. 240/240 good; seven deficient controls 0/240 each. Includes amount/currency/order conflicts, citation attacks, cross-order request collisions, opaque witness replay, and malformed protocol. 1,920 synthetic trials plus 22 JSONL interface tests. All ledgers unchanged, no real money moved. 64 Node +18 Python regression tests passed; these are local tests, not organizer hidden scores.
- Difficulty: easy basic balance and bad input, medium duplicate/status/currency, hard cross-order, conflicts, repeated IDs and inconsistent ledgers.

Future AGI ALK 0.3.8 configurations: `agent-learn eval evidence-alk-good.json --output good.json` plus `evidence-alk-noop.json`, `evidence-alk-relay.json`, `evidence-alk-answer_only.json`. Actual local ALK 0.3.8 execution on Jan 1: good 20/20 (120/120 assertions, exit 0); no-op 0/20 (60/120, exit 1); blind relay 0/20 (40/120, exit 1); oracle-correct answer only 0/20 (60/120, exit 1). [Per-case extracted evidence](evidence-alk-results.json) preserves the recorded world output and assertions. These are authored cases, not organizer results. Existing official integration and earlier evidence remain intact.

Competition page: https://spaces.geekroom.co.in/hackathons/future-agi-hacks — best RL environment asks good, no-op and cheating agent separation; no fabricated rank. Public case labels are test metadata, not input to the evidence-reconciling agent.
