"""Refund Check Lab: evidence-driven, read-only policy agent. No payment APIs."""
from __future__ import annotations

import argparse
import json
from pathlib import Path
from contextlib import nullcontext
from typing import Any

from validators import currency_code, positive_cents, record_id

MAX_BYTES = 256 * 1024
MAX_ROWS = 1000
SUPPORTED_CURRENCIES = {"INR", "USD", "EUR", "GBP", "CAD", "AUD", "SGD", "JPY"}
PAYMENT_STATES = {"captured", "pending", "failed", "voided"}
REFUND_STATES = {"succeeded", "pending", "failed"}
POLICY_VERSION = "refund-check/1.0"


class Stop(Exception):
    def __init__(self, code: str, reason: str, evidence=()):
        super().__init__(reason)
        self.code, self.reason, self.evidence = code, reason, tuple(evidence)


def cite(table: str, row: dict) -> str:
    return f"{table}:{row['id']}"


class ReviewAgent:
    """One run; memory is the normalized input and completed tool trace."""

    def __init__(self, case: Any, tracer=None):
        self.case = case
        self.tracer = tracer
        self.trace: list[dict] = []
        self.evidence: list[str] = []
        self.currency: str | None = None
        self.requested: int | None = None
        self.remaining: int | None = None

    def step(self, tool: str, outcome: str, evidence=(), detail: str = ""):
        items = list(dict.fromkeys(evidence))
        for item in items:
            if item not in self.evidence:
                self.evidence.append(item)
        self.trace.append({"step": len(self.trace) + 1, "tool": tool,
                           "outcome": outcome, "evidence_ids": items, "detail": detail})

    def fail(self, code, reason, evidence=()):
        raise Stop(code, reason, evidence)

    def finish(self, decision, code, reason, evidence=()):
        self.step("human_review_gate", decision, evidence,
                  "Recommendation only. No transaction API exists.")
        return {
            "policy_version": POLICY_VERSION, "decision": decision, "reason_code": code,
            "reason": reason, "human_review": True, "money_moved": False,
            "currency": self.currency, "requested_amount_cents": self.requested,
            "remaining_cents": self.remaining,
            "remaining_after_requested_cents": (
                self.remaining - self.requested if decision == "recommend_review"
                and self.remaining is not None and self.requested is not None else None
            ),
            "evidence_ids": self.evidence, "trace": self.trace,
        }

    def validate(self):
        self.step("plan", "ready", detail="Validate → link order/payment → check refund history → human review.")
        if type(self.case) is not dict:
            self.fail("INVALID_INPUT", "Case must be a JSON object.")
        fields = {
            "request": ("id", "order_id", "currency", "amount_cents"),
            "orders": ("id", "currency", "amount_cents"),
            "payments": ("id", "order_id", "currency", "amount_cents", "status"),
            "refunds": ("id", "order_id", "payment_id", "request_id", "currency", "amount_cents", "status"),
        }
        request = self.case.get("request")
        if type(request) is not dict:
            self.fail("INVALID_INPUT", "A request object is required.")
        all_rows = {"request": [request]}
        for table in ("orders", "payments", "refunds"):
            rows = self.case.get(table)
            if type(rows) is not list or len(rows) > MAX_ROWS or any(type(row) is not dict for row in rows):
                self.fail("INVALID_INPUT", f"{table} must be a list of objects (max {MAX_ROWS}).")
            all_rows[table] = rows
        for table, rows in all_rows.items():
            ids = set()
            for row in rows:
                if any(key not in row for key in fields[table]):
                    self.fail("INVALID_INPUT", f"{table} record has missing required fields.")
                if not all(record_id(row[key]) for key in ("id", "order_id", "payment_id", "request_id")
                           if key in fields[table]):
                    self.fail("INVALID_INPUT", f"{table} record contains an invalid identifier.")
                if not currency_code(row["currency"]) or row["currency"] not in SUPPORTED_CURRENCIES:
                    self.fail("INVALID_CURRENCY", f"{table} record uses an unsupported or malformed currency.")
                if not positive_cents(row["amount_cents"]):
                    self.fail("INVALID_AMOUNT", f"{table} record amount must be a positive integer in minor units.")
                if row["id"] in ids:
                    self.fail("DUPLICATE_RECORD_ID", f"{table} contains repeated record identifiers.",
                              (cite(table, row),))
                ids.add(row["id"])
                if table in ("payments", "refunds"):
                    allowed = PAYMENT_STATES if table == "payments" else REFUND_STATES
                    if type(row["status"]) is not str or row["status"] not in allowed:
                        self.fail("INVALID_STATUS", f"{table} has an unknown status.", (cite(table, row),))
        self.currency, self.requested = request["currency"], request["amount_cents"]
        self.step("validate", "passed", (cite("request", request),), "Types, IDs, currency and minor units validated.")
        return request, all_rows["orders"], all_rows["payments"], all_rows["refunds"]

    def link(self, request, orders, payments, refunds):
        target = request["order_id"]
        order_index = {r["id"]: r for r in orders}
        pay_index = {r["id"]: r for r in payments}
        # A malformed ledger anywhere prevents a confident result; do not silently ignore orphan records.
        for p in payments:
            o = order_index.get(p["order_id"])
            if o is None or o["currency"] != p["currency"]:
                self.fail("LEDGER_LINK_CONFLICT", "Payment points to a missing order or incompatible currency.",
                          (cite("payments", p),))
        for r in refunds:
            p, o = pay_index.get(r["payment_id"]), order_index.get(r["order_id"])
            if (p is None or o is None or p["order_id"] != r["order_id"]
                    or len({r["currency"], p["currency"], o["currency"]}) != 1):
                self.fail("LEDGER_LINK_CONFLICT", "Refund contradicts its linked order or payment.",
                          (cite("refunds", r),))
        order = order_index.get(target)
        if order is None:
            self.fail("ORDER_NOT_FOUND", "No order matches the request.")
        oe = cite("orders", order)
        if order["currency"] != request["currency"]:
            self.fail("CURRENCY_MISMATCH", "Requested currency differs from the order currency.", (oe,))
        related = [p for p in payments if p["order_id"] == target]
        pe = [cite("payments", p) for p in related]
        if len(related) != 1:
            self.fail("AMBIGUOUS_PAYMENT", "Expected exactly one payment; missing or split/multiple payments need review.",
                      (oe, *pe))
        payment = related[0]
        if payment["status"] != "captured":
            self.fail("PAYMENT_NOT_CAPTURED", "Payment is not confirmed captured.", (oe, *pe))
        if payment["amount_cents"] != order["amount_cents"]:
            self.fail("PAYMENT_AMOUNT_CONFLICT", "Captured payment does not match the order total.", (oe, *pe))
        self.step("lookup_order_payment", "linked", (oe, *pe), "Exactly one captured payment matches order and currency.")
        return order, payment

    def refund_history(self, request, payment, refunds):
        same_request = [r for r in refunds if r["request_id"] == request["id"]]
        related = [r for r in refunds if r["payment_id"] == payment["id"]]
        re = [cite("refunds", r) for r in related]
        if len(same_request) > 1:
            self.fail("REQUEST_ID_CONFLICT", "Multiple refunds use the same request ID.",
                      tuple(cite("refunds", r) for r in same_request))
        if same_request and same_request[0] not in related:
            self.fail("REQUEST_ID_CONFLICT", "Request ID already belongs to a different order or payment.",
                      (cite("refunds", same_request[0]),))
        if len({r["request_id"] for r in related}) != len(related):
            self.fail("REQUEST_ID_CONFLICT", "Refund history contains repeated request IDs.", re)
        if any(r["status"] == "pending" for r in related):
            self.fail("PENDING_REFUND", "Refund history includes an unsettled refund; refresh payment records.", re)
        for r in related:
            if r["amount_cents"] > payment["amount_cents"]:
                self.fail("REFUND_AMOUNT_CONFLICT", "Refund exceeds captured amount.", (cite("refunds", r),))
        settled = sum(r["amount_cents"] for r in related if r["status"] == "succeeded")
        if settled > payment["amount_cents"]:
            self.fail("REFUND_AMOUNT_CONFLICT", "Successful refund history exceeds capture.", re)
        self.remaining = payment["amount_cents"] - settled
        self.step("reconcile_refund_history", "calculated", re,
                  "Remaining = captured payment minus settled refunds; failed refunds do not reduce balance.")
        if same_request:
            old = same_request[0]
            if old["amount_cents"] != request["amount_cents"]:
                self.fail("REQUEST_ID_CONFLICT", "Existing request ID has a different amount.", (cite("refunds", old),))
            if old["status"] != "succeeded":
                self.fail("REQUEST_RETRY_REVIEW", "Prior attempt did not settle; a human must confirm retry eligibility.",
                          (cite("refunds", old),))
            return "duplicate", "DUPLICATE_REQUEST", "Identical request is already settled. Do not repeat it."
        if request["amount_cents"] > self.remaining:
            self.fail("INSUFFICIENT_REFUND_BALANCE", "Requested amount exceeds verified remaining refundable balance.", re)
        return ("recommend_review", "BALANCE_AVAILABLE",
                "Evidence supports the requested amount. Human must confirm refund policy and approve any action.")

    def span(self, name):
        if self.tracer is None:
            return nullcontext(None)
        # Attributes are deliberately limited to policy metadata, never raw input or customer data.
        return self.tracer.start_as_current_span(name, attributes={"refund.policy": POLICY_VERSION},
                                                record_exception=False, set_status_on_exception=False)

    @staticmethod
    def mark(span, outcome, code=None):
        if span is not None:
            span.set_attribute("refund.outcome", outcome)
            if code:
                span.set_attribute("refund.reason_code", code)

    def run(self):
        with self.span("refund_check.agent") as root:
            try:
                with self.span("refund_check.validate") as span:
                    request, orders, payments, refunds = self.validate()
                    self.mark(span, "passed")
                with self.span("refund_check.lookup_order_payment") as span:
                    _, payment = self.link(request, orders, payments, refunds)
                    self.mark(span, "linked")
                with self.span("refund_check.reconcile_refund_history") as span:
                    decision, code, reason = self.refund_history(request, payment, refunds)
                    self.mark(span, decision, code)
                with self.span("refund_check.human_review_gate") as span:
                    result = self.finish(decision, code, reason)
                    self.mark(span, decision, code)
            except Stop as exc:
                with self.span("refund_check.exception_gate") as span:
                    self.step("exception_gate", "held", exc.evidence, exc.reason)
                    self.mark(span, "held", exc.code)
                with self.span("refund_check.human_review_gate") as span:
                    result = self.finish("abstain", exc.code, exc.reason)
                    self.mark(span, "abstain", exc.code)
            self.mark(root, result["decision"], result["reason_code"])
            if root is not None:
                root.set_attribute("refund.money_moved", False)
                root.set_attribute("refund.evidence_count", len(result["evidence_ids"]))
            return result


def analyze(case: Any, tracer=None) -> dict:
    return ReviewAgent(case, tracer).run()


def _unique_keys(pairs):
    out = {}
    for key, value in pairs:
        if key in out:
            raise ValueError("Duplicate JSON key")
        out[key] = value
    return out


def parse_case_bytes(raw: bytes) -> Any:
    if len(raw) > MAX_BYTES:
        raise ValueError("Input size limit exceeded")
    doc = json.loads(raw.decode("utf-8"), object_pairs_hook=_unique_keys,
                     parse_constant=lambda _: (_ for _ in ()).throw(ValueError("Non-finite value")))
    stack = [(doc, 0)]
    while stack:
        value, depth = stack.pop()
        if depth > 32:
            raise ValueError("Input nesting limit exceeded")
        if type(value) is dict:
            stack.extend((child, depth + 1) for child in value.values())
        elif type(value) is list:
            stack.extend((child, depth + 1) for child in value)
    return doc


def load_case(path: Path) -> Any:
    with path.open("rb") as f:
        return parse_case_bytes(f.read(MAX_BYTES + 1))


def parse_error() -> dict:
    agent = ReviewAgent(None)
    agent.step("parse_input", "held", detail="Malformed, unreadable, oversized, or ambiguous JSON.")
    return agent.finish("abstain", "INVALID_JSON", "Could not safely parse the input.")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("case", type=Path)
    args = parser.parse_args()
    try:
        case = load_case(args.case)
    except (OSError, UnicodeError, ValueError, RecursionError):
        result = parse_error()
    else:
        result = analyze(case)
    print(json.dumps(result, indent=2, ensure_ascii=True))


if __name__ == "__main__":
    main()
