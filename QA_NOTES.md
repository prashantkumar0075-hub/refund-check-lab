# QA record

This is a private build, not a submission receipt.

**Actual fixes before final local release:**

- Initial local Omega validator: 20/24 expanded checks passed; non-ASCII currency and exact-type subclasses were accepted. Corrected to strict ASCII and exact built-in types. All 24 original checks pass plus limit checks.
- Deeply nested JSON passed JSON decoding and returned a generic invalid-input result. Added explicit depth guard (32 levels), size limit, duplicate-key and non-finite checks; malformed CLI cases now return a structured fail-closed result.
- ALK callback import initially failed because callable file loading did not put project root on the module path. Adapter now uses its own resolved source directory. Actual suite passes 29 cases / 219 assertions.
- TraceAI local sample initially generated no spans because inherited sampling was disabled. Added documented explicit ALWAYS_ON sampler; real traceAI provider records 5 traces / 27 spans with validated parent-child linkage.
- System Chromium launcher was broken and standard Playwright download blocked. Used a pinned npm-bundled Linux Chromium for local browser testing, with no external website/data. Desktop/mobile smoke checks: 18 passed, zero page errors.

- Runtime AI adviser was added after deterministic baseline verification. Seven adversarial response cases (including duplicate JSON keys), unexpected provider, local transport failure, and note/ID omission checks are exercised. The model's action selection is constrained; no balance or decision changes are possible. Five genuine local Qwen inference calls passed validation and two genuine browser+model cases displayed the adviser safely.
- Baseline private archive clean extraction passed all 14 baseline methods in a fresh standard-library venv; separately installed pinned evaluation packages in a fresh venv and reran ALK 29/219 and TraceAI 5/27 successfully.

**Outstanding conditions:** sponsor hosted platform waitlist; verify official hosted Observe traces and screenshot only after genuinely available free access, verify authoring-assistance eligibility if further rules apply, record a truthful demo, create public repo and submit only with authorized decision. A completed local QA package is not proof of eligibility, hosted Observe, or submission.

Distribution copy: machine-specific absolute source/output paths in exported ALK JSON/Markdown/log are normalized to project-relative paths; scores, assertions, decisions and timings are unchanged.

Judge regression replay: reconstructed and hash-verified the earlier 326-byte Omega validator, then ran actual local ALK before/after manifests. Historical 20/24, 4 failures, exit 1, corrected 24/24, exit 0. The original independent 24 checks exposed the same defects; ALK replay now supplies reproducible evidence.
