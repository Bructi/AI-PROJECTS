import json
from pathlib import Path
from typing import Optional
from fastapi import FastAPI, File, Form, HTTPException, UploadFile
from fastapi.responses import FileResponse, PlainTextResponse
from fastapi.staticfiles import StaticFiles

from app.config import MODEL_NAME
from app.graph import (
    ask_graph,
    build_graph_from_file,
    build_graph_from_text,
    build_graph_from_url,
    merge_graphs,
    to_neo4j_cypher,
)
from app.schemas import AskGraphRequest, CypherExportRequest, KnowledgeGraph

BASE_DIR = Path(__file__).resolve().parent
STATIC_DIR = BASE_DIR / "static"
MAX_FILE_BYTES = 100 * 1024 * 1024

app = FastAPI(title="Knowledge Graph Builder", version="1.0.0")
app.mount("/static", StaticFiles(directory=str(STATIC_DIR)), name="static")


@app.get("/")
def index():
    return FileResponse(STATIC_DIR / "index.html")


@app.get("/api/health")
def health():
    return {"status": "ok", "model": MODEL_NAME}


@app.post("/api/build")
async def build_graph_endpoint(
    file: Optional[UploadFile] = File(default=None),
    url: str = Form(default=""),
    text: str = Form(default=""),
    existing_graph: str = Form(default=""),
):
    try:
        if file is not None and file.filename:
            ext = Path(file.filename).suffix.lower()
            if ext not in {".pdf", ".txt", ".md"}:
                raise HTTPException(status_code=400, detail="Upload a .pdf, .txt, or .md file.")
            content = await file.read()
            if not content:
                raise HTTPException(status_code=400, detail="Uploaded file is empty.")
            if len(content) > MAX_FILE_BYTES:
                raise HTTPException(status_code=400, detail="File exceeds 100 MB limit.")
            mime = "application/pdf" if ext == ".pdf" else "text/plain"
            graph = build_graph_from_file(content, mime, file.filename)
        elif url.strip():
            graph = build_graph_from_url(url.strip())
        elif text.strip():
            graph = build_graph_from_text(text.strip())
        else:
            raise HTTPException(status_code=400, detail="Provide a PDF/text file, a URL, or paste text.")

        if existing_graph.strip():
            base = KnowledgeGraph.model_validate(json.loads(existing_graph))
            graph = merge_graphs(base, graph)

        return {"graph": graph.model_dump(mode="json")}
    except HTTPException:
        raise
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    except Exception as exc:
        raise HTTPException(status_code=500, detail=f"Graph extraction failed: {exc}") from exc


@app.post("/api/ask")
def ask_graph_endpoint(req: AskGraphRequest):
    if not req.question.strip():
        raise HTTPException(status_code=400, detail="Question cannot be empty.")
    try:
        answer = ask_graph(req.question.strip(), req.graph, history=req.history)
        return {"answer": answer}
    except Exception as exc:
        raise HTTPException(status_code=500, detail=f"Graph Q&A failed: {exc}") from exc


@app.post("/api/export/cypher", response_class=PlainTextResponse)
def export_cypher_endpoint(req: CypherExportRequest):
    return to_neo4j_cypher(req.graph)
