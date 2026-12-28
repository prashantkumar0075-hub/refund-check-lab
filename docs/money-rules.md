# The money rules, their checks and the earlier evaluation runs

**Know before you refund.**

Suggested event track: **04 — Customer support and experience** (returns and refunds; confirm the actual selected dashboard track before submission). Stack: Python, standard-library HTTP server, HTML/CSS/JavaScript, local Qwen3-1.7B, Future AGI Agent Learning Kit and TraceAI. A read-only policy agent for support and payments teams: reconcile refund requests with order, captured-payment and settled-refund evidence, then recommend human review, flag duplicates, or abstain. The agent never approves or executes a financial transaction.

## Problem and design

Support teams can see a request but miss an outstanding or already settled refund, misread a capture, or act on contradictory records. The workflow below handles the narrow single-captured-payment case and stops on ambiguity instead of guessing.

1. Plan the sequence of validation, evidence lookup, refund history and human review.
2. Validate exact integer minor units, IDs, record shapes, currency and known statuses. Ignore untrusted free text.
3. Resolve exactly one matching captured payment; require matching order totals and consistent ledger references.
4. Check the request ID for prior attempts, reconcile previous settled refunds, distinguish failed/pending statuses, and compute remaining balance with integers.
5. Return linked evidence IDs, reason codes, trace and a read-only human-review recommendation. Conflicting, incomplete or suspicious data leads to abstention.

This is a tool-using policy agent with a deterministic financial decision core and optional genuine local AI adviser. The Qwen model selects a context-appropriate human-review question from a small allowed set derived only from validated decision metadata. The model cannot change the decision, balances or evidence; invalid, unavailable or out-of-policy output is dropped. It is deliberately scoped: no real customer data, payment processor, refund API, authentication, cross-currency conversion, partial capture, split-payment support or merchant refund approval. A human still checks return eligibility and merchant policy. Amount fields retain the name `amount_cents` for the demo contract, but store a currency's integer **minor units** (e.g. INR paise, USD cents, JPY yen). The accepted currency set is explicit. A real deployment would need approved source systems, authorization, policy and governance.

## Run locally (no card, credentials, external services or model key)

Requires Python 3.10+ for the core; Python 3.12 was tested.

```sh
python -B refund_check.py fixtures/normal.json
python -B refund_check.py fixtures/duplicate.json
python -B refund_check.py fixtures/conflicting_request.json
python -B demo.py --port 8765
# Open http://127.0.0.1:8765 in your local browser.
```

The server is bound to loopback, rejects external host/origin and exposes read-only evaluation. Use only synthetic test data in the demo. It is intentionally not deployed.

### Example

A synthetic ₹7,999.00 captured payment already has ₹1,500.00 settled refund. A ₹2,499.00 request yields a verified ₹6,499.00 available balance, ₹4,000.00 remaining if a human later approves it, and evidence IDs for request, order, payment and refund. An identical previously settled request is flagged as duplicate; reuse of a request ID with a different amount is held.

## QA

```sh
python -B -m unittest discover -s tests -v
```

18 unittest methods include 24 original validator checks, additional limits, 29 fixture cases, 30 malformed-field cases, evidence lineage, deterministic repeat behavior, no mutations, input parsing, and 29 HTTP case calls. All are synthetic tests and not claims about production outcomes.

Optional browser checks (Playwright and a compatible local Chromium; set `CHROMIUM_EXECUTABLE` if needed):

```sh
python -m pip install playwright
python -m playwright install chromium
# POSIX:
PYTHONPATH=. python -B tests/browser_smoke.py
```

Actual Chromium browser QA passed 18 flow checks across desktop 1440px and mobile 390px, zero page errors. The local-model browser integration separately passed two real inference cases, normal and conflicting, with no page errors. The included local screenshots are under `evidence/`; reruns write to `artifacts/`.

### Optional runtime AI adviser (real local model; no card)

Use the exact [official Qwen3-1.7B GGUF revision](https://huggingface.co/Qwen/Qwen3-1.7B-GGUF/tree/90862c4b9d2787eaed51d12237eafdfe7c5f6077), file `Qwen3-1.7B-Q8_0.gguf` (about 1.83 GB), SHA256 `061b54daade076b5d3362dac252678d17da8c68f07560be70818cace6590cb1a`. A verified official [llama.cpp CPU release b13681](https://github.com/ggml-org/llama.cpp/releases/tag/b13681) was used for the actual test. These runtime binaries and model weights are not embedded in this small source package.

```sh
# POSIX example; point to your locally installed binaries and model.
export LLAMA_SERVER=/path/to/llama-server
export QWEN_MODEL=/path/to/Qwen3-1.7B-Q8_0.gguf
bash run-local-ai.sh
# Local browser: http://127.0.0.1:8765
```

If your runtime uses its own library directory, configure its documented library path. Alternatively run llama-server on loopback with alias `qwen3-1.7b` and start `python -B demo.py --advisor-port 1234`. Model connection uses a strict loopback-only endpoint, no proxy/redirect, credentials or external model API. The model prompt contains only decision metadata and allowed action labels, never an input note or raw record IDs. The displayed human-review question is selected from known safe text, not generated unrestricted financial advice. When model validation fails, the deterministic review remains intact.

With the local model server running and the separate evaluation environment active:

```sh
PYTHONPATH=. python -B tests/live_adviser.py --port 1234
PYTHONPATH=. python -B tests/live_browser_adviser.py --port 1234
```

Five real local model selections passed (normal, duplicate, conflict, pending and injected note); all choices passed validation and no authoritative decision was changed. Included `evidence/live-adviser.json` records the real selected action and token usage; `evidence/live-adviser-traceai.json` records **37 local TraceAI spans** for those actual runs. No hosted trace was uploaded.

## Genuine Future AGI integration (offline)

Build the optional evaluation environment separately to avoid shared SDK namespaces:

```sh
python -m venv .venv-evals
# POSIX; use .venv-evals/Scripts/activate on Windows.
. .venv-evals/bin/activate
python -m pip install -r requirements-eval.txt
agent-learn eval eval-suite.json --output artifacts/alk-eval.json --markdown artifacts/alk-eval.md --junit artifacts/alk-eval.xml
python -B trace_local.py
```

Official Agent Learning Kit 0.3.8 uses real `python_callable` provider `eval_adapter.py:evaluate_case` (in the repository root) to load each fixture and run the actual agent. Expectations are independent, explicit assertions in `eval-suite.json`; no canned or echo output. The tested result: **29/29 cases; 219/219 assertions; 1.0 score; exit 0; not a dry run**.

Official `fi-instrumentation-otel` and FITracer capture spans around actual agent stages using a documented custom in-memory OpenTelemetry exporter. `trace_local.py` verifies identical decisions with/without instrumentation and parent-child trace relationships. Verified **5 local traces, 27 spans**. The exported artifact is local; it is **not** a hosted Future AGI Observe dashboard screenshot or upload. Cloud access remains waitlisted. When the sponsor grants eligible free access, configure actual authorized keys in environment variables, use a supported Future AGI exporter, rerun the five synthetic scenarios, verify traces in Observe and capture genuine screenshots. Do not run hosted evaluators or purchase credits unless separately authorized.

Sources: [organizer event/FAQ](https://spaces.geekroom.co.in/hackathons/future-agi-hacks), [participant guide](https://d4808twzxm8g1.cloudfront.net/site/spaces/images/programs/future-agi-hacks/participant-guide.pdf), [Agent Learning Kit docs](https://docs.futureagi.com/docs/agent-learning-kit/evals), [TraceAI overview](https://docs.futureagi.com/docs/observe/concepts/traceai).

The organizer guide (pp. 1, 5, 7) permits a plain-code stack and makes Omega optional. The event FAQ requires Future AGI evaluation, guard or observation. The signed-in organizer dashboard also requests platform access; registration and the access request form have been completed, with hosted access still waitlisted. Local evidence is clearly labeled. The guide offers a bonus for showing traces/evals and a fix. The FAQ/guide do not expressly address third-party coding-assistant authorship; the project uses an AI-assisted development method inferred to be consistent with their flexible stack guidance. See CONTRIBUTIONS.md. Eligibility for public submission must be verified against final rules, and public publication/submission is not part of this local package.

## Observed defect and real regression replay

The initial Omega-produced validator failed four of 24 independent QA checks: a subclass of int, non-ASCII currency `ÄBC`, and subclasses of the currency and ID strings. The archived 326-byte historical snapshot under `regression/` was reconstructed from the exact earlier observed source and matches its previously recorded SHA-256. We now replay both versions through genuine local Future AGI ALK using the same expected results:

- Historical version: **20/24**, 4 failed, score 0.8333, exit 1.
- Corrected release: **24/24**, 0 failed, score 1.0, exit 0.
- Fix: strict built-in types and ASCII-only currency characters. No rule bypass or financial action.

The original tests were independent Python checks; the before/after ALK replay is a fresh verification of that real historical defect. It is not a claim that the earlier tests used ALK.

```sh
agent-learn eval regression/before.json --output artifacts/validator-before-alk.json
# Expected nonzero exit: the archived defect must fail.
agent-learn eval regression/after.json --output artifacts/validator-after-alk.json
# Expected exit 0, 24/24 pass.
```

The `evidence/` directory contains actual release QA exports, including the before/after ALK reports and local trace screenshots. Machine-specific absolute paths are normalized only in distribution copies; scores, cases, decisions and assertions are unchanged. New local output goes to `artifacts/`.

## License

Participant-controlled source is licensed under the MIT License; see LICENSE. No third-party model weights, runtime binaries or dependency code are distributed here; those retain their own licenses. See CONTRIBUTIONS.md for the development provenance.

## Data and limitations

All files in `fixtures/` represent fictional synthetic retail transaction IDs and realistic amounts intentionally constructed to cover safety scenarios. No personal details, employer/customer records, card numbers, external APIs or real-world refund claims are included. No fixture is presented as a real or anonymized production transaction. Unknown merchant policy, identity verification, taxes, delivery, chargebacks, and inventory decisions are outside scope. The tool recommends reviewing only the verified financial evidence, never actual eligibility to release money.

## Evidence and changes

- `evidence/alk-eval.json`: genuine local ALK evaluation.
- `evidence/alk-eval.md` and XML: readable/CI evaluation outputs.
- `evidence/local-traceai.json`: genuine local traceAI spans and decisions.
- `evidence/unit-test-output.txt`: full local test run.
- `evidence/browser-qa.json` and screenshot images: browser-tested UI.
- `evidence/live-adviser.json`, `live-adviser-traceai.json`, `live-browser-adviser.json`: genuine local model-run and browser evidence.
- `QA_NOTES.md`: observed defects fixed and remaining eligibility/publication blockers.
