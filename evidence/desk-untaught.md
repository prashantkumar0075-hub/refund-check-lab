# Refund desk: every answered message

- Source: `desk-suite-untaught.json`
- Source status: failed
- Source score: 0.9143
- Source schema: agent-learning.cli.v1
- Findings: 6
- Cases: 21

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
| report_harness_diagnosis | Report Harness Diagnosis | verification | agent-learn report desk-suite-untaught.json --output artifacts/harness-diagnosis-report.json --markdown artifacts/harness... |

## Findings

| Level | Type | Metric | Check | Expected | Actual | Case |
| --- | --- | --- | --- | --- | --- | --- |
| error | eval_assertion_failed | n/a | n/a | review | ask | 5 |
| error | eval_assertion_failed | n/a | n/a | 129900 | n/a | 5 |
| error | eval_assertion_failed | n/a | n/a | SAU1 | n/a | 5 |
| error | eval_assertion_failed | n/a | n/a | review | ask | 11 |
| error | eval_assertion_failed | n/a | n/a | 129900 | n/a | 11 |
| error | eval_assertion_failed | n/a | n/a | SAU1 | n/a | 11 |
