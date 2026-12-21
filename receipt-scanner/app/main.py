from pathlib import Path
import os
import tempfile
from fastapi import FastAPI, File, HTTPException, UploadFile
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles
from pydantic import ValidationError

from app.config import MODEL_NAME
from app.extract import extract_receipt

BASE_DIR = Path(__file__).resolve().parent
STATIC_DIR = BASE_DIR / "static"
ALLOWED_EXTENSIONS = {".jpg", ".jpeg", ".png", ".webp"}
MAX_FILE_BYTES = 10 * 1024 * 1024  # 10 MB

app = FastAPI(title="Receipt Scanner", version="1.0.0")
app.mount("/static", StaticFiles(directory=str(STATIC_DIR)), name="static")


@app.get("/")
def index():
    """Serve the single-page Receipt Scanner workbench."""
    return FileResponse(STATIC_DIR / "index.html")


@app.get("/api/health")
def health():
    """Return service health and active model name."""
    return {"status": "ok", "model": MODEL_NAME}


@app.post("/api/extract")
async def extract_endpoint(file: UploadFile = File(...)):
    """Extract structured receipt data from an uploaded image."""
    filename = file.filename or "receipt.jpg"
    ext = Path(filename).suffix.lower()
    if ext not in ALLOWED_EXTENSIONS:
        raise HTTPException(
            status_code=400,
            detail=f"Unsupported file type '{ext or 'unknown'}'. Upload a JPG, PNG, or WebP image.",
        )

    content = await file.read()
    if not content:
        raise HTTPException(status_code=400, detail="Uploaded file is empty.")
    if len(content) > MAX_FILE_BYTES:
        raise HTTPException(
            status_code=400,
            detail="Image exceeds 10 MB limit. Upload a smaller file.",
        )

    tmp_path = None
    try:
        with tempfile.NamedTemporaryFile(delete=False, suffix=ext) as tmp:
            tmp.write(content)
            tmp_path = tmp.name

        receipt, raw = extract_receipt(tmp_path)
        return {
            "receipt": receipt.model_dump(mode="json"),
            "raw": raw,
        }
    except ValidationError as exc:
        raise HTTPException(
            status_code=422,
            detail=f"Extracted data did not match receipt schema: {exc.errors()}",
        ) from exc
    except Exception as exc:
        raise HTTPException(
            status_code=500,
            detail=f"Extraction failed: {exc}",
        ) from exc
    finally:
        if tmp_path and os.path.exists(tmp_path):
            os.remove(tmp_path)
