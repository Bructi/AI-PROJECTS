import base64
from html.parser import HTMLParser
import json
import re
import time
from urllib.parse import urlparse
import httpx

from app.config import GOOGLE_API_KEY, MODEL_NAME
from app.schemas import AskHistoryTurn, GraphEdge, GraphNode, KnowledgeGraph

RETRY_STATUSES = {429, 502, 503, 504}
INLINE_LIMIT_BYTES = 12 * 1024 * 1024
YOUTUBE_HOST_RE = re.compile(r"^(?:www\.|m\.)?(?:youtube\.com|youtu\.be)$", re.IGNORECASE)

PROMPT = """Extract a clean, rich Knowledge Graph from this content (PDF, YouTube video, webpage, or text).
Return ONLY a valid JSON object with these keys:
- title: concise title for the knowledge graph
- summary: 2-3 sentence summary of the main subject
- nodes: array of 10 to 30 key entities:
  { "id": "snake_case_unique_id", "label": "Display Name", "type": "Concept|Technology|Person|Organization|Event|Location|Document", "description": "1-2 sentence explanation from the source" }
- edges: array of meaningful directed relationships connecting node IDs:
  { "source": "source_node_id", "target": "target_node_id", "relation": "UPPER_SNAKE_CASE_VERB", "weight": 1.0 }

Rules:
- Every `source` and `target` in `edges` MUST exist in `nodes`.
- Keep node labels concise (1-4 words) and relations clear (e.g. USES, CREATED_BY, DEPENDS_ON, PART_OF, ENABLES, COMPARED_TO).
- Avoid isolated nodes when possible."""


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


def _post_gemini(parts: list[dict], json_mode: bool = True) -> str:
    if not GOOGLE_API_KEY:
        raise RuntimeError("GOOGLE_API_KEY is not configured in .env.")

    url = f"https://generativelanguage.googleapis.com/v1beta/models/{MODEL_NAME}:generateContent"
    headers = {"x-goog-api-key": GOOGLE_API_KEY}
    gen_config: dict = {"temperature": 0.1, "maxOutputTokens": 8192}
    if json_mode:
        gen_config["responseMimeType"] = "application/json"

    payload = {"contents": [{"role": "user", "parts": parts}], "generationConfig": gen_config}
    last_err = None
    with httpx.Client(timeout=180.0) as client:
        for attempt in range(3):
            try:
                resp = client.post(url, headers=headers, json=payload)
                if resp.status_code in RETRY_STATUSES and attempt < 2:
                    time.sleep(2 * (attempt + 1))
                    continue
                resp.raise_for_status()
                candidate = resp.json()["candidates"][0]
                text = candidate["content"]["parts"][0]["text"]
                if not json_mode and candidate.get("finishReason") == "MAX_TOKENS":
                    cont_payload = {
                        "contents": [
                            {"role": "user", "parts": parts},
                            {"role": "model", "parts": [{"text": text}]},
                            {"role": "user", "parts": [{"text": "Continue exactly from where you stopped and finish cleanly."}]},
                        ],
                        "generationConfig": gen_config,
                    }
                    cont_resp = client.post(url, headers=headers, json=cont_payload)
                    if cont_resp.is_success:
                        text += cont_resp.json()["candidates"][0]["content"]["parts"][0]["text"]
                return text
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


def _sanitize_graph(data: dict) -> KnowledgeGraph:
    raw_nodes = data.get("nodes") if isinstance(data.get("nodes"), list) else []
    nodes: list[GraphNode] = []
    seen_ids: set[str] = set()
    for n in raw_nodes:
        if not isinstance(n, dict) or not n.get("id") or not n.get("label"):
            continue
        nid = str(n["id"]).strip()
        if nid in seen_ids:
            continue
        seen_ids.add(nid)
        nodes.append(
            GraphNode(
                id=nid,
                label=str(n["label"]).strip(),
                type=str(n.get("type") or "Concept").strip(),
                description=str(n.get("description") or "").strip(),
            )
        )

    raw_edges = data.get("edges") if isinstance(data.get("edges"), list) else []
    edges: list[GraphEdge] = []
    seen_edges: set[tuple[str, str, str]] = set()
    for e in raw_edges:
        if not isinstance(e, dict):
            continue
        src = str(e.get("source") or "").strip()
        tgt = str(e.get("target") or "").strip()
        rel = str(e.get("relation") or "RELATED_TO").strip()
        if src in seen_ids and tgt in seen_ids and src != tgt:
            key = (src, tgt, rel)
            if key not in seen_edges:
                seen_edges.add(key)
                edges.append(GraphEdge(source=src, target=tgt, relation=rel, weight=float(e.get("weight") or 1.0)))

    return KnowledgeGraph(
        title=str(data.get("title") or "Knowledge Graph").strip(),
        summary=str(data.get("summary") or "").strip(),
        nodes=nodes,
        edges=edges,
    )


def merge_graphs(base: KnowledgeGraph, incoming: KnowledgeGraph) -> KnowledgeGraph:
    nodes_by_id = {n.id: n for n in base.nodes}
    for n in incoming.nodes:
        if n.id not in nodes_by_id:
            nodes_by_id[n.id] = n
        elif not nodes_by_id[n.id].description and n.description:
            nodes_by_id[n.id].description = n.description

    seen_edges = {(e.source, e.target, e.relation) for e in base.edges}
    merged_edges = list(base.edges)
    for e in incoming.edges:
        if e.source in nodes_by_id and e.target in nodes_by_id:
            key = (e.source, e.target, e.relation)
            if key not in seen_edges:
                seen_edges.add(key)
                merged_edges.append(e)

    return KnowledgeGraph(
        title=base.title or incoming.title,
        summary=f"{base.summary}\n\n{incoming.summary}".strip() if base.summary else incoming.summary,
        nodes=list(nodes_by_id.values()),
        edges=merged_edges,
    )


def build_graph_from_text(text: str) -> KnowledgeGraph:
    raw = _post_gemini([{"text": f"{PROMPT}\n\nSource text:\n{text[:120_000]}"}], json_mode=True)
    return _sanitize_graph(_parse_json(raw))


def build_graph_from_file(file_bytes: bytes, mime_type: str, filename: str) -> KnowledgeGraph:
    if mime_type.startswith("text/") or filename.lower().endswith((".txt", ".md")):
        return build_graph_from_text(file_bytes.decode("utf-8", errors="replace"))

    uploaded_name = None
    try:
        if len(file_bytes) <= INLINE_LIMIT_BYTES:
            part = {"inline_data": {"mime_type": mime_type, "data": base64.b64encode(file_bytes).decode()}}
        else:
            uri, uploaded_name = _upload_to_gemini_files(file_bytes, mime_type, filename)
            part = {"file_data": {"mime_type": mime_type, "file_uri": uri}}
        raw = _post_gemini([{"text": PROMPT}, part], json_mode=True)
        return _sanitize_graph(_parse_json(raw))
    finally:
        if uploaded_name:
            _delete_gemini_file(uploaded_name)


def build_graph_from_url(url: str) -> KnowledgeGraph:
    clean = url.strip()
    parsed = urlparse(clean)
    if parsed.scheme not in {"http", "https"} or not parsed.netloc:
        raise ValueError("Enter a valid http:// or https:// URL.")

    if _is_youtube_url(clean):
        raw = _post_gemini([{"text": PROMPT}, {"file_data": {"file_uri": clean}}], json_mode=True)
        return _sanitize_graph(_parse_json(raw))

    with httpx.Client(timeout=60.0, follow_redirects=True) as client:
        resp = client.get(clean, headers={"User-Agent": "Mozilla/5.0 (compatible; KnowledgeGraphBot/1.0)"})
        resp.raise_for_status()
        ctype = resp.headers.get("content-type", "").split(";")[0].strip().lower()
        if ctype == "application/pdf":
            return build_graph_from_file(resp.content, "application/pdf", "remote.pdf")
        text = resp.text
        if "html" in ctype or "<html" in text[:500].lower():
            text = _html_to_text(text)
        if not text.strip():
            raise ValueError("Could not extract readable text from that URL.")
        return build_graph_from_text(text)


def ask_graph(question: str, graph: KnowledgeGraph, history: list[AskHistoryTurn] | None = None) -> str:
    graph_json = graph.model_dump_json()
    history_block = ""
    if history:
        turns = "\n".join(
            f"{t.role.upper()}: {t.content}" for t in history[-6:] if t.content.strip()
        )
        if turns:
            history_block = f"\nConversation so far:\n{turns}\n"

    prompt = (
        "You are a thorough, insightful knowledge-graph research assistant.\n"
        "Using the Knowledge Graph below (title, summary, nodes, descriptions, and directed edges), "
        "provide a comprehensive, well-structured Markdown answer.\n"
        "Include:\n"
        "- A clear direct answer / overview\n"
        "- Relevant entities (bolded) and how they connect (relationships/flows)\n"
        "- Bullet points or short sections for readability when covering multiple concepts\n"
        "- Key takeaways or implications grounded in the graph\n"
        "Do not give one-line stub answers unless the question is strictly yes/no; be detailed, clear, and engaging.\n\n"
        f"Knowledge Graph:\n{graph_json}\n"
        f"{history_block}\n"
        f"Question: {question}"
    )
    return _post_gemini([{"text": prompt}], json_mode=False).strip()


def to_neo4j_cypher(graph: KnowledgeGraph) -> str:
    lines = ["// Neo4j Cypher import script"]
    for n in graph.nodes:
        safe_label = re.sub(r"[^A-Za-z0-9_]", "", n.type) or "Entity"
        nid = n.id.replace("'", "\\'")
        lbl = n.label.replace("'", "\\'")
        desc = n.description.replace("'", "\\'")
        lines.append(
            f"MERGE (n_{n.id}:{safe_label} {{id: '{nid}'}}) "
            f"SET n_{n.id}.label = '{lbl}', n_{n.id}.description = '{desc}';"
        )
    for e in graph.edges:
        rel = re.sub(r"[^A-Za-z0-9_]", "_", e.relation.upper()) or "RELATED_TO"
        src = e.source.replace("'", "\\'")
        tgt = e.target.replace("'", "\\'")
        lines.append(
            f"MATCH (a {{id: '{src}'}}), (b {{id: '{tgt}'}}) "
            f"MERGE (a)-[:{rel} {{weight: {e.weight}}}]->(b);"
        )
    return "\n".join(lines)
