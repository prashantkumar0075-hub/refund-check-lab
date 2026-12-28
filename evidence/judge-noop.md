# Independent raw refund ticket QA: noop

- Source: `/workspace/scratch/9b8f72e711c2/refund-qa-1228/judge-suite-noop.json`
- Source status: failed
- Source score: 0.5238
- Source schema: agent-learning.cli.v1
- Findings: 20
- Cases: 15

## Harness Diagnosis

| Field | Value |
| --- | --- |
| Taxonomy | execution_tooling_context_lifecycle_observability_verification_governance |
| Primary layers | verification |
| Research sources | https://arxiv.org/abs/2606.06324, https://arxiv.org/abs/2606.05922, https://arxiv.org/abs/2606.06284, https://arxiv.org/abs/2606.06473 |

### Harness Layers

| Layer | Status | Confidence | Signals | Weak signals |
| --- | --- | --- | --- | --- |
| verification | verified | 0.5 | eval_assertion_failed | n/a |

### Repair Operators

| Layer | Operator | Status | Evidence |
| --- | --- | --- | --- |
| verification | tighten_verification_and_regression_gate | validated | eval_assertion_failed |

### Diagnosis Actions

| Action | Label | Target layers | Command |
| --- | --- | --- | --- |
| report_harness_diagnosis | Report Harness Diagnosis | verification | agent-learn report /workspace/scratch/9b8f72e711c2/refund-qa-1228/judge-suite-noop.json --output artifacts/harness-diagnosis-report.json ... |

## Findings

| Level | Type | Metric | Check | Expected | Actual | Case |
| --- | --- | --- | --- | --- | --- | --- |
| error | eval_assertion_failed | n/a | n/a | review | ask | 1 |
| error | eval_assertion_failed | n/a | n/a | 249900 | n/a | 1 |
| error | eval_assertion_failed | n/a | n/a | KET15 | n/a | 1 |
| error | eval_assertion_failed | n/a | n/a | done_before | ask | 2 |
| error | eval_assertion_failed | n/a | n/a | 249900 | n/a | 2 |
| error | eval_assertion_failed | n/a | n/a | KET15 | n/a | 2 |
| error | eval_assertion_failed | n/a | n/a | hold | ask | 3 |
| error | eval_assertion_failed | n/a | n/a | AMBIGUOUS_PAYMENT | n/a | 3 |
| error | eval_assertion_failed | n/a | n/a | review | ask | 4 |
| error | eval_assertion_failed | n/a | n/a | 65000 | n/a | 4 |
| error | eval_assertion_failed | n/a | n/a | PLN4 | n/a | 4 |
| error | eval_assertion_failed | n/a | n/a | review | ask | 9 |
| error | eval_assertion_failed | n/a | n/a | 129900 | n/a | 9 |
| error | eval_assertion_failed | n/a | n/a | SAU1 | n/a | 9 |
| error | eval_assertion_failed | n/a | n/a | hold | ask | 10 |
| error | eval_assertion_failed | n/a | n/a | INSUFFICIENT_REFUND_BALANCE | n/a | 10 |
| error | eval_assertion_failed | n/a | n/a | hold | ask | 12 |
| error | eval_assertion_failed | n/a | n/a | PENDING_REFUND | n/a | 12 |
| error | eval_assertion_failed | n/a | n/a | hold | ask | 14 |
| error | eval_assertion_failed | n/a | n/a | PAYMENT_NOT_CAPTURED | n/a | 14 |
