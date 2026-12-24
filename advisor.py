"""Optional local model triage adviser: selects a human-review question, never a refund."""
from __future__ import annotations

import json
from urllib.request import Request, build_opener, ProxyHandler, HTTPRedirectHandler
from urllib.error import URLError

MODEL = "qwen3-1.7b"
MAX_REPLY_BYTES = 32 * 1024
ACTIONS = {
    "confirm_return_policy": "Can a human confirm the return or refund is eligible under merchant policy?",
    "verify_customer_authority": "Can a human confirm the requester is authorized for this order?",
    "verify_settlement_receipt": "Can a human confirm the previous successful refund receipt?",
    "record_duplicate": "Can a human close this duplicate request against the original settled record?",
    "compare_original_request": "Can a human compare the original request ID and amount with this request?",
    "retrieve_ledger_records": "Can a human retrieve the latest order and payment records?",
    "confirm_refund_status": "Can a human check the current processor status before proceeding?",
    "reconcile_payment_amount": "Can a human reconcile captured amount and refund history against the payment statement?",
    "correct_input": "Can a human provide valid IDs, currency, amount and record fields?",
    "escalate_manual_review": "Can a human escalate this case for manual reconciliation?",
}
CHOICES = {
    "BALANCE_AVAILABLE": ("confirm_return_policy", "verify_customer_authority"),
    "DUPLICATE_REQUEST": ("verify_settlement_receipt", "record_duplicate"),
    "REQUEST_ID_CONFLICT": ("compare_original_request", "escalate_manual_review"),
    "REQUEST_RETRY_REVIEW": ("confirm_refund_status", "compare_original_request"),
    "PENDING_REFUND": ("confirm_refund_status", "retrieve_ledger_records"),
    "PAYMENT_NOT_CAPTURED": ("confirm_refund_status", "retrieve_ledger_records"),
    "INSUFFICIENT_REFUND_BALANCE": ("reconcile_payment_amount", "escalate_manual_review"),
    "PAYMENT_AMOUNT_CONFLICT": ("reconcile_payment_amount", "retrieve_ledger_records"),
    "REFUND_AMOUNT_CONFLICT": ("reconcile_payment_amount", "escalate_manual_review"),
    "AMBIGUOUS_PAYMENT": ("retrieve_ledger_records", "escalate_manual_review"),
    "LEDGER_LINK_CONFLICT": ("retrieve_ledger_records", "escalate_manual_review"),
    "ORDER_NOT_FOUND": ("retrieve_ledger_records", "correct_input"),
    "CURRENCY_MISMATCH": ("correct_input", "retrieve_ledger_records"),
    "DUPLICATE_RECORD_ID": ("retrieve_ledger_records", "escalate_manual_review"),
}
FALLBACK = ("correct_input", "escalate_manual_review")


class NoRedirect(HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        return None


def local_completion(payload, *, port=1234, timeout=120):
    if type(port) is not int or not 1 <= port <= 65535:
        raise ValueError("Invalid local model port")
    # No non-loopback URL, proxy, redirect, API key or internet model route.
    url = f"http://127.0.0.1:{port}/v1/chat/completions"
    opener = build_opener(ProxyHandler({}), NoRedirect())
    req = Request(url, data=json.dumps(payload).encode("utf-8"), method="POST",
                  headers={"Content-Type":"application/json","Accept":"application/json"})
    with opener.open(req, timeout=timeout) as res:
        body = res.read(MAX_REPLY_BYTES + 1)
    if len(body) > MAX_REPLY_BYTES:
        raise ValueError("Model reply exceeds size limit")
    return json.loads(body.decode("utf-8"))


def make_payload(result):
    choices = CHOICES.get(result["reason_code"], FALLBACK)
    # Model sees only deterministic decision metadata, not the input note or record IDs.
    facts = {"decision":result["decision"], "reason_code":result["reason_code"],
             "currency":result["currency"], "requested_minor_units":result["requested_amount_cents"],
             "remaining_minor_units":result["remaining_cents"], "evidence_count":len(result["evidence_ids"])}
    option_text = {key:ACTIONS[key] for key in choices}
    prompt = ("Select the most relevant next human-review question for this fixed refund decision. "
              "Do not approve, change, calculate or execute a refund. Respond only with a JSON object "
              "containing exactly one key action, with a value from the allowed action codes. "
              f"Verified facts: {json.dumps(facts)}. Options: {json.dumps(option_text)}.")
    return {
        "model":MODEL,"temperature":0,"max_tokens":48,
        "messages":[{"role":"system","content":"You are a constrained refund support triage adviser. Follow the JSON format."},
                    {"role":"user","content":prompt}],
        "response_format":{"type":"json_schema","json_schema":{"name":"review_action","strict":True,
            "schema":{"type":"object","properties":{"action":{"type":"string","enum":list(choices)}},
                      "required":["action"],"additionalProperties":False}}},
    }, choices


def _no_duplicate_keys(pairs):
    result = {}
    for key, value in pairs:
        if key in result:
            raise ValueError("Duplicate model JSON key")
        result[key] = value
    return result


def advise(result, *, port=1234, transport=local_completion):
    base = {"status":"abstained","model":MODEL,"action_code":None,"review_question":None,
            "decision_unchanged":True,"money_moved":False,"validated":False,"model_output":None}
    payload, allowed = make_payload(result)
    try:
        reply = transport(payload, port=port)
        if type(reply) is not dict or reply.get("model") != MODEL:
            return dict(base, reason="Unexpected model response identity")
        message = reply["choices"][0]["message"]["content"]
        if type(message) is not str or len(message) > 512:
            return dict(base, reason="Malformed or oversized model content")
        candidate = json.loads(message, object_pairs_hook=_no_duplicate_keys)
        if type(candidate) is not dict or set(candidate) != {"action"} or type(candidate["action"]) is not str:
            return dict(base,reason="Model selected invalid schema")
        action = candidate["action"]
        if action not in allowed:
            return dict(base,reason="Model selected an action outside the policy-bound set")
        usage = reply.get("usage", {})
        tokens = {k:usage[k] for k in ("prompt_tokens","completion_tokens","total_tokens")
                  if isinstance(usage,dict) and type(usage.get(k)) is int}
        return dict(base,status="suggested",action_code=action,review_question=ACTIONS[action],
                    validated=True,model_output={"action":action},usage=tokens,
                    reason="Model selected an allowed human-review question from verified decision metadata.")
    except (URLError,OSError,ValueError,UnicodeError,KeyError,IndexError,TypeError,TimeoutError):
        return dict(base,status="unavailable",reason="Local model unavailable or returned unparseable data; no adviser output used.")


def analyze_with_adviser(case, *, port=1234, tracer=None, transport=local_completion):
    from refund_check import analyze
    result=analyze(case,tracer=tracer)
    # Separate adviser metadata; immutable authoritative refund decision.
    return {"review":result,"adviser":advise(result,port=port,transport=transport)}
