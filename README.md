# Refund Check Lab — Evidence-first refund review

**Track 04: Customer support and experience.** A read-only agent for support teams reviewing refund requests against orders, captured payments and previous settled refunds. It detects duplicate or conflicting requests, calculates a verified balance in integer minor units, cites evidence IDs and holds ambiguous requests for human review. A constrained local Qwen adviser chooses only a validated human-review question; it cannot modify the decision or move money. All examples are realistic synthetic records, not production data.

## Reproducible source

The complete canonical source tree is included as [refund-check-lab-public-mit-source.zip](refund-check-lab-public-mit-source.zip) in this repository. It contains the browser application, full fixtures and tests, setup and evaluation manifests, actual Future AGI evidence, contribution disclosure and MIT license. The copies of the core Python files at the repository root are provided for convenient source browsing; run the extracted complete source tree to reproduce the app and tests.

Python 3.10+; tested with Python 3.12. From this repository:

```sh
python -m zipfile -e refund-check-lab-public-mit-source.zip .
cd refund-check-lab
python -B -m unittest discover -s tests -v
python -B refund_check.py fixtures/normal.json
python -B demo.py --port 8765
```

Open http://127.0.0.1:8765. This makes no payment calls and needs no card, key, external service or model. For genuine optional local Qwen advisory mode see the complete source README (verified GGUF, launcher and local model tests included; model binaries and weights not redistributed).

### Future AGI evaluation

In the extracted project, install the pinned local evaluation SDK in a separate environment:

```sh
python -m venv .venv-evals
# POSIX: . .venv-evals/bin/activate
# Windows: .venv-evals/Scripts/activate
python -m pip install -r requirements-eval.txt
agent-learn eval eval-suite.json --output artifacts/alk-eval.json
python -B trace_local.py
agent-learn eval regression/before.json --output artifacts/validator-before-alk.json
# Historical version is expected to return exit 1.
agent-learn eval regression/after.json --output artifacts/validator-after-alk.json
```

**Actual locally verified results:** 18 unit test methods passed; ALK 29/29 fixture cases, 219/219 assertions, exit 0, non-dry-run; five genuine local model advice calls and 37 local TraceAI model/agent spans; desktop/mobile browser checks and live adviser UI passed. A hash-verified earlier Omega validator replay reproduces four errors (20/24); corrected strict built-in type and ASCII currency validation passes all 24. The complete archive preserves genuine before/after reports, local TraceAI evidence and screenshots. These are local Future AGI SDK results, not hosted Observe. Sponsor platform access requested and waitlisted.

### Why the agent avoids hallucination

Financial decisions and balances come from deterministic evidence-linked records, not generated text. The agent abstains on ambiguity or inconsistent evidence and never executes payments. Untrusted notes are ignored as instructions. The optional model receives only verified decision metadata, selects an allowed follow-up question, and invalid output is discarded. Any actual transaction must be separately approved by a human.

Developed with Omega and OpenAI/Codex assistance; the participant does not claim unaided human authorship. See [CONTRIBUTIONS.md](CONTRIBUTIONS.md). Participant-controlled source is [MIT licensed](LICENSE). No third-party weights, runtime binaries or keys are bundled.

Canonical source SHA-256: `94f74bd6d32fb4c224862578736e4cd7c849ec3a21fd67d8d82bf216726e4cdb`.


## Judge brief

[Three-page judge walkthrough (PDF)](Refund-Check-Lab-Judge-Brief.pdf) summarizes the synthetic example, tested safety gates, actual ALK evidence, and reproducible local demo steps. The canonical source ZIP is unchanged.
