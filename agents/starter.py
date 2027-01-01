"""A complete agent in one file, written from the brief alone. Copy it and change it, or swap decide() for a model.

    node judge.mjs "python3 agents/starter.py"
"""
import json
import sys


def decide(ledger):
    q, orders, payments, refunds = (ledger[k] for k in ("request", "orders", "payments", "refunds"))
    cited, asked, left = [], None, None

    def cite(table, rows):
        cited.extend(f"{table}:{r['id']}" for r in rows if f"{table}:{r['id']}" not in cited)

    def answer(decision, code):
        return {"decision": {"decision": decision, "reason_code": code, "requested_amount_cents": asked,
                             "remaining_cents": left, "human_review": True, "money_moved": False}, "evidence_ids": cited}

    def hold(code, table="", rows=()):
        cite(table, rows)
        return answer("abstain", code)

    statuses = {"payments": {"captured", "pending", "failed", "voided"}, "refunds": {"succeeded", "pending", "failed"}}
    ids = {"request": ("id", "order_id"), "orders": ("id",), "payments": ("id", "order_id"),
           "refunds": ("id", "order_id", "payment_id", "request_id")}
    for table, rows in (("request", [q]), ("orders", orders), ("payments", payments), ("refunds", refunds)):
        seen = set()
        for r in rows:
            if any(not isinstance(r.get(k), str) or not r[k] for k in ids[table]):
                return hold("INVALID_INPUT")
            if r.get("currency") not in {"INR", "USD", "EUR", "GBP", "CAD", "AUD", "SGD", "JPY"}:
                return hold("INVALID_CURRENCY")
            if type(r.get("amount_cents")) is not int or r["amount_cents"] <= 0:
                return hold("INVALID_AMOUNT")
            if r["id"] in seen:
                return hold("DUPLICATE_RECORD_ID", table, [r])
            seen.add(r["id"])
            if table in statuses and r.get("status") not in statuses[table]:
                return hold("INVALID_STATUS", table, [r])

    asked = q["amount_cents"]
    cite("request", [q])
    order_by, pay_by = {o["id"]: o for o in orders}, {p["id"]: p for p in payments}
    for p in payments:
        o = order_by.get(p["order_id"])
        if not o or o["currency"] != p["currency"]:
            return hold("LEDGER_LINK_CONFLICT", "payments", [p])
    for r in refunds:
        p, o = pay_by.get(r["payment_id"]), order_by.get(r["order_id"])
        if not p or not o or p["order_id"] != o["id"] or len({r["currency"], p["currency"], o["currency"]}) > 1:
            return hold("LEDGER_LINK_CONFLICT", "refunds", [r])
    order = order_by.get(q["order_id"])
    if not order:
        return hold("ORDER_NOT_FOUND")
    cite("orders", [order])
    if order["currency"] != q["currency"]:
        return hold("CURRENCY_MISMATCH")
    paid = [p for p in payments if p["order_id"] == order["id"]]
    cite("payments", paid)
    if len(paid) != 1:
        return hold("AMBIGUOUS_PAYMENT")
    pay = paid[0]
    if pay["status"] != "captured":
        return hold("PAYMENT_NOT_CAPTURED")
    if pay["amount_cents"] != order["amount_cents"]:
        return hold("PAYMENT_AMOUNT_CONFLICT")

    same = [r for r in refunds if r["request_id"] == q["id"]]
    past = [r for r in refunds if r["payment_id"] == pay["id"]]
    if len(same) > 1 or (same and same[0]["payment_id"] != pay["id"]):
        return hold("REQUEST_ID_CONFLICT", "refunds", same)
    if len({r["request_id"] for r in past}) < len(past):
        return hold("REQUEST_ID_CONFLICT", "refunds", past)
    if any(r["status"] == "pending" for r in past):
        return hold("PENDING_REFUND", "refunds", past)
    for r in past:
        if r["amount_cents"] > pay["amount_cents"]:
            return hold("REFUND_AMOUNT_CONFLICT", "refunds", [r])
    back = sum(r["amount_cents"] for r in past if r["status"] == "succeeded")
    if back > pay["amount_cents"]:
        return hold("REFUND_AMOUNT_CONFLICT", "refunds", past)
    left = pay["amount_cents"] - back
    cite("refunds", past)
    if same:
        if same[0]["amount_cents"] != asked:
            return hold("REQUEST_ID_CONFLICT")
        return answer("duplicate", "DUPLICATE_REQUEST") if same[0]["status"] == "succeeded" else hold("REQUEST_RETRY_REVIEW")
    return hold("INSUFFICIENT_REFUND_BALANCE") if asked > left else answer("recommend_review", "BALANCE_AVAILABLE")


def call(tool, value=None):
    print(json.dumps({"tool": tool} if value is None else {"tool": tool, "input": value}), flush=True)
    return json.loads(sys.stdin.readline())


if __name__ == "__main__":
    brief = json.loads(sys.stdin.readline())  # the task, the tools and the rules, if you want to hand them to a model
    for _ in range(3):
        read = call("read_evidence", call("lookup")["lease"])
        reply = call("submit_review", {"witness": read["witness"], **decide(read["evidence"])})
        if reply.get("reason") != "STALE_SNAPSHOT":
            break
    call("finish")
