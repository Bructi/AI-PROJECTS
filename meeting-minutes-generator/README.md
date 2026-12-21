<div align="center">

# Smart Notes & Meeting Minutes

**Turn downloaded lecture videos, YouTube links, audio recordings, live mic sessions, or web articles into structured study packs, meeting minutes, Mermaid diagrams, flashcards, quizzes, and interactive Q&A.**

![Python](https://img.shields.io/badge/Python-3.12%2B-3776AB?style=for-the-badge&logo=python&logoColor=white)
![FastAPI](https://img.shields.io/badge/FastAPI-009688?style=for-the-badge&logo=fastapi&logoColor=white)
![Gemini](https://img.shields.io/badge/Gemini_Multimodal-0F766E?style=for-the-badge&logo=google&logoColor=white)
![Docker](https://img.shields.io/badge/Docker-Ready-2496ED?style=for-the-badge&logo=docker&logoColor=white)

</div>

---

## Why Smart Notes & Meeting Minutes?

Whether you're studying a 90-minute lecture video or reviewing a team sync, raw recordings take too long to rewatch and standard transcripts miss technical names. This app adapts automatically to **Study Mode** or **Meeting Mode**, verifies technical terms via **Google Search Grounding**, renders **Mermaid diagrams**, and lets you **chat with the content**.

### Real-World Use Cases
- **Ace Your Lectures**: Paste a YouTube course link or drop a downloaded `.mp4` (up to 500 MB) to get structured Markdown study notes, key concepts, interactive click-to-flip flashcards, and a multiple-choice quiz.
- **Team Meetings & Standups**: Upload audio or record live from your mic to get an executive summary, key decisions, an action-items table (`Owner`, `Task`, `Due`, `Priority`), and open questions.
- **Web Articles & Docs**: Paste any article or documentation URL to turn it into a concise study brief and concept map.

---

## Core Capabilities

| Capability | Details |
| --- | --- |
| **4 Input Modes** | **Video / Audio** (up to **500 MB** via Gemini Files API), **Link / URL** (YouTube direct URI, media URLs, or web pages), **Record mic**, and **Transcript** |
| **3 Output Styles** | **Smart Auto**, **Lecture & Study Pack** (Notes, Concepts, Flashcards, Quiz), and **Meeting Minutes** (Decisions, Action Items) |
| **Google Search Grounding** | Verifies real-world names of tools, libraries, and GitHub repos, logging fixes under **Context corrections** |
| **Visuals & Interactive Study** | Renders **Mermaid** flowcharts as SVGs, renders Markdown cleanly (`marked` + `DOMPurify`), plus interactive flashcards & quiz |
| **Ask AI Chat** | Multi-turn Markdown Q&A grounded in the generated brief and transcript |
| **Exports & Docker** | **Copy Markdown**, **Download `.md`**, **JSON**, and a ready-to-run `Dockerfile` |

---

## Architecture

```mermaid
flowchart LR
    A["Video / Audio / URL / Mic / Text"] --> B{"Source Router"}
    B -->|"<= 12 MB"| C["Inline Base64"]
    B -->|"> 12 MB"| D["Gemini Files API"]
    B -->|"YouTube / Web URL"| E["Direct URI or HTML Text"]
    C & D & E --> F["Gemini + Google Search Grounding"]
    F --> G["SmartBrief (Notes, Mermaid, Flashcards, Quiz, MOM) + Ask AI"]
```

---

## Quick Start

```powershell
cd meeting-minutes-generator

# 1. Install dependencies
pip install -r requirements.txt

# 2. Configure .env
copy .env.example .env
# Set GOOGLE_API_KEY in .env (falls back to ../receipt-scanner/.env if unset)

# 3. Start the server
python -m uvicorn app.main:app --reload --port 8001
```

Open **http://localhost:8001** in your browser.

### Docker

```powershell
docker build -t smart-notes .
docker run -p 8001:8001 --env-file .env smart-notes
```

---

## API Reference

| Method | Endpoint | Description |
| --- | --- | --- |
| `GET` | `/` | Serves the Smart Notes & Meeting Minutes UI |
| `GET` | `/api/health` | Returns service status and active `MODEL_NAME` |
| `POST` | `/api/generate` | Accepts `file`, `url`, or `transcript` (+ `mode`, `context`) and returns `{ minutes }` |
| `POST` | `/api/chat` | Multi-turn Markdown Q&A grounded in `{ question, minutes, history }` |

---

## Project Structure

```text
meeting-minutes-generator/
├── app/
│   ├── config.py          # Loads .env (with fallback to ../receipt-scanner/.env)
│   ├── schemas.py         # SmartBrief, ActionItem, KeyConcept, Flashcard & QuizQuestion
│   ├── minutes.py         # Gemini Files API, YouTube/URL extraction, Search grounding & Chat
│   ├── main.py            # FastAPI server (/api/health, /api/generate, /api/chat)
│   └── static/
│       ├── index.html     # 4-tab input + Notes/Ask AI workspace (Mermaid, Marked, DOMPurify)
│       ├── styles.css     # Responsive editorial styling
│       └── app.js         # Media preview, mic recorder, interactive quiz/flashcards & chat
├── tests/
│   └── test_api.py        # 11 unit tests (media, URL, study notes, chat, HTML parser)
├── Dockerfile             # Container image on port 8001
├── .env.example
└── requirements.txt
```

## Testing

```powershell
python -m unittest tests/test_api.py -v
```
