"""Optional Gemini explanations. The agents' findings are always computed deterministically; Gemini only rewrites them
as plain-English text. It is given aggregated facts only (no student names or contact details). If no API key is set, or a
call fails, the built-in template text is kept and the run still succeeds."""
import json
import logging
import urllib.error
import urllib.request

log = logging.getLogger("edusynapse.llm")
PRIORITY_ORDER = {"HIGH": 0, "MEDIUM": 1, "LOW": 2}


class Explainer:
    def __init__(self, api_key="", model="gemini-2.0-flash", max_items=8, timeout=20):
        self.api_key, self.model, self.max_items, self.timeout = api_key, model, max_items, timeout

    @property
    def enabled(self):
        return bool(self.api_key)

    def _generate(self, prompt):
        return self._post({"contents": [{"parts": [{"text": prompt}]}], "generationConfig": {"temperature": 0.3, "maxOutputTokens": 400}})

    def chat(self, system, history, question):
        """Multi-turn answer bound by a system instruction. history: [{role: user|assistant, text}]. Raises on any failure (caller falls back)."""
        contents = [{"role": "user" if t["role"] == "user" else "model", "parts": [{"text": t["text"]}]} for t in history]
        contents.append({"role": "user", "parts": [{"text": question}]})
        text = self._post({"systemInstruction": {"parts": [{"text": system}]}, "contents": contents,
                           "generationConfig": {"temperature": 0.2, "maxOutputTokens": 600}})
        if not text:
            raise ValueError("empty answer")
        return text[:1500]

    def _post(self, body):
        url = f"https://generativelanguage.googleapis.com/v1beta/models/{self.model}:generateContent"
        req = urllib.request.Request(url, data=json.dumps(body).encode("utf-8"), method="POST",
                                     headers={"Content-Type": "application/json", "x-goog-api-key": self.api_key})
        with urllib.request.urlopen(req, timeout=self.timeout) as resp:
            data = json.load(resp)
        return data["candidates"][0]["content"]["parts"][0]["text"].strip()

    def explain(self, recs):
        """Adds a short AI-written explanation to the most important recommendations. Returns True if any call succeeded."""
        if not self.enabled:
            return False
        used = False
        for r in sorted(recs, key=lambda r: PRIORITY_ORDER.get(r["priority"], 9))[: self.max_items]:
            prompt = ("You help the head office of an education franchise. Using ONLY the facts below, write two short, plain-English "
                      "sentences: why this needs attention, and the single most useful next step. Do not invent numbers.\n"
                      f"Type: {r['recommendationType']}\nPriority: {r['priority']}\nFacts: {json.dumps(r['evidence'], default=str)}")
            try:
                text = self._generate(prompt)[:700]
                if text:
                    r["details"] = f"{text}\n\nAnalysis: {r['details']}"
                    used = True
            except (urllib.error.URLError, KeyError, IndexError, ValueError, TimeoutError) as e:
                log.warning("Gemini explanation skipped: %s", e)
        return used
