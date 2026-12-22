<div align="center">

# AI Projects Suite

**A collection of practical, full-stack AI applications built with FastAPI, Gemini, and modern interactive web UIs.**

![Python](https://img.shields.io/badge/Python-3.12%2B-3776AB?style=for-the-badge&logo=python&logoColor=white)
![FastAPI](https://img.shields.io/badge/FastAPI-009688?style=for-the-badge&logo=fastapi&logoColor=white)
![React](https://img.shields.io/badge/React_19-20232A?style=for-the-badge&logo=react&logoColor=61DAFB)
![TailwindCSS](https://img.shields.io/badge/Tailwind_CSS_v4-06B6D4?style=for-the-badge&logo=tailwindcss&logoColor=white)
![Gemini](https://img.shields.io/badge/Gemini_2.5_Flash-4285F4?style=for-the-badge&logo=google&logoColor=white)

</div>

---

## Projects

| # | Project | What It Does | Port | Docs |
| --- | --- | --- | --- | --- |
| 1 | **Receipt Scanner** | Snap, drop, or scan receipts with your camera to extract GST, dynamic columns, JSON, and CSV | `8000` | [receipt-scanner/README.md](./receipt-scanner/README.md) |
| 2 | **Smart Notes & Meeting Minutes** | Turn lecture videos (`<=500 MB`), YouTube links, audio, or web pages into study notes, Mermaid diagrams, flashcards, quizzes, MOM, and Q&A | `8001` | [meeting-minutes-generator/README.md](./meeting-minutes-generator/README.md) |
| 3 | **DataChat (Chat With Your Database)** | Ask SQLite, CSV, or PostgreSQL in English or Hinglish to get read-only SQL, KPIs, Chart.js graphs, and a sortable table | `8002` | [chat-with-database/README.md](./chat-with-database/README.md) |
| 4 | **GraphCraft (Knowledge Graph Builder)** | Convert PDFs, YouTube talks, web pages, and text into interactive Cytoscape.js graphs with Path Finder, Ask Graph, and Neo4j Cypher export | `8003` | [knowledge-graph-builder/README.md](./knowledge-graph-builder/README.md) |
| 5 | **LearnLoop (AI Tutor That Remembers You)** | Glassmorphic React + Tailwind CSS adaptive tutor with SQLite memory, self-updating prompt, KaTeX/Mermaid, Flashcard Deck, Study Dashboard, Focus timer, and multimodal inputs | `8004` | [ai-tutor/README.md](./ai-tutor/README.md) |

---

## Suite Architecture

```mermaid
flowchart LR
    ENV["Shared .env (GOOGLE_API_KEY)"] -.-> P1["#1 Receipt Scanner (:8000)"]
    ENV -.-> P2["#2 Smart Notes & MOM (:8001)"]
    ENV -.-> P3["#3 DataChat SQL BI (:8002)"]
    ENV -.-> P4["#4 GraphCraft KG (:8003)"]
    ENV -.-> P5["#5 LearnLoop AI Tutor (:8004)"]
```

- **Unified FastAPI Serving**: Projects `#1–#4` serve zero-build HTML/CSS/JS from `app/static/`, while `#5 LearnLoop` serves its pre-built **React 19 + Tailwind CSS v4** bundle from `app/frontend/dist/`—all running with a single `uvicorn` command.
- **Shared API Key Fallback**: Projects `#2–#5` automatically fall back to `receipt-scanner/.env` if no local `.env` is present.

---

## Quick Run Commands

```powershell
# 1. Receipt Scanner (http://localhost:8000)
cd receipt-scanner; python -m uvicorn app.main:app --reload --port 8000

# 2. Smart Notes & Meeting Minutes (http://localhost:8001)
cd meeting-minutes-generator; python -m uvicorn app.main:app --reload --port 8001

# 3. DataChat (http://localhost:8002)
cd chat-with-database; python -m uvicorn app.main:app --reload --port 8002

# 4. GraphCraft (http://localhost:8003)
cd knowledge-graph-builder; python -m uvicorn app.main:app --reload --port 8003

# 5. LearnLoop AI Tutor (http://localhost:8004)
cd ai-tutor; python -m uvicorn app.main:app --reload --port 8004
```
