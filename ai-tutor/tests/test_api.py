from pathlib import Path
import tempfile
import unittest
from unittest.mock import patch
from fastapi.testclient import TestClient

import app.memory as memory_mod
from app.main import app
from app.tutor import _parse_json


class AiTutorTests(unittest.TestCase):
    def setUp(self):
        self._tmp = tempfile.TemporaryDirectory()
        self._orig_db = memory_mod.DB_PATH
        memory_mod.DB_PATH = Path(self._tmp.name) / "test_tutor.db"
        memory_mod.init_db()
        self.client = TestClient(app)

    def tearDown(self):
        memory_mod.DB_PATH = self._orig_db
        self._tmp.cleanup()

    def test_index_and_health(self):
        resp = self.client.get("/")
        self.assertEqual(resp.status_code, 200)
        self.assertIn("LearnLoop", resp.text)

        health = self.client.get("/api/health")
        self.assertEqual(health.status_code, 200)
        self.assertEqual(health.json()["status"], "ok")

    def test_create_update_and_delete_learner_profile(self):
        res = self.client.post("/api/learners", json={"name": "Riya", "goal": "Ace Algorithms"})
        self.assertEqual(res.status_code, 200)
        lid = res.json()["profile"]["id"]

        upd = self.client.patch(
            f"/api/profile/{lid}",
            json={"system_prompt": "Always use short bullet points and Python snippets."},
        )
        self.assertEqual(upd.status_code, 200)
        self.assertIn("Python snippets", upd.json()["profile"]["system_prompt"])

        deleted = self.client.delete(f"/api/profile/{lid}")
        self.assertEqual(deleted.status_code, 200)

    def test_create_and_delete_study_session(self):
        sess = self.client.post("/api/sessions", json={"learner_id": "default", "title": "Calculus Prep"})
        self.assertEqual(sess.status_code, 200)
        sid = sess.json()["session"]["id"]

        profile_res = self.client.get(f"/api/profile/default?session_id={sid}")
        self.assertEqual(profile_res.status_code, 200)
        self.assertEqual(profile_res.json()["active_session_id"], sid)

        del_res = self.client.delete(f"/api/sessions/{sid}")
        self.assertEqual(del_res.status_code, 200)

    @patch("app.tutor._call_gemini")
    def test_chat_media_accepts_image_and_returns_flashcards_and_mermaid(self, mock_gemini):
        mock_gemini.return_value = {
            "reply": "Here is how **Derivatives** work from your photo.",
            "flashcards": [{"front": "Derivative of x^2?", "back": "2x"}],
            "mermaid_diagram": "flowchart LR\n  A[\"Function\"] --> B[\"Derivative\"]",
            "memory_updates": {"topic_mastery": {"Calculus": 75}},
        }
        resp = self.client.post(
            "/api/chat-media",
            data={"learner_id": "default", "message": "Solve this problem"},
            files={"file": ("problem.png", b"\x89PNG\r\n\x1a\nfake", "image/png")},
        )
        self.assertEqual(resp.status_code, 200)
        data = resp.json()
        self.assertEqual(len(data["flashcards"]), 1)
        self.assertIn("flowchart", data["mermaid_diagram"])

    @patch("app.tutor._call_gemini")
    def test_chat_updates_memory_and_self_prompt(self, mock_gemini):
        mock_gemini.return_value = {
            "reply": "Think of the **Chain Rule** like nested Russian dolls.",
            "memory_updates": {
                "learning_style": "Visual analogies with quick 1-question checks",
                "add_strengths": ["Basic Derivatives"],
                "add_struggles": ["Chain Rule"],
                "topic_mastery": {"Calculus": 65},
                "updated_system_prompt": "Lead with everyday analogies and keep math steps under 4 lines.",
            },
        }
        resp = self.client.post(
            "/api/chat",
            json={"learner_id": "default", "message": "I keep mixing up the chain rule."},
        )
        self.assertEqual(resp.status_code, 200)
        data = resp.json()
        self.assertIn("Chain Rule", data["reply"])
        self.assertIn("Self-updated tutor prompt", data["memory_note"])
        self.assertEqual(data["profile"]["mastery"]["Calculus"], 65)
        self.assertIn("everyday analogies", data["profile"]["system_prompt"])

        # Verify history persists in SQLite when reloaded via GET /api/profile
        sid = data["session_id"]
        reloaded = self.client.get(f"/api/profile/default?session_id={sid}")
        self.assertEqual(reloaded.status_code, 200)
        hist = reloaded.json()["history"]
        self.assertEqual(len(hist), 2)
        self.assertEqual(hist[0]["role"], "user")
        self.assertEqual(hist[1]["role"], "assistant")


if __name__ == "__main__":
    unittest.main()
