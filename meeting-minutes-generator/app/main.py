from pathlib import Path
from typing import Optional
from fastapi import FastAPI, File, Form, HTTPException, UploadFile
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles
from pydantic import ValidationError

from app.config import MODEL_NAME
from app.minutes import MIME_BY_EXT, chat_with_minutes, generate_from_media, generate_from_transcript, generate_from_url
from app.schemas import ChatRequest
from app.schemas import ChatRequest

BASE_DIR = Path(__file__).resolve().parent
STATIC_DIR = BASE_DIR / "static"
MAX_MEDIA_BYTES = 500 * 1024 * 1024  # 500 MB (uses Gemini Files API above 12 MB)

app = FastAPI(title="Smart Video & Meeting Notes", version="2.0.0")
app.mount("/static", StaticFiles(directory=str(STATIC_DIR)), name="static")


@app.get("/")
def index():
    """Serve the Smart Notes & Meeting Minutes UI."""
    return FileResponse(STATIC_DIR / "index.html")


@app.get("/api/health")
def health():
    """Return service health and active model name."""
    return {"status": "ok", "model": MODEL_NAME}


@app.post("/api/generate")
async def generate_endpoint(
    file: Optional[UploadFile] = File(default=None),
    url: str = Form(default=""),
    transcript: str = Form(default=""),
    context: str = Form(default=""),
    mode: str = Form(default="auto"),
):
    """Generate smart study notes or meeting minutes from media, URL, or transcript."""
    if file is not None and file.filename:
        ext = Path(file.filename).suffix.lower()
        mime_type = MIME_BY_EXT.get(ext) or file.content_type
        is_supported_mime = mime_type and (mime_type.startswith("audio/") or mime_type.startswith("video/"))
        if ext not in MIME_BY_EXT and not is_supported_mime:
            raise HTTPException(
                status_code=400,
                detail=f"Unsupported file format '{ext or 'unknown'}'. Upload MP4, MKV, MOV, WebM, MP3, WAV, or M4A.",
            )

        media_bytes = await file.read()
        if not media_bytes:
            raise HTTPException(status_code=400, detail="Uploaded file is empty.")
        if len(media_bytes) > MAX_MEDIA_BYTES:
            raise HTTPException(status_code=400, detail="File exceeds 500 MB limit.")

        try:
            brief = generate_from_media(
                media_bytes,
                mime_type or "video/mp4",
                context=context,
                mode=mode,
                filename=file.filename,
            )
            return {"minutes": brief.model_dump(mode="json")}
        except ValidationError as exc:
            raise HTTPException(status_code=422, detail=f"Invalid output structure: {exc.errors()}") from exc
        except Exception as exc:
            raise HTTPException(status_code=500, detail=f"Generation failed: {exc}") from exc

    clean_url = url.strip()
    if clean_url:
        try:
            brief = generate_from_url(clean_url, context=context, mode=mode)
            return {"minutes": brief.model_dump(mode="json")}
        except ValueError as exc:
            raise HTTPException(status_code=400, detail=str(exc)) from exc
        except ValidationError as exc:
            raise HTTPException(status_code=422, detail=f"Invalid output structure: {exc.errors()}") from exc
        except Exception as exc:
            raise HTTPException(status_code=500, detail=f"URL extraction failed: {exc}") from exc

    clean_transcript = transcript.strip()
    if not clean_transcript:
        raise HTTPException(
            status_code=400,
            detail="Provide a video/audio file, a URL, or paste a transcript.",
        )

    try:
        brief = generate_from_transcript(clean_transcript, context=context, mode=mode)
        return {"minutes": brief.model_dump(mode="json")}
    except ValidationError as exc:
        raise HTTPException(status_code=422, detail=f"Invalid output structure: {exc.errors()}") from exc
    except Exception as exc:
        raise HTTPException(status_code=500, detail=f"Generation failed: {exc}") from exc


@app.post("/api/chat")
async def chat_endpoint(req: ChatRequest):
    """Answer follow-up questions grounded in the generated notes and transcript."""
    question = req.question.strip()
    if not question:
        raise HTTPException(status_code=400, detail="Question cannot be empty.")
    try:
        answer = chat_with_minutes(question, req.minutes, req.history)
        return {"answer": answer}
    except Exception as exc:
        raise HTTPException(status_code=500, detail=f"Chat failed: {exc}") from exc
