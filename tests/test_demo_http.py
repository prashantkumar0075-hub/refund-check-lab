import http.client
import json
import threading
import unittest
from http.server import ThreadingHTTPServer

from demo import Handler
from fixtures import cases


class DemoHTTPTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.server = ThreadingHTTPServer(("127.0.0.1", 0), Handler)
        cls.port = cls.server.server_port
        cls.thread = threading.Thread(target=cls.server.serve_forever, daemon=True)
        cls.thread.start()

    @classmethod
    def tearDownClass(cls):
        cls.server.shutdown()
        cls.server.server_close()
        cls.thread.join()

    def request(self, method, path, body=None, headers=None):
        conn = http.client.HTTPConnection("127.0.0.1", self.port, timeout=5)
        try:
            conn.request(method, path, body, headers or {})
            response = conn.getresponse()
            return response.status, dict(response.getheaders()), response.read()
        finally:
            conn.close()

    def test_static_and_case_catalog(self):
        code, headers, body = self.request("GET", "/")
        self.assertEqual(code, 200)
        self.assertIn(b"Refund Check Lab", body)
        self.assertIn("frame-ancestors 'none'", headers["Content-Security-Policy"])
        code, _, body = self.request("GET", "/api/cases")
        self.assertEqual(code, 200)
        self.assertEqual(len(json.loads(body)["cases"]), 29)
        self.assertEqual(self.request("GET", "/../refund_check.py")[0], 404)

    def test_all_real_cases_over_http(self):
        for name, fixture in cases().items():
            with self.subTest(name=name):
                code, _, body = self.request("POST", "/api/analyze", json.dumps(fixture["input"]),
                                             {"Content-Type":"application/json"})
                result=json.loads(body)
                self.assertEqual(code, 200)
                self.assertEqual(result["decision"], fixture["expect"])
                self.assertTrue(result["human_review"])
                self.assertFalse(result["money_moved"])

    def test_bad_json_and_origin(self):
        code, _, body = self.request("POST", "/api/analyze", "{bad", {"Content-Type":"application/json"})
        self.assertEqual(code, 400)
        self.assertEqual(json.loads(body)["decision"], "abstain")
        self.assertEqual(self.request("GET", "/", headers={"Host":"malicious.test"})[0], 403)
        self.assertEqual(self.request("POST", "/api/analyze", "{}", {"Content-Type":"application/json",
                                                   "Origin":"https://malicious.test"})[0], 403)


if __name__ == "__main__":
    unittest.main()
