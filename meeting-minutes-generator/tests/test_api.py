import unittest
from unittest.mock import patch
from fastapi.testclient import TestClient

from app.main import app
from app.minutes import _html_to_text, _is_youtube_url
from app.schemas import ActionItem, Flashcard, KeyConcept, MeetingMinutes, QuizQuestion


class MeetingMinutesApiTests(unittest.TestCase):
    def setUp(self):
        self.client = TestClient(app)

    def test_index_serves_html(self):
        resp = self.client.get("/")
        self.assertEqual(resp.status_code, 200)
        self.assertIn("Smart Notes", resp.text)

    def test_health_returns_ok(self):
        resp = self.client.get("/api/health")
        self.assertEqual(resp.status_code, 200)
        self.assertEqual(resp.json()["status"], "ok")

    def test_generate_requires_media_or_transcript(self):
        resp = self.client.post("/api/generate", data={"transcript": "   "})
        self.assertEqual(resp.status_code, 400)

    def test_generate_rejects_unsupported_extension(self):
        resp = self.client.post(
            "/api/generate",
            files={"file": ("notes.pdf", b"fake", "application/pdf")},
        )
        self.assertEqual(resp.status_code, 400)
        self.assertIn("Unsupported file format", resp.json()["detail"])

    @patch("app.main.generate_from_transcript")
    def test_generate_from_transcript_returns_study_notes(self, mock_gen):
        mock_gen.return_value = MeetingMinutes(
            mode="study",
            title="Operating Systems: Virtual Memory",
            summary="Explains paging, page tables, and TLB caching.",
            study_notes="## Paging\n- Splits memory into **fixed-size frames**.",
            key_concepts=[KeyConcept(term="TLB", explanation="Hardware cache for page table entries.")],
            flashcards=[Flashcard(front="What does TLB stand for?", back="Translation Lookaside Buffer")],
            quiz=[
                QuizQuestion(
                    question="What does TLB speed up?",
                    options=["Disk I/O", "Address translation", "Context switching", "Scheduling"],
                    answer="Address translation",
                    explanation="TLB caches recent virtual-to-physical page mappings.",
                )
            ],
            corrections=["tea el bee -> TLB"],
            transcript="Today we cover virtual memory and TLB.",
        )

        resp = self.client.post(
            "/api/generate",
            data={"transcript": "Today we cover virtual memory and tea el bee.", "mode": "study"},
        )
        self.assertEqual(resp.status_code, 200)
        body = resp.json()["minutes"]
        self.assertEqual(body["mode"], "study")
        self.assertEqual(body["key_concepts"][0]["term"], "TLB")
        self.assertEqual(len(body["flashcards"]), 1)
        self.assertEqual(len(body["quiz"]), 1)

    @patch("app.main.generate_from_media")
    def test_generate_from_video_upload_returns_brief(self, mock_gen):
        mock_gen.return_value = MeetingMinutes(
            mode="study",
            title="Lecture 4 Video",
            summary="Covers graph algorithms.",
            action_items=[ActionItem(owner="Student", task="Solve BFS problems", priority="Normal")],
        )

        resp = self.client.post(
            "/api/generate",
            data={"mode": "study"},
            files={"file": ("lecture4.mp4", b"\x00\x00\x00\x18ftypmp42", "video/mp4")},
        )
        self.assertEqual(resp.status_code, 200)
        self.assertEqual(resp.json()["minutes"]["title"], "Lecture 4 Video")

    @patch("app.main.chat_with_minutes")
    def test_chat_endpoint_returns_answer(self, mock_chat):
        mock_chat.return_value = "**TLB** stands for *Translation Lookaside Buffer*."
        resp = self.client.post(
            "/api/chat",
            json={
                "question": "What is TLB?",
                "minutes": {"title": "OS Lecture", "summary": "Covers TLB."},
                "history": [],
            },
        )
        self.assertEqual(resp.status_code, 200)
        self.assertIn("TLB", resp.json()["answer"])

    def test_chat_rejects_empty_question(self):
        resp = self.client.post(
            "/api/chat",
            json={"question": "   ", "minutes": {}},
        )
        self.assertEqual(resp.status_code, 400)

    @patch("app.main.generate_from_url")
    def test_generate_from_url_returns_brief(self, mock_url):
        mock_url.return_value = MeetingMinutes(
            mode="study",
            title="AI Engineer Full Course",
            summary="Covers LLMs, RAG, and Agents.",
        )
        resp = self.client.post(
            "/api/generate",
            data={"url": "https://www.youtube.com/watch?v=dQw4w9WgXcQ", "mode": "study"},
        )
        self.assertEqual(resp.status_code, 200)
        self.assertEqual(resp.json()["minutes"]["title"], "AI Engineer Full Course")

    def test_generate_rejects_invalid_url(self):
        resp = self.client.post(
            "/api/generate",
            data={"url": "not-a-valid-url"},
        )
        self.assertEqual(resp.status_code, 400)

    def test_url_helpers(self):
        self.assertTrue(_is_youtube_url("https://www.youtube.com/watch?v=abc123"))
        self.assertTrue(_is_youtube_url("https://youtu.be/abc123"))
        self.assertFalse(_is_youtube_url("https://example.com/article"))
        self.assertEqual(
            _html_to_text("<html><script>bad()</script><body><h1>Title</h1><p>Hello world</p></body></html>"),
            "Title \nHello world",
        )


if __name__ == "__main__":
    unittest.main()
