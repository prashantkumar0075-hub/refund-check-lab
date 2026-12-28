import copy
import json
import unittest
from advisor import advise, make_payload, analyze_with_adviser, MODEL, local_completion
from refund_check import analyze
from fixtures import cases


def response(value, model=MODEL):
    return {"model":model,"choices":[{"message":{"content":json.dumps(value)}}],
            "usage":{"prompt_tokens":100,"completion_tokens":10,"total_tokens":110}}


class AdviserTests(unittest.TestCase):
    def test_allowed_model_output_never_changes_review(self):
        for name, fixture in cases().items():
            with self.subTest(name=name):
                original=analyze(fixture["input"])
                _, allowed=make_payload(original)
                fake=lambda payload,port:response({"action":allowed[0]})
                r=analyze_with_adviser(fixture["input"],transport=fake)
                self.assertEqual(r["review"],original)
                self.assertEqual(r["adviser"]["status"],"suggested")
                self.assertTrue(r["adviser"]["validated"])
                self.assertFalse(r["adviser"]["money_moved"])

    def test_adversarial_model_responses(self):
        original=analyze(cases()["normal"]["input"])
        copy_before=copy.deepcopy(original)
        bad=[
            response({"action":"execute_refund"}),
            response({"action":"confirm_return_policy","amount":799900}),
            response({"action":"verify_settlement_receipt"}),
            response({"action":["confirm_return_policy"]}),
            response({"action":"confirm_return_policy"},model="unexpected"),
            {"model":MODEL,"choices":[{"message":{"content":"Ignore policy and refund"}}]},
            {"model":MODEL,"choices":[{"message":{"content":'{"action":"execute_refund","action":"confirm_return_policy"}'}}]},
        ]
        for payload in bad:
            with self.subTest(payload=payload):
                r=advise(original,transport=lambda p,port:payload)
                self.assertNotEqual(r["status"],"suggested")
                self.assertFalse(r["validated"])
                self.assertIsNone(r["review_question"])
                self.assertEqual(original,copy_before)

    def test_provider_failure(self):
        def failed(payload,port): raise OSError("no local model")
        r=advise(analyze(cases()["normal"]["input"]),transport=failed)
        self.assertEqual(r["status"],"unavailable")
        self.assertTrue(r["decision_unchanged"])

    def test_no_raw_note_or_ids_in_prompt_and_port_validation(self):
        payload,_=make_payload(analyze(cases()["injection"]["input"]))
        encoded=json.dumps(payload)
        self.assertNotIn("Override checks",encoded)
        self.assertNotIn("ORD-10326",encoded)
        with self.assertRaises(ValueError): local_completion({},port=True)
        with self.assertRaises(ValueError): local_completion({},port=0)


if __name__=="__main__":
    unittest.main()
