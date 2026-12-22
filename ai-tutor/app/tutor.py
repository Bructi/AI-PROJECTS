import base64
from html.parser import HTMLParser
import json
import re
import time
from urllib.parse import urlparse
import httpx

from app.config import GOOGLE_API_KEY, MODEL_NAME
from app.memory import (
    append_message,
    create_session,
    get_history,
    get_profile,
    save_profile,
    update_session_title,
)
from app.schemas import LearnerProfile

RETRY_STATUSES = {429, 502, 503, 504}
INLINE_LIMIT_BYTES = 12 * 1024 * 1024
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
            t = data.strip()
            if t:
                self._chunks.append(t + " ")


def _html_to_text(html: str) -> str:
    parser = _TextExtractor()
    parser.feed(html)
    return re.sub(r"\n{3,}", "\n\n", "".join(parser._chunks)).strip()


def _is_youtube_url(url: str) -> bool:
    host = urlparse(url).netloc.split(":")[0]
    return bool(YOUTUBE_HOST_RE.match(host))


def _repair_latex(text: str) -> str:
    """Restore LaTeX commands whose backslashes were consumed as JSON control chars."""
    if not text:
        return ""
    # Restore \r, \f, \t, \b when followed by LaTeX command letters
    text = re.sub(r"\r(?=[a-zA-Z])", r"\\r", text)
    text = re.sub(r"\f(?=[a-zA-Z])", r"\\f", text)
    text = re.sub(r"\t(?=(?:imes|ext|heta|au|an|o|riangle|ilde|op|frac))", r"\\t", text)
    text = re.sub(r"\x08(?=(?:eta|inom|ar|old|f|egin|oxed|ig))", r"\\b", text)

    # Inside $...$ or $$...$$, restore \n before LaTeX commands like \neq, \nabla, \nu, \not
    def _fix_math_block(m: re.Match) -> str:
        inner = m.group(0)
        return re.sub(
            r"\n(?=(?:eq|abla|u|ot|atural|i|parallel|mid|leq|geq|subset|exists|ewline))",
            r"\\n",
            inner,
        )

    return re.sub(r"\$\$[\s\S]*?\$\$|\$[^$]{1,400}?\$", _fix_math_block, text)


def _parse_json(raw: str) -> dict:
    """Parse model JSON output resiliently, handling control chars and code fences."""
    cleaned = raw.strip()
    if cleaned.startswith("```"):
        parts = cleaned.split("```")
        if len(parts) >= 2:
            cleaned = parts[1]
            if cleaned.startswith("json"):
                cleaned = cleaned[4:]
            cleaned = cleaned.strip()

    for candidate in (cleaned,):
        try:
            return json.loads(candidate, strict=False)
        except json.JSONDecodeError:
            pass

    start = cleaned.find("{")
    end = cleaned.rfind("}")
    if start != -1 and end > start:
        snippet = cleaned[start : end + 1]
        try:
            return json.loads(snippet, strict=False)
        except json.JSONDecodeError:
            # Strip non-whitespace ASCII control chars that break json.loads
            sanitized = re.sub(r"[\x00-\x08\x0b\x0c\x0e-\x1f]", "", snippet)
            try:
                return json.loads(sanitized, strict=False)
            except json.JSONDecodeError:
                pass

    # Safe fallback so the user always gets the answer instead of a 500 error
    return {"reply": cleaned, "flashcards": [], "quiz": [], "mermaid_diagram": "", "memory_updates": {}}


def _upload_to_gemini_files(file_bytes: bytes, mime_type: str, display_name: str) -> tuple[str, str]:
    init_url = "https://generativelanguage.googleapis.com/upload/v1beta/files"
    headers = {
        "x-goog-api-key": GOOGLE_API_KEY,
        "X-Goog-Upload-Protocol": "resumable",
        "X-Goog-Upload-Command": "start",
        "X-Goog-Upload-Header-Content-Length": str(len(file_bytes)),
        "X-Goog-Upload-Header-Content-Type": mime_type,
        "Content-Type": "application/json",
    }
    with httpx.Client(timeout=240.0) as client:
        start_resp = client.post(init_url, headers=headers, json={"file": {"display_name": display_name}})
        start_resp.raise_for_status()
        upload_url = start_resp.headers["X-Goog-Upload-URL"]
        up_resp = client.post(
            upload_url,
            headers={
                "Content-Length": str(len(file_bytes)),
                "X-Goog-Upload-Offset": "0",
                "X-Goog-Upload-Command": "upload, finalize",
            },
            content=file_bytes,
        )
        up_resp.raise_for_status()
        info = up_resp.json().get("file", {})
        uri, name = info["uri"], info["name"]
        for _ in range(45):
            if info.get("state") == "ACTIVE":
                return uri, name
            if info.get("state") == "FAILED":
                raise RuntimeError("Gemini failed to process the uploaded file.")
            time.sleep(2)
            st = client.get(f"https://generativelanguage.googleapis.com/v1beta/{name}", headers={"x-goog-api-key": GOOGLE_API_KEY})
            st.raise_for_status()
            info = st.json()
    raise RuntimeError("Timed out waiting for uploaded file to become active.")


def _delete_gemini_file(name: str) -> None:
    try:
        with httpx.Client(timeout=15.0) as client:
            client.delete(
                f"https://generativelanguage.googleapis.com/v1beta/{name}",
                headers={"x-goog-api-key": GOOGLE_API_KEY},
            )
    except Exception:
        pass


def _call_gemini(contents: list[dict], system_instruction: str = "") -> dict:
    if not GOOGLE_API_KEY:
        raise RuntimeError("GOOGLE_API_KEY is not configured in .env.")

    url = f"https://generativelanguage.googleapis.com/v1beta/models/{MODEL_NAME}:generateContent"
    headers = {"x-goog-api-key": GOOGLE_API_KEY}
    payload: dict = {
        "contents": contents,
        "generationConfig": {
            "temperature": 0.3,
            "maxOutputTokens": 8192,
            "responseMimeType": "application/json",
        },
    }
    if system_instruction:
        payload["systemInstruction"] = {"parts": [{"text": system_instruction}]}

    last_err = None
    with httpx.Client(timeout=150.0) as client:
        for attempt in range(3):
            try:
                resp = client.post(url, headers=headers, json=payload)
                if resp.status_code in RETRY_STATUSES and attempt < 2:
                    time.sleep(2 * (attempt + 1))
                    continue
                resp.raise_for_status()
                text = resp.json()["candidates"][0]["content"]["parts"][0]["text"]
                return _parse_json(text)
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


def _apply_memory_updates(profile: LearnerProfile, updates: dict) -> tuple[LearnerProfile, str]:
    notes: list[str] = []

    new_style = str(updates.get("learning_style") or "").strip()
    if new_style and new_style != profile.learning_style:
        profile.learning_style = new_style
        notes.append("Updated learning style")

    for s in updates.get("add_strengths") or []:
        s_clean = str(s).strip()
        if s_clean and s_clean not in profile.strengths:
            profile.strengths.append(s_clean)
            if s_clean in profile.struggles:
                profile.struggles.remove(s_clean)
            notes.append(f"+Strength: {s_clean}")

    for st in updates.get("add_struggles") or []:
        st_clean = str(st).strip()
        if st_clean and st_clean not in profile.struggles:
            profile.struggles.append(st_clean)
            notes.append(f"Focus area: {st_clean}")

    mastery_updates = updates.get("topic_mastery")
    if isinstance(mastery_updates, dict):
        for topic, score in mastery_updates.items():
            try:
                val = max(0, min(100, int(score)))
                t_clean = str(topic).strip()
                if t_clean:
                    profile.mastery[t_clean] = val
                    notes.append(f"{t_clean}: {val}%")
            except (TypeError, ValueError):
                continue

    new_prompt = str(updates.get("updated_system_prompt") or "").strip()
    if new_prompt and new_prompt != profile.system_prompt:
        profile.system_prompt = new_prompt
        notes.append("Self-updated tutor prompt")

    save_profile(profile)
    return profile, " · ".join(notes)


def _prepare_media_parts(
    user_message: str,
    file_bytes: bytes | None = None,
    mime_type: str = "",
    filename: str = "",
    url: str = "",
) -> tuple[list[dict], str, str | None]:
    """Build Gemini parts for text + optional image/PDF/YouTube/webpage attachment."""
    parts: list[dict] = []
    display_label = user_message
    uploaded_name = None

    if file_bytes and mime_type:
        if mime_type.startswith("text/"):
            txt = file_bytes.decode("utf-8", errors="replace")[:80_000]
            parts.append({"text": f"Attached study file ({filename}):\n{txt}"})
        elif len(file_bytes) <= INLINE_LIMIT_BYTES:
            parts.append({"inline_data": {"mime_type": mime_type, "data": base64.b64encode(file_bytes).decode()}})
        else:
            uri, uploaded_name = _upload_to_gemini_files(file_bytes, mime_type, filename or "study-file")
            parts.append({"file_data": {"mime_type": mime_type, "file_uri": uri}})
        display_label = f"[Attached: {filename}] {user_message}".strip()

    if url.strip():
        clean_url = url.strip()
        if _is_youtube_url(clean_url):
            parts.append({"file_data": {"file_uri": clean_url}})
        else:
            with httpx.Client(timeout=45.0, follow_redirects=True) as client:
                resp = client.get(clean_url, headers={"User-Agent": "Mozilla/5.0 (compatible; LearnLoopTutor/1.0)"})
                resp.raise_for_status()
                ctype = resp.headers.get("content-type", "").split(";")[0].strip().lower()
                if ctype == "application/pdf":
                    if len(resp.content) <= INLINE_LIMIT_BYTES:
                        parts.append({"inline_data": {"mime_type": "application/pdf", "data": base64.b64encode(resp.content).decode()}})
                    else:
                        uri, uploaded_name = _upload_to_gemini_files(resp.content, "application/pdf", "remote.pdf")
                        parts.append({"file_data": {"mime_type": "application/pdf", "file_uri": uri}})
                else:
                    text = resp.text
                    if "html" in ctype or "<html" in text[:500].lower():
                        text = _html_to_text(text)
                    parts.append({"text": f"Reference webpage ({clean_url}):\n{text[:80_000]}"})
        display_label = f"[Link: {clean_url}] {user_message}".strip()

    parts.append({"text": user_message})
    return parts, display_label, uploaded_name


def tutor_reply(
    learner_id: str,
    user_message: str,
    session_id: str | None = None,
    file_bytes: bytes | None = None,
    mime_type: str = "",
    filename: str = "",
    url: str = "",
) -> dict:
    profile = get_profile(learner_id)
    if not session_id:
        title_seed = user_message or filename or url or "Study session"
        sess = create_session(learner_id, title=title_seed[:48])
        session_id = sess["id"]

    history = get_history(learner_id, session_id=session_id, limit=16)
    if len(history) == 0:
        title_seed = user_message or filename or url or "Study session"
        update_session_title(session_id, title_seed[:48])

    system_instruction = f"""You are an adaptive AI Tutor that remembers how this specific learner learns and continuously refines your own teaching prompt.

LEARNER MEMORY PROFILE:
- Name: {profile.name}
- Goal: {profile.goal}
- Preferred learning style: {profile.learning_style}
- Strengths: {json.dumps(profile.strengths)}
- Struggles / Focus areas: {json.dumps(profile.struggles)}
- Topic mastery (0-100): {json.dumps(profile.mastery)}

YOUR CURRENT SELF-TUNED SYSTEM PROMPT:
{profile.system_prompt}

Instructions:
1. Always stay grounded in the ongoing conversation. If the learner sends a short follow-up without repeating the topic, ALWAYS apply it directly to the topic from the preceding turns.
2. You can read attached homework/whiteboard photos, PDFs, YouTube videos, and web articles—teach them clearly using the learner's preferred style.
3. Respond in rich, clear Markdown (and KaTeX `$...$` / `$$...$$` for math). Match their language if they ask in Hinglish/Hindi/English. In JSON strings, ALWAYS double-escape LaTeX backslashes (e.g. `\\\\frac`, `\\\\rightarrow`, `\\\\times`, `\\\\sqrt`, `\\\\neq`) so they survive JSON parsing.
4. When helpful (or when asked for flashcards / quiz / concept map), include:
   - `flashcards`: 3-6 {{"front": "...", "back": "..."}} cards
   - `quiz`: 2-4 multiple-choice questions {{"question": "...", "options": ["A","B","C","D"], "answer": "exact option", "explanation": "..."}}
   - `mermaid_diagram`: valid `flowchart TD` or `flowchart LR` with quoted labels like `A["Label"]` (use plain text or Unicode symbols like `≈`, `→`, `×` instead of `$...$` LaTeX inside Mermaid labels)
5. Update `memory_updates` ONLY when there is genuine new signal. If you learned a better way to teach them, rewrite `updated_system_prompt` concisely (2-4 sentences).

Return ONLY a valid JSON object:
{{
  "reply": "Your full Markdown tutor response",
  "flashcards": [],
  "quiz": [],
  "mermaid_diagram": "",
  "memory_updates": {{
    "learning_style": "",
    "add_strengths": [],
    "add_struggles": [],
    "topic_mastery": {{}},
    "updated_system_prompt": ""
  }}
}}"""

    contents: list[dict] = []
    for m in history:
        role = "model" if m["role"] == "assistant" else "user"
        contents.append({"role": role, "parts": [{"text": m["content"]}]})

    uploaded_name = None
    try:
        user_parts, display_label, uploaded_name = _prepare_media_parts(
            user_message, file_bytes=file_bytes, mime_type=mime_type, filename=filename, url=url
        )
        contents.append({"role": "user", "parts": user_parts})
        result = _call_gemini(contents, system_instruction=system_instruction)
    finally:
        if uploaded_name:
            _delete_gemini_file(uploaded_name)

    reply_text = _repair_latex(str(result.get("reply") or "").strip()) or "Let's break that down together—what part felt trickiest?"
    flashcards = [
        {"front": _repair_latex(str(fc.get("front", ""))), "back": _repair_latex(str(fc.get("back", "")))}
        for fc in (result.get("flashcards") or [])
        if isinstance(fc, dict) and fc.get("front") and fc.get("back")
    ]
    quiz = [
        {
            "question": _repair_latex(str(q.get("question", ""))),
            "options": [_repair_latex(str(o)) for o in (q.get("options") or [])],
            "answer": _repair_latex(str(q.get("answer", ""))),
            "explanation": _repair_latex(str(q.get("explanation", ""))),
        }
        for q in (result.get("quiz") or [])
        if isinstance(q, dict) and q.get("question") and isinstance(q.get("options"), list)
    ]
    mermaid_diagram = str(result.get("mermaid_diagram") or "").strip()
    updates = result.get("memory_updates") if isinstance(result.get("memory_updates"), dict) else {}

    updated_profile, memory_note = _apply_memory_updates(profile, updates)
    extras = {"flashcards": flashcards, "quiz": quiz, "mermaid_diagram": mermaid_diagram}
    append_message(learner_id, "user", display_label, session_id=session_id)
    append_message(learner_id, "assistant", reply_text, memory_note=memory_note, session_id=session_id, extras=extras)

    return {
        "session_id": session_id,
        "reply": reply_text,
        "flashcards": flashcards,
        "quiz": quiz,
        "mermaid_diagram": mermaid_diagram,
        "memory_note": memory_note,
        "profile": updated_profile.model_dump(),
    }
