from pathlib import Path
from typing import Optional
from fastapi import FastAPI, File, Form, HTTPException, UploadFile
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles

from app.config import MODEL_NAME
from app.memory import (
    clear_history,
    create_profile,
    create_session,
    delete_profile,
    delete_session,
    get_history,
    get_profile,
    init_db,
    list_profiles,
    list_sessions,
    save_profile,
)
from app.schemas import ChatRequest, CreateLearnerRequest, CreateSessionRequest, ProfileUpdateRequest
from app.tutor import tutor_reply

BASE_DIR = Path(__file__).resolve().parent
FRONTEND_DIST_DIR = BASE_DIR / "frontend" / "dist"
ASSETS_DIR = FRONTEND_DIST_DIR / "assets"

init_db()

app = FastAPI(title="AI Tutor That Remembers You", version="1.0.0")
if ASSETS_DIR.exists():
    app.mount("/assets", StaticFiles(directory=str(ASSETS_DIR)), name="assets")


@app.get("/")
def index():
    return FileResponse(FRONTEND_DIST_DIR / "index.html")


@app.get("/camp-bg.jpg")
def camp_bg():
    return FileResponse(FRONTEND_DIST_DIR / "camp-bg.jpg")


@app.get("/api/health")
def health():
    return {"status": "ok", "model": MODEL_NAME}


@app.get("/api/learners")
def learners():
    return {"learners": list_profiles()}


@app.post("/api/learners")
def new_learner(req: CreateLearnerRequest):
    if not req.name.strip():
        raise HTTPException(status_code=400, detail="Learner name is required.")
    profile = create_profile(req.name, req.goal)
    return {"profile": profile.model_dump()}


@app.get("/api/profile/{learner_id}")
def profile_detail(learner_id: str, session_id: str = ""):
    try:
        profile = get_profile(learner_id)
        sessions = list_sessions(learner_id)
        active_sid = session_id or (sessions[0]["id"] if sessions else "")
        history = get_history(learner_id, session_id=active_sid) if active_sid else []
        return {
            "profile": profile.model_dump(),
            "sessions": sessions,
            "active_session_id": active_sid,
            "history": history,
        }
    except ValueError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc


@app.post("/api/sessions")
def new_session(req: CreateSessionRequest):
    return {"session": create_session(req.learner_id, req.title)}


@app.delete("/api/sessions/{session_id}")
def remove_session(session_id: str):
    delete_session(session_id)
    return {"status": "deleted"}


@app.patch("/api/profile/{learner_id}")
def update_profile_endpoint(learner_id: str, req: ProfileUpdateRequest):
    try:
        profile = get_profile(learner_id)
        if req.name is not None and req.name.strip():
            profile.name = req.name.strip()
        if req.goal is not None:
            profile.goal = req.goal.strip()
        if req.learning_style is not None and req.learning_style.strip():
            profile.learning_style = req.learning_style.strip()
        if req.system_prompt is not None and req.system_prompt.strip():
            profile.system_prompt = req.system_prompt.strip()
        save_profile(profile)
        return {"profile": profile.model_dump()}
    except ValueError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc


@app.post("/api/chat")
def chat_endpoint(req: ChatRequest):
    msg = req.message.strip()
    if not msg:
        raise HTTPException(status_code=400, detail="Message cannot be empty.")
    try:
        return tutor_reply(req.learner_id, msg, session_id=req.session_id)
    except ValueError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc
    except Exception as exc:
        raise HTTPException(status_code=500, detail=f"Tutor error: {exc}") from exc


@app.post("/api/chat-media")
async def chat_media_endpoint(
    learner_id: str = Form(default="default"),
    session_id: str = Form(default=""),
    message: str = Form(default=""),
    url: str = Form(default=""),
    file: Optional[UploadFile] = File(default=None),
):
    file_bytes = None
    mime_type = ""
    filename = ""
    if file is not None and file.filename:
        ext = Path(file.filename).suffix.lower()
        allowed = {
            ".jpg": "image/jpeg",
            ".jpeg": "image/jpeg",
            ".png": "image/png",
            ".webp": "image/webp",
            ".pdf": "application/pdf",
            ".txt": "text/plain",
            ".md": "text/markdown",
        }
        if ext not in allowed:
            raise HTTPException(status_code=400, detail="Upload JPG, PNG, WebP, PDF, TXT, or MD.")
        file_bytes = await file.read()
        mime_type = allowed[ext]
        filename = file.filename

    clean_msg = message.strip() or "Explain this and teach me the key concepts."
    if not file_bytes and not url.strip() and not message.strip():
        raise HTTPException(status_code=400, detail="Provide a message, file, or URL.")

    try:
        return tutor_reply(
            learner_id,
            clean_msg,
            session_id=session_id or None,
            file_bytes=file_bytes,
            mime_type=mime_type,
            filename=filename,
            url=url.strip(),
        )
    except ValueError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc
    except Exception as exc:
        raise HTTPException(status_code=500, detail=f"Tutor error: {exc}") from exc


@app.delete("/api/history/{learner_id}")
def reset_history(learner_id: str):
    clear_history(learner_id)
    return {"status": "cleared"}


@app.delete("/api/profile/{learner_id}")
def remove_profile(learner_id: str):
    try:
        delete_profile(learner_id)
        return {"status": "deleted"}
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
