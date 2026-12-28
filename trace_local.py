"""Capture genuine Future AGI traceAI spans using its documented custom local exporter.

No credentials and no upload: the in-memory OpenTelemetry exporter bypasses the
default network exporter. Actual spans surround execution of each agent stage.
"""
from pathlib import Path
import json

from fi_instrumentation import FITracer, register
from fi_instrumentation.fi_types import ProjectType
from opentelemetry.sdk.trace.export.in_memory_span_exporter import InMemorySpanExporter
from opentelemetry.sdk.trace.sampling import ALWAYS_ON

from fixtures import cases
from refund_check import analyze


def main():
    exporter = InMemorySpanExporter()
    provider = register(project_name="Refund Check Lab Local QA", project_type=ProjectType.OBSERVE,
                        span_exporter=exporter, batch=False, verbose=False, sampler=ALWAYS_ON)
    tracer = FITracer(provider.get_tracer("refund-check"))
    outcomes = {}
    for name in ("normal","duplicate","conflicting_request","pending_refund","injection"):
        case = cases()[name]
        result = analyze(case["input"], tracer=tracer)
        assert result == analyze(case["input"]), "instrumentation changed the decision"
        outcomes[name] = result["decision"]
    provider.force_flush()
    spans = exporter.get_finished_spans()
    encoded = [json.loads(span.to_json()) for span in spans]
    by_trace = {}
    for span in encoded:
        by_trace.setdefault(span["context"]["trace_id"], []).append(span)
    assert len(by_trace) == len(outcomes)
    for trace in by_trace.values():
        root = [s for s in trace if s["name"] == "refund_check.agent"]
        assert len(root) == 1
        assert root[0]["attributes"]["refund.money_moved"] is False
        assert any(s["name"] == "refund_check.human_review_gate" for s in trace)
        assert all(s["parent_id"] == root[0]["context"]["span_id"] for s in trace if s is not root[0])
    report = {"provider":"Future AGI fi-instrumentation-otel / FITracer",
              "exporter":"in-memory OpenTelemetry (local; not uploaded to Observe)",
              "case_outcomes":outcomes,"trace_count":len(by_trace),"span_count":len(spans),"spans":encoded}
    Path("artifacts/local-traceai.json").write_text(json.dumps(report,indent=2)+"\n")
    provider.shutdown()
    print("local TraceAI:",len(by_trace),"real traces,",len(spans),"spans; no platform upload")


if __name__ == "__main__":
    main()
