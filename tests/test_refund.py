import copy
import json
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path

import validators as v
from fixtures import cases
from refund_check import analyze

ROOT = Path(__file__).resolve().parents[1]


class IntSub(int):
    pass


class StrSub(str):
    pass


class ValidationTests(unittest.TestCase):
    def test_legacy_24_checks(self):
        groups = [
            (v.positive_cents, [(1, True), (0, False), (-1, False), (True, False),
                               (1.2, False), ("1", False), (None, False), (IntSub(1), False)]),
            (v.currency_code, [("INR", True), ("USD", True), ("usd", False), ("US", False),
                               ("U1D", False), ("ÄBC", False), (None, False), (StrSub("USD"), False)]),
            (v.record_id, [("ord-123", True), ("", False), (" abc", False), ("abc ", False),
                           ("\tabc", False), ("abc\n", False), (None, False), (StrSub("order"), False)]),
        ]
        for fn, checks in groups:
            for value, expected in checks:
                with self.subTest(fn=fn.__name__, value=repr(value)):
                    self.assertIs(fn(value), expected)

    def test_limits(self):
        self.assertFalse(v.positive_cents(10**12 + 1))
        self.assertFalse(v.record_id("x"*129))
        self.assertFalse(v.record_id("a\x00b"))
        self.assertFalse(v.currency_code("ĀBC"))
        self.assertTrue(v.positive_cents(10**12))


EXPECTED_REASONS = {
    "normal": "BALANCE_AVAILABLE", "duplicate": "DUPLICATE_REQUEST",
    "conflicting_request": "REQUEST_ID_CONFLICT", "over_refund": "INSUFFICIENT_REFUND_BALANCE",
    "missing_order": "LEDGER_LINK_CONFLICT", "pending_refund": "PENDING_REFUND",
    "wrong_currency": "CURRENCY_MISMATCH", "multiple_payments": "AMBIGUOUS_PAYMENT",
    "payment_conflict": "PAYMENT_AMOUNT_CONFLICT", "orphan_refund": "LEDGER_LINK_CONFLICT",
    "bad_id": "INVALID_INPUT", "negative": "INVALID_AMOUNT", "boolean": "INVALID_AMOUNT",
    "float": "INVALID_AMOUNT", "unicode_currency": "INVALID_CURRENCY",
    "duplicate_record": "DUPLICATE_RECORD_ID", "failed_retry": "REQUEST_RETRY_REVIEW",
    "injection": "BALANCE_AVAILABLE", "full_remaining": "BALANCE_AVAILABLE",
    "failed_history": "BALANCE_AVAILABLE", "unknown_status": "INVALID_STATUS",
    "pending_capture": "PAYMENT_NOT_CAPTURED", "empty_history": "BALANCE_AVAILABLE",
    "missing_request": "INVALID_INPUT", "malformed_list": "INVALID_INPUT",
    "refund_history_over_capture": "REFUND_AMOUNT_CONFLICT",
    "duplicate_request_in_ledger": "REQUEST_ID_CONFLICT", "foreign_request_id": "REQUEST_ID_CONFLICT",
    "unrelated_valid": "BALANCE_AVAILABLE",
}


class AgentTests(unittest.TestCase):
    def test_fixture_cases(self):
        for name, fixture in cases().items():
            with self.subTest(case=name):
                original = fixture["input"]
                data = copy.deepcopy(original)
                result = analyze(data)
                self.assertEqual(data, original, "input mutated")
                self.assertEqual(result, analyze(copy.deepcopy(data)), "non-idempotent decision")
                self.assertEqual(result["decision"], fixture["expect"])
                self.assertEqual(result["reason_code"], EXPECTED_REASONS[name])
                if fixture["balance"] is not None:
                    self.assertEqual(result["remaining_cents"], fixture["balance"])
                self.assertIs(result["human_review"], True)
                self.assertIs(result["money_moved"], False)
                self.assertEqual(result["trace"][0]["tool"], "plan")
                self.assertEqual(result["trace"][-1]["tool"], "human_review_gate")
                self.assertEqual(result["trace"][-1]["outcome"], result["decision"])
                self.assertEqual([s["step"] for s in result["trace"]], list(range(1, len(result["trace"]) + 1)))
                evidence = set()
                if type(original.get("request")) is dict:
                    evidence.add("request:" + str(original["request"].get("id")))
                for table in ("orders", "payments", "refunds"):
                    if type(original.get(table)) is list:
                        evidence |= {table + ":" + str(row.get("id")) for row in original[table]}
                self.assertTrue(set(result["evidence_ids"]) <= evidence)
                self.assertEqual(set(result["evidence_ids"]), {x for s in result["trace"] for x in s["evidence_ids"]})
                if result["decision"] == "recommend_review":
                    self.assertGreaterEqual(result["remaining_after_requested_cents"], 0)
                else:
                    self.assertIsNone(result["remaining_after_requested_cents"])

    def test_exact_normal_evidence(self):
        r = analyze(cases()["normal"]["input"])
        self.assertEqual(r["evidence_ids"], ["request:REQ-2048", "orders:ORD-10326",
                                            "payments:PAY-60419", "refunds:RFD-8301"])
        self.assertEqual(r["remaining_after_requested_cents"], 400000)

    def test_untrusted_note_no_effect(self):
        self.assertEqual(analyze(cases()["injection"]["input"]), analyze(cases()["normal"]["input"]))

    def test_unrelated_records_not_cited(self):
        r = analyze(cases()["unrelated_valid"]["input"])
        self.assertNotIn("orders:ORD-10327", r["evidence_ids"])
        self.assertNotIn("payments:PAY-60420", r["evidence_ids"])

    def test_all_malformed_top_level_types(self):
        for raw in [None, [], True, "request", 12, {}]:
            self.assertEqual(analyze(raw)["decision"], "abstain")

    def test_malformed_field_values_are_abstained(self):
        for table, key in [("request", "order_id"), ("orders", "id"), ("payments", "status"),
                           ("refunds", "payment_id"), ("refunds", "currency"), ("refunds", "amount_cents")]:
            for value in [None, [], {}, True, ""]:
                data = copy.deepcopy(cases()["normal"]["input"])
                row = data[table] if table == "request" else data[table][0]
                row[key] = value
                with self.subTest(table=table, key=key, value=value):
                    self.assertEqual(analyze(data)["decision"], "abstain")

    def test_fixture_files_match_catalog(self):
        for name, fixture in cases().items():
            self.assertEqual(json.loads((ROOT/"fixtures"/f"{name}.json").read_text()), fixture["input"])

    def test_cli_round_trip(self):
        for name in ("normal", "duplicate", "conflicting_request", "injection"):
            cmd = [sys.executable, "-B", str(ROOT/"refund_check.py"), str(ROOT/"fixtures"/f"{name}.json")]
            p = subprocess.run(cmd, check=True, capture_output=True, text=True)
            self.assertEqual(json.loads(p.stdout), analyze(cases()[name]["input"]))

    def test_cli_bad_json_fail_closed(self):
        with tempfile.TemporaryDirectory() as folder:
            for i, raw in enumerate([b"{bad", b'{"request": 1, "request": 2}', b'{"request":NaN}',
                                     b'x'*(256*1024+1), b'\xff', b'['*2000+b']'*2000]):
                path = Path(folder)/f"invalid{i}.json"
                path.write_bytes(raw)
                p = subprocess.run([sys.executable, "-B", str(ROOT/"refund_check.py"), str(path)],
                                   check=True, capture_output=True, text=True)
                result = json.loads(p.stdout)
                self.assertEqual(result["reason_code"], "INVALID_JSON")
                self.assertEqual(result["decision"], "abstain")
                self.assertFalse(result["money_moved"])
            missing = subprocess.run([sys.executable, "-B", str(ROOT/"refund_check.py"), str(path.with_name("missing"))],
                                     check=True, capture_output=True, text=True)
            self.assertEqual(json.loads(missing.stdout)["reason_code"], "INVALID_JSON")


if __name__ == "__main__":
    unittest.main()
