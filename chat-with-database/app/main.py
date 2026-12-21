from pathlib import Path
from fastapi import FastAPI, File, HTTPException, UploadFile
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles

from app.config import MODEL_NAME
from app.db import (
    _get_db,
    get_schema,
    init_registry,
    list_databases,
    register_csv_as_sqlite,
    register_postgres,
    register_sqlite_file,
)
from app.nl2sql import answer_database_question
from app.schemas import ConnectRequest, QueryRequest

BASE_DIR = Path(__file__).resolve().parent
STATIC_DIR = BASE_DIR / "static"

init_registry()

app = FastAPI(title="Chat With Your Database", version="1.0.0")
app.mount("/static", StaticFiles(directory=str(STATIC_DIR)), name="static")


@app.get("/")
def index():
    return FileResponse(STATIC_DIR / "index.html")


@app.get("/api/health")
def health():
    return {"status": "ok", "model": MODEL_NAME}


@app.get("/api/databases")
def databases():
    return {"databases": list_databases()}


@app.get("/api/schema/{db_id}")
def schema(db_id: str):
    try:
        return {"db_id": db_id, "tables": get_schema(db_id)}
    except Exception as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


@app.post("/api/connect")
def connect_postgres(req: ConnectRequest):
    try:
        info = register_postgres(req.name, req.connection_url)
        tables = get_schema(info["id"])
        return {"database": info, "tables": tables}
    except Exception as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


@app.post("/api/upload")
async def upload_data(file: UploadFile = File(...)):
    filename = file.filename or "data.csv"
    ext = Path(filename).suffix.lower()
    content = await file.read()
    if not content:
        raise HTTPException(status_code=400, detail="Uploaded file is empty.")

    try:
        if ext == ".csv":
            info = register_csv_as_sqlite(filename, content)
        elif ext in {".db", ".sqlite", ".sqlite3"}:
            info = register_sqlite_file(filename, content)
        else:
            raise HTTPException(
                status_code=400,
                detail="Unsupported file. Upload a .csv, .db, or .sqlite file.",
            )
        tables = get_schema(info["id"])
        return {"database": info, "tables": tables}
    except HTTPException:
        raise
    except Exception as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


@app.post("/api/query")
def query_database(req: QueryRequest):
    q = req.question.strip()
    if not q:
        raise HTTPException(status_code=400, detail="Question cannot be empty.")
    try:
        info = _get_db(req.db_id)
        result = answer_database_question(
            q,
            req.db_id,
            dialect=info["kind"],
            history=req.history,
        )
        return result.model_dump(mode="json")
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    except Exception as exc:
        raise HTTPException(status_code=500, detail=f"Query failed: {exc}") from exc
