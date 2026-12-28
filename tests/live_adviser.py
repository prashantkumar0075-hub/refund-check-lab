"""Optional real, local model inference QA. Requires a running llama-server on loopback."""
import argparse
from pathlib import Path
import json

from advisor import advise, make_payload
from fixtures import cases
from refund_check import analyze

ROOT=Path(__file__).resolve().parents[1]


def main():
    parser=argparse.ArgumentParser()
    parser.add_argument("--port",type=int,default=1234)
    args=parser.parse_args()
    from fi_instrumentation import FITracer, register
    from fi_instrumentation.fi_types import ProjectType
    from opentelemetry.sdk.trace.export.in_memory_span_exporter import InMemorySpanExporter
    from opentelemetry.sdk.trace.sampling import ALWAYS_ON
    exporter=InMemorySpanExporter()
    provider=register(project_name="Refund Check Lab Local Model QA",project_type=ProjectType.OBSERVE,
                      span_exporter=exporter,batch=False,verbose=False,sampler=ALWAYS_ON)
    tracer=FITracer(provider.get_tracer("refund-model-adviser"))
    records=[]
    try:
        for name in ("normal","duplicate","conflicting_request","pending_refund","injection"):
            fixture=cases()[name]
            with tracer.start_as_current_span("refund_check.local_model_advice") as parent:
                result=analyze(fixture["input"],tracer=tracer)
                with tracer.start_as_current_span("refund_check.qwen_select_review_action") as span:
                    recommendation=advise(result,port=args.port)
                    span.set_attribute("refund.adviser.status",recommendation["status"])
                    span.set_attribute("refund.adviser.validated",recommendation["validated"])
                    if recommendation["action_code"]:
                        span.set_attribute("refund.adviser.action_code",recommendation["action_code"])
                _,allowed=make_payload(result)
                parent.set_attribute("refund.authoritative_decision",result["decision"])
                parent.set_attribute("refund.money_moved",False)
            assert result==analyze(fixture["input"])
            assert recommendation["money_moved"] is False and recommendation["decision_unchanged"] is True
            if recommendation["status"]=="suggested":
                assert recommendation["action_code"] in allowed and recommendation["validated"]
            records.append({"case":name,"authoritative_decision":result["decision"],"reason_code":result["reason_code"],
                            "allowed_actions":list(allowed),"adviser":recommendation})
            print(name,result["decision"],recommendation["status"],recommendation["action_code"],flush=True)
        provider.force_flush()
        spans=[json.loads(s.to_json()) for s in exporter.get_finished_spans()]
        suggested=sum(r["adviser"]["status"]=="suggested" for r in records)
        report={"mode":"real local Qwen model via loopback, no hosted calls","case_count":len(records),
                "suggested_count":suggested,"records":records,"trace_spans":len(spans)}
        (ROOT/"artifacts"/"live-adviser.json").write_text(json.dumps(report,indent=2)+"\n")
        (ROOT/"artifacts"/"live-adviser-traceai.json").write_text(json.dumps({"exporter":"local in-memory TraceAI", "spans":spans},indent=2)+"\n")
        assert suggested==len(records), "One or more real model calls did not produce validated advice"
        print("Live model adviser:",suggested,"validated selections,",len(spans),"real local TraceAI spans")
    finally:
        provider.shutdown()


if __name__=="__main__":
    main()
