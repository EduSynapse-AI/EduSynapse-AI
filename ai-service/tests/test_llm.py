import unittest
import urllib.error
from unittest import mock

from app.llm import Explainer


def rec(priority, details="base"):
    return {"recommendationType": "STUDENT_SUPPORT", "priority": priority, "evidence": {"riskScore": 70}, "details": details}


class ExplainerTests(unittest.TestCase):
    def test_disabled_without_key(self):
        recs = [rec("HIGH")]
        self.assertFalse(Explainer("").explain(recs))
        self.assertEqual(recs[0]["details"], "base")

    def test_success_prepends_text_and_keeps_analysis(self):
        e = Explainer("k", max_items=1)
        recs = [rec("MEDIUM", "m"), rec("HIGH", "h")]
        with mock.patch.object(e, "_generate", return_value="Needs help soon.") as g:
            self.assertTrue(e.explain(recs))
        self.assertEqual(g.call_count, 1)                      # capped by max_items
        high = next(r for r in recs if r["priority"] == "HIGH")  # HIGH goes first
        self.assertTrue(high["details"].startswith("Needs help soon."))
        self.assertIn("Analysis: h", high["details"])
        self.assertEqual(next(r for r in recs if r["priority"] == "MEDIUM")["details"], "m")

    def test_failure_keeps_template_text(self):
        e = Explainer("k")
        recs = [rec("HIGH")]
        with mock.patch.object(e, "_generate", side_effect=urllib.error.URLError("boom")):
            self.assertFalse(e.explain(recs))
        self.assertEqual(recs[0]["details"], "base")

    def test_prompt_has_no_personal_fields(self):
        e = Explainer("k")
        seen = []
        with mock.patch.object(e, "_generate", side_effect=lambda p: seen.append(p) or "ok"):
            e.explain([rec("HIGH")])
        self.assertIn("riskScore", seen[0])
        self.assertNotIn("name", seen[0].lower().replace("evidence", ""))


if __name__ == "__main__":
    unittest.main()


class ChatTests(unittest.TestCase):
    def test_chat_builds_roles_and_system_instruction(self):
        e = Explainer("k")
        seen = {}
        def fake_post(body):
            seen.update(body); return "  Hello there.  "
        with mock.patch.object(e, "_post", side_effect=fake_post):
            out = e.chat("SYSTEM", [{"role": "user", "text": "hi"}, {"role": "assistant", "text": "hello"}], "how many students?")
        self.assertEqual(out, "  Hello there.  ")
        self.assertEqual(seen["systemInstruction"]["parts"][0]["text"], "SYSTEM")
        self.assertEqual([c["role"] for c in seen["contents"]], ["user", "model", "user"])
        self.assertEqual(seen["contents"][-1]["parts"][0]["text"], "how many students?")

    def test_chat_rejects_empty_answer(self):
        e = Explainer("k")
        with mock.patch.object(e, "_post", return_value=""):
            with self.assertRaises(ValueError):
                e.chat("S", [], "q")

    def test_chat_answer_is_length_capped(self):
        e = Explainer("k")
        with mock.patch.object(e, "_post", return_value="x" * 5000):
            self.assertEqual(len(e.chat("S", [], "q")), 1500)
