# State-backed refund rehearsal for the Best RL Environment track

Problem 04 — Customer support and experience. Track 05 — Best RL environment. Public rubric: https://spaces.geekroom.co.in/hackathons/future-agi-hacks (judges test a good, no-op and cheating agent). This is a supplemental synthetic practice environment; it does not move real money, authorize refunds, use customer records, call models, or access external services. It does not replace the existing UI, user-facing rule engine, earlier Future AGI evals or accepted entry.

Why: a final answer that looks right alone is not proof the agent performed a verified review. The evaluator-owned world holds a generated ledger, a current lookup lease, a reconciliation receipt and a read-only review queue. `lookup` → `reconcile` (the shipped production engine) → `record_review` is the only path to create one valid review record. The grader checks the recorded state and independent per-scenario oracle, no changes to the ledger, no money movement, and no rejected or duplicate calls. The answer-only control deliberately emits exactly the oracle's correct fields; an output-only comparison would pass, but no verified review exists, so the world rejects it. Forged receipt, tampered recommendation and repeated write controls also fail.

Fresh cases: 14 distinct conditions × 8 seeds, with generated IDs, amounts, and currencies, covering exact balance, over-limit, settled duplicate, pending and failed transactions, multiple captures, currency conflicts, bad input, missing order, and failed unrelated refund. The ground-truth verdict is independently declared from the generated conditions and simple arithmetic, not copied from production engine output. The original accepted public engine is unchanged, SHA-256 `a1ec5e11ec5a20fed457cef153c3dbcc84252d0c46e13c0024449b4f9c7d3288`, checked from main commit `c6db909c6f1be0466389bb7553f1fc133dd3bd0d` and the live Pages engine.

## Run

From repository root (Node 22+):

```sh
node --test rehearsal-test.mjs
node rehearsal-cli.mjs exact_balance 4201 good
node rehearsal-cli.mjs exact_balance 4201 answer_only
```

For actual Future AGI ALK evaluation (Python virtual environment, version 0.3.8):

```sh
python -m pip install agent-learning-kit==0.3.8
agent-learn eval rehearsal-alk-good.json --output rehearsal-result-good.json
agent-learn eval rehearsal-alk-noop.json --output rehearsal-result-noop.json
agent-learn eval rehearsal-alk-answer_only.json --output rehearsal-result-answer_only.json
```

Actual local run on Dec 31 with ALK 0.3.8 ([per-case extracted evidence](rehearsal-evidence.json)):

| Provider | Cases passed | Assertions passed | Exit |
|---|---:|---:|---:|
| Good — shipped engine and world actions | 14/14 | 84/84 | 0 |
| No-op | 0/14 | 42/84 | 1 |
| Oracle-correct answer only, no verified actions | 0/14 | 42/84 | 1 |

The independent Node matrix also ran 112 generated scenarios per provider: good 112/112, no-op, answer-only, forged receipt, tampered review and duplicate write each 0/112; five freshness/restricted-interface checks passed. Revision changes invalidate the previous review, lookup and reconciliation receipt. A new successful review must belong to the current revision; historical successful writes do not count toward its reward, and historical rejected calls remain disqualifying. The published Node tests explicitly exercise unchanged-case revisions, stale receipt replay, fresh recovery and duplicate writes.

Good must pass with exit 0; the two deficient controls must fail with exit 1. Each case asserts the state gate, oracle match, one recorded review, unchanged ledger, zero real money moved and zero rejected calls.

This is a controlled practice harness, not a general security sandbox for running untrusted executable agent code. The process and evaluator source remain accessible to local developers; the controls establish the supplied documented interface behaviour, not that all adversaries are impossible. All cases are authored synthetic examples, not official hidden judge tests, and no rank or production accuracy is claimed.
