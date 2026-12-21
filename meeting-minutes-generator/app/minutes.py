import base64
from html.parser import HTMLParser
import json
import re
import time
from urllib.parse import urlparse
import httpx
from app.config import GOOGLE_API_KEY, MODEL_NAME
from app.schemas import ChatMessage, SmartBrief

YOUTUBE_HOST_RE = re.compile(r"^(?:www\.|m\.)?(?:youtube\.com|youtu\.be)$", re.IGNORECASE)


class _TextExtractor(HTMLParser):
    def __init__(self):
        super().__init__()
        self._skip = False
        self._chunks: list[str] = []

    def handle_starttag(self, tag, attrs):
        if tag in {"script", "style", "noscript", "svg"}:
            self._skip = True

    def handle_endtag(self, tag):
        if tag in {"script", "style", "noscript", "svg"}:
            self._skip = False
        elif tag in {"p", "div", "li", "h1", "h2", "h3", "h4", "br", "tr"}:
            self._chunks.append("\n")

    def handle_data(self, data):
        if not self._skip:
            text = data.strip()
            if text:
                self._chunks.append(text + " ")


def _html_to_text(html: str) -> str:
    parser = _TextExtractor()
    parser.feed(html)
    raw = "".join(parser._chunks)
    return re.sub(r"\n{3,}", "\n\n", raw).strip()


def _is_youtube_url(url: str) -> bool:
    host = urlparse(url).netloc.split(":")[0]
    return bool(YOUTUBE_HOST_RE.match(host))

MIME_BY_EXT = {
    ".mp3": "audio/mp3",
    ".wav": "audio/wav",
    ".m4a": "audio/mp4",
    ".ogg": "audio/ogg",
    ".webm": "audio/webm",
    ".aac": "audio/aac",
    ".flac": "audio/flac",
    ".mp4": "video/mp4",
    ".mkv": "video/x-matroska",
    ".mov": "video/quicktime",
    ".avi": "video/x-msvideo",
}

INLINE_LIMIT_BYTES = 12 * 1024 * 1024  # 12 MB; larger files use Gemini Files API

BASE_INSTRUCTIONS = """First, watch/listen to or read the ENTIRE content to deeply understand the subject matter, domain, and structure.
Second, use Google Search when needed to verify exact real-world spellings of technical terms, libraries, GitHub repos, or proper nouns that sound ambiguous. Record only actual fixes of terms from the input in `corrections` (empty array if none).
Third, return ONLY a valid JSON object (no extra commentary) with these keys:
- mode: "study" or "meeting"
- title: concise, accurate title
- date: date if mentioned, else null
- attendees: array of speakers/participants mentioned (empty array if none)
- summary: 2-4 sentence executive overview
- study_notes: comprehensive, well-structured Markdown notes covering every important detail, explanation, example, formula, or step (use headings, bullet points, and bold terms)
- key_concepts: array of {term, explanation} for core concepts, definitions, or tools covered
- key_decisions: array of decisions or key takeaways
- action_items: array of {owner, task, due_date, priority} (empty array if none)
- discussion_points: array of main sections/topics covered
- open_questions: array of unresolved questions or follow-ups (empty array if none)
- flashcards: array of 4-8 {front, back} study flashcards testing key ideas from the content
- quiz: array of 3-5 multiple-choice questions {question, options (4 choices), answer (exact matching option string), explanation}
- mermaid_diagram: valid Mermaid `flowchart TD` (or `flowchart LR`) visualizing the core concepts or flow. Always quote node labels like `A["Label"]`.
- corrections: array of strings noting verified term corrections made from the input
- transcript: clean, readable, context-corrected transcript"""

MODE_GUIDANCE = {
    "study": "Focus heavily on `study_notes` (thorough, exam-ready Markdown), `key_concepts`, `flashcards`, `quiz`, and a concept-map `mermaid_diagram` so the user can master the entire lecture without rewatching.",
    "meeting": "Focus on `summary`, `key_decisions`, `action_items`, `discussion_points`, `open_questions`, and a workflow/decision `mermaid_diagram` (still include brief `study_notes` or `flashcards` only if helpful).",
    "auto": "Automatically detect if this is a lecture/tutorial/video or a meeting. If it is a lecture, tutorial, or informational video, prioritize comprehensive `study_notes`, `key_concepts`, `flashcards`, `quiz`, and a concept-map `mermaid_diagram`. If it is a meeting, prioritize `key_decisions`, `action_items`, and `discussion_points`.",
}

RETRY_STATUSES = {429, 502, 503, 504}


def _parse_json(raw: str) -> dict:
    raw = raw.strip()
    if raw.startswith("```"):
        raw = raw.split("```")[1]
        if raw.startswith("json"):
            raw = raw[4:]
        raw = raw.strip()
    try:
        return json.loads(raw)
    except json.JSONDecodeError:
        start = raw.find("{")
        end = raw.rfind("}")
        if start != -1 and end > start:
            return json.loads(raw[start : end + 1])
        raise


def _clean(data: dict, fallback_transcript: str = "", mode: str = "auto") -> dict:
    if not isinstance(data, dict):
        return {}
    for list_key in (
        "attendees",
        "key_concepts",
        "key_decisions",
        "action_items",
        "discussion_points",
        "open_questions",
        "flashcards",
        "quiz",
        "corrections",
    ):
        if not isinstance(data.get(list_key), list):
            data[list_key] = []
    if not data.get("mode"):
        data["mode"] = mode
    if not data.get("title"):
        data["title"] = "Smart Notes"
    for str_key in ("summary", "study_notes", "mermaid_diagram"):
        if not isinstance(data.get(str_key), str):
            data[str_key] = ""
    if not data.get("transcript"):
        data["transcript"] = fallback_transcript
    return data


def _upload_to_gemini_files(media_bytes: bytes, mime_type: str, display_name: str = "media") -> tuple[str, str]:
    """Upload large audio/video (>12 MB) via Gemini Files API and wait until ACTIVE."""
    init_url = "https://generativelanguage.googleapis.com/upload/v1beta/files"
    headers = {
        "x-goog-api-key": GOOGLE_API_KEY,
        "X-Goog-Upload-Protocol": "resumable",
        "X-Goog-Upload-Command": "start",
        "X-Goog-Upload-Header-Content-Length": str(len(media_bytes)),
        "X-Goog-Upload-Header-Content-Type": mime_type,
        "Content-Type": "application/json",
    }
    with httpx.Client(timeout=300.0) as client:
        start_resp = client.post(init_url, headers=headers, json={"file": {"display_name": display_name}})
        start_resp.raise_for_status()
        upload_url = start_resp.headers["X-Goog-Upload-URL"]

        up_headers = {
            "Content-Length": str(len(media_bytes)),
            "X-Goog-Upload-Offset": "0",
            "X-Goog-Upload-Command": "upload, finalize",
        }
        up_resp = client.post(upload_url, headers=up_headers, content=media_bytes)
        up_resp.raise_for_status()
        file_info = up_resp.json().get("file", {})
        file_uri = file_info["uri"]
        file_name = file_info["name"]

        for _ in range(60):
            if file_info.get("state") == "ACTIVE":
                return file_uri, file_name
            if file_info.get("state") == "FAILED":
                raise RuntimeError("Gemini failed to process the uploaded video/audio file.")
            time.sleep(2)
            status_resp = client.get(
                f"https://generativelanguage.googleapis.com/v1beta/{file_name}",
                headers={"x-goog-api-key": GOOGLE_API_KEY},
            )
            status_resp.raise_for_status()
            file_info = status_resp.json()

    raise RuntimeError("Timed out waiting for uploaded video/audio to become active.")


def _delete_gemini_file(file_name: str) -> None:
    try:
        with httpx.Client(timeout=15.0) as client:
            client.delete(
                f"https://generativelanguage.googleapis.com/v1beta/{file_name}",
                headers={"x-goog-api-key": GOOGLE_API_KEY},
            )
    except Exception:
        pass


def _post_gemini_raw(parts: list[dict], use_search: bool = True, json_mode: bool = True) -> str:
    url = f"https://generativelanguage.googleapis.com/v1beta/models/{MODEL_NAME}:generateContent"
    headers = {"x-goog-api-key": GOOGLE_API_KEY}
    gen_config: dict = {"temperature": 0.1}
    payload: dict = {
        "contents": [{"role": "user", "parts": parts}],
        "generationConfig": gen_config,
    }
    if use_search:
        payload["tools"] = [{"google_search": {}}]
    elif json_mode:
        gen_config["responseMimeType"] = "application/json"

    last_err = None
    with httpx.Client(timeout=240.0) as client:
        for attempt in range(3):
            try:
                resp = client.post(url, headers=headers, json=payload)
                if resp.status_code in RETRY_STATUSES and attempt < 2:
                    time.sleep(2 * (attempt + 1))
                    continue
                resp.raise_for_status()
                body = resp.json()
                return body["candidates"][0]["content"]["parts"][0]["text"]
            except httpx.HTTPStatusError as exc:
                status = exc.response.status_code
                try:
                    msg = exc.response.json().get("error", {}).get("message", "")
                except Exception:
                    msg = exc.response.reason_phrase
                last_err = RuntimeError(f"Gemini API returned HTTP {status}: {msg or 'Service unavailable'}")
                if status in RETRY_STATUSES and attempt < 2:
                    time.sleep(2 * (attempt + 1))
                    continue
                raise last_err from exc
            except httpx.RequestError as exc:
                last_err = RuntimeError(f"Network error contacting Gemini API: {exc.__class__.__name__}")
                if attempt < 2:
                    time.sleep(2 * (attempt + 1))
                    continue
                raise last_err from exc

    raise last_err or RuntimeError("Gemini API request failed.")


def _call_gemini(parts: list[dict]) -> dict:
    if not GOOGLE_API_KEY:
        raise RuntimeError("GOOGLE_API_KEY is not configured in .env.")
    try:
        return _parse_json(_post_gemini_raw(parts, use_search=True, json_mode=True))
    except Exception:
        return _parse_json(_post_gemini_raw(parts, use_search=False, json_mode=True))


def _build_prompt(mode: str, context: str) -> str:
    guidance = MODE_GUIDANCE.get(mode, MODE_GUIDANCE["auto"])
    prompt = f"{BASE_INSTRUCTIONS}\n\nMode guidance ({mode}): {guidance}"
    if context.strip():
        prompt += f"\n\nAdditional user context: {context.strip()}"
    return prompt


def generate_from_media(
    media_bytes: bytes,
    mime_type: str,
    context: str = "",
    mode: str = "auto",
    filename: str = "media",
) -> SmartBrief:
    prompt = _build_prompt(mode, context)
    uploaded_name = None
    try:
        if len(media_bytes) <= INLINE_LIMIT_BYTES:
            b64 = base64.b64encode(media_bytes).decode()
            media_part = {"inline_data": {"mime_type": mime_type, "data": b64}}
        else:
            file_uri, uploaded_name = _upload_to_gemini_files(media_bytes, mime_type, display_name=filename)
            media_part = {"file_data": {"mime_type": mime_type, "file_uri": file_uri}}

        data = _clean(_call_gemini([{"text": prompt}, media_part]), mode=mode)
        return SmartBrief.model_validate(data)
    finally:
        if uploaded_name:
            _delete_gemini_file(uploaded_name)


# Backward-compatible alias
def generate_from_audio(audio_bytes: bytes, mime_type: str, context: str = "", mode: str = "auto") -> SmartBrief:
    return generate_from_media(audio_bytes, mime_type, context=context, mode=mode)


def generate_from_transcript(transcript_text: str, context: str = "", mode: str = "auto") -> SmartBrief:
    prompt = f"{_build_prompt(mode, context)}\n\nContent / transcript:\n{transcript_text}"
    data = _clean(_call_gemini([{"text": prompt}]), fallback_transcript=transcript_text, mode=mode)
    return SmartBrief.model_validate(data)


def generate_from_url(url: str, context: str = "", mode: str = "auto") -> SmartBrief:
    parsed = urlparse(url.strip())
    if parsed.scheme not in {"http", "https"} or not parsed.netloc:
        raise ValueError("Enter a valid http:// or https:// URL.")

    clean_url = url.strip()
    if _is_youtube_url(clean_url):
        prompt = _build_prompt(mode, context)
        parts = [
            {"text": prompt},
            {"file_data": {"file_uri": clean_url}},
        ]
        data = _clean(_call_gemini(parts), mode=mode)
        return SmartBrief.model_validate(data)

    headers = {"User-Agent": "Mozilla/5.0 (compatible; SmartNotesBot/1.0)"}
    with httpx.Client(timeout=60.0, follow_redirects=True) as client:
        resp = client.get(clean_url, headers=headers)
        resp.raise_for_status()
        content_type = resp.headers.get("content-type", "").split(";")[0].strip().lower()
        content_bytes = resp.content

    if content_type.startswith("video/") or content_type.startswith("audio/"):
        return generate_from_media(
            content_bytes,
            content_type,
            context=context,
            mode=mode,
            filename=parsed.path.rsplit("/", 1)[-1] or "remote-media",
        )

    text = resp.text
    if "html" in content_type or "<html" in text[:500].lower():
        text = _html_to_text(text)

    if not text.strip():
        raise ValueError("Could not extract readable text or media from that URL.")

    # Cap extremely large web pages so prompt stays within model limits
    return generate_from_transcript(text[:120_000], context=context, mode=mode)


def chat_with_minutes(question: str, minutes: dict, history: list[ChatMessage]) -> str:
    if not GOOGLE_API_KEY:
        raise RuntimeError("GOOGLE_API_KEY is not configured in .env.")

    history_text = "\n".join(
        f"{m.role.upper()}: {m.content}" for m in history[-8:] if m.content.strip()
    )
    context_json = json.dumps(minutes, ensure_ascii=False)
    prompt = (
        "You are a helpful study and meeting assistant answering questions about the provided content.\n"
        "Answer clearly in clean Markdown using ONLY the provided notes and transcript. "
        "If something is not in the content, say so.\n\n"
        f"Content data:\n{context_json}\n\n"
    )
    if history_text:
        prompt += f"Conversation so far:\n{history_text}\n\n"
    prompt += f"User question: {question}"

    return _post_gemini_raw([{"text": prompt}], use_search=False, json_mode=False).strip()
