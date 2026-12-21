<div align="center">

# GraphCraft — Knowledge Graph Builder

**Turn PDFs, YouTube talks, web pages, and research notes into an interactive knowledge graph you can explore, merge, and query.**

![Python](https://img.shields.io/badge/Python-3.12%2B-3776AB?style=for-the-badge&logo=python&logoColor=white)
![FastAPI](https://img.shields.io/badge/FastAPI-009688?style=for-the-badge&logo=fastapi&logoColor=white)
![Cytoscape.js](https://img.shields.io/badge/Cytoscape.js-Interactive_Graph-5E6AD2?style=for-the-badge)
![Neo4j](https://img.shields.io/badge/Neo4j-Cypher_Export-008CC1?style=for-the-badge&logo=neo4j&logoColor=white)

</div>

---

## Why GraphCraft?

Dense PDFs, 45-minute technical talks, and long documentation pages bury how concepts actually connect. **GraphCraft** extracts key entities and directed relationships using Gemini, lays them out on a hardware-accelerated **Cytoscape.js** canvas, and lets you inspect, trace shortest paths, merge multiple sources, and ask deep questions grounded in the graph.

### Real-World Use Cases
- **Security & Academic Research**: Drop a whitepaper PDF (e.g. HTTP Desync Attacks) and map authors, vulnerabilities, affected servers, and mitigations in seconds.
- **YouTube & Lecture Synthesis**: Paste any YouTube URL to get the entire topic map and structured Q&A without scrubbing through the video.
- **Multi-Source Knowledge Base**: Check **Merge into current graph** to combine a PDF + a YouTube talk + a docs page into one unified graph, then export to **Neo4j**.

---

## Core Capabilities

| Capability | Details |
| --- | --- |
| **Multi-Source Ingestion** | YouTube URLs (zero download), web articles/docs, PDF/TXT/MD files up to **100 MB** (Gemini Files API above 12 MB), or pasted text |
| **Spacious Auto-Fit Layouts** | **Force**, **Hierarchy**, **Concentric**, and **Circle** layouts with overlap avoidance and degree-based hub sizing (`22px`–`44px`) |
| **Light & Dark Studio** | Linear-inspired dark mode and crisp alabaster light mode, persisted in `localStorage`, with matching PNG exports |
| **Graph Intelligence** | **Top Hub Entities**, **Shortest Path Finder** (Dijkstra), **1-Hop Neighborhood Isolation**, live node search, and type filtering |
| **Ask Graph (Multi-Turn Q&A)** | Rich Markdown answers with `8192` token budget + automatic `MAX_TOKENS` continuation and starter chips |
| **4 Export Formats** | High-res **PNG**, **Markdown** report (with Mermaid), **Neo4j Cypher** (`MERGE` script), and **JSON** |

---

## Architecture

```mermaid
flowchart LR
    A["YouTube / Web URL / PDF (<=100 MB) / Text"] --> B["FastAPI Ingestion (/api/build)"]
    B -->|"<= 12 MB or URL"| C["Gemini Inline / File URI"]
    B -->|"> 12 MB PDF"| D["Gemini Files API"]
    C & D --> E["Entity & Edge Extraction + Optional Graph Merge"]
    E --> F["Cytoscape.js Studio + Path Finder + Ask Graph + Cypher/MD/PNG"]
```

---

## Quick Start

```powershell
cd knowledge-graph-builder

# 1. Install dependencies
pip install -r requirements.txt

# 2. Configure API key (.env)
copy .env.example .env
# Set GOOGLE_API_KEY in .env (automatically falls back to ../receipt-scanner/.env if unset)

# 3. Launch the server
python -m uvicorn app.main:app --reload --port 8003
```

Open **http://localhost:8003** in your browser.

---

## API Reference

| Method | Endpoint | Description |
| --- | --- | --- |
| `GET` | `/` | Serves the GraphCraft interactive studio |
| `GET` | `/api/health` | Returns service status and active `MODEL_NAME` |
| `POST` | `/api/build` | Accepts `file` (`.pdf`, `.txt`, `.md`), `url`, or `text` (+ optional `existing_graph` JSON to merge) |
| `POST` | `/api/ask` | Multi-turn Markdown Q&A grounded in `{ question, graph, history }` |
| `POST` | `/api/export/cypher` | Generates a ready-to-run Neo4j Cypher `MERGE` import script |

---

## Project Structure

```text
knowledge-graph-builder/
├── app/
│   ├── config.py          # Loads .env (with fallback to ../receipt-scanner/.env)
│   ├── schemas.py         # GraphNode, GraphEdge, KnowledgeGraph & AskGraphRequest models
│   ├── graph.py           # PDF/YouTube/Web extraction, graph merging, Ask Graph & Cypher export
│   ├── main.py            # FastAPI server & REST endpoints
│   └── static/
│       ├── index.html     # 3-zone Graph Studio + collapsible Summary & Inspector
│       ├── styles.css     # Light/Dark tokens & responsive layout
│       └── app.js         # Cytoscape.js layouts, Path Finder, Hub pills, 1-hop focus & exports
├── tests/
│   └── test_api.py        # 5 unit tests (text/URL build, merge, Ask Graph, Cypher export)
├── .env.example
└── requirements.txt
```

## Testing

```powershell
python -m unittest tests/test_api.py -v
```
