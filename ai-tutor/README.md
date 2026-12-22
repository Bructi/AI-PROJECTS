<div align="center">

# LearnLoop — Multimodal AI Tutor That Remembers You

**An adaptive AI tutor with a frosted Glassmorphism React + Tailwind CSS studio that learns how you learn, tracks your strengths and mastery in SQLite, rewrites its own system prompt, and teaches from text, camera snaps, PDFs, YouTube lectures, and web articles.**

![Python](https://img.shields.io/badge/Python-3.12%2B-3776AB?style=for-the-badge&logo=python&logoColor=white)
![FastAPI](https://img.shields.io/badge/FastAPI-009688?style=for-the-badge&logo=fastapi&logoColor=white)
![React](https://img.shields.io/badge/React_19-20232A?style=for-the-badge&logo=react&logoColor=61DAFB)
![TailwindCSS](https://img.shields.io/badge/Tailwind_CSS_v4-06B6D4?style=for-the-badge&logo=tailwindcss&logoColor=white)
![SQLite](https://img.shields.io/badge/SQLite-Persistent_Memory-003B57?style=for-the-badge&logo=sqlite&logoColor=white)
![Gemini](https://img.shields.io/badge/Gemini_2.5_Flash-0284C7?style=for-the-badge&logo=google&logoColor=white)

</div>

---

## Features

- **Adaptive Memory & Self-Updating System Prompt**: Automatically detects your learning style, strengths, focus areas, and topic mastery (`0–100%`) in SQLite (`ai_tutor.db`) and rewrites its own teaching prompt in real time.
- **3-View Study Workspace** *(Frosted Glassmorphism over Riverside Camp backdrop)*:
  - **Tutor Chat**: Rich Markdown + HTML (`rehype-raw`), KaTeX math (`$...$`, `$$...$$` with automatic LaTeX escape repair), Mermaid concept maps, inline click-to-flip flashcards, interactive MCQ quizzes, `Listen` (TTS), `Copy`, and quick-mode chips (`Analogy`, `Short steps`, `Quiz me`, `Flashcards`, `Concept map`).
  - **Flashcard Deck**: Full-screen study mode with `Space` to flip and `←` / `→` keyboard navigation.
  - **Study Dashboard**: Mastery KPIs, topic breakdown, and one-click `Practice weakest` launch.
- **Multimodal Inputs**: Live `Camera` capture, `+ Photo / PDF` uploads (`JPG`, `PNG`, `WebP`, `PDF`, `TXT`, `MD`), and `+ YouTube / Link` study extraction.
- **Productivity Tools**: Per-profile `Conversation history` threads, 25-minute `Focus` Pomodoro timer, Study `XP` tracker, and one-click `Export .md`.

---

## Quick Start (Single Command)

FastAPI serves the pre-built React production bundle from `app/frontend/dist`:

```powershell
cd ai-tutor
pip install -r requirements.txt
python -m uvicorn app.main:app --reload --port 8004
```

Open **http://localhost:8004** in your browser.

---

## Frontend Development (Optional)

Only needed if you are actively editing files in `app/frontend/src/`:

```powershell
# Terminal 1 — Backend
cd ai-tutor
python -m uvicorn app.main:app --reload --port 8000

# Terminal 2 — Vite Dev Server (proxies /api to :8000)
cd ai-tutor/app/frontend
npm install
npm run dev

# Rebuild production bundle when done
npm run build
```

---

## Testing & Linting

```powershell
# Backend API tests
cd ai-tutor
python -m unittest tests/test_api.py -v

# Frontend lint & build
cd ai-tutor/app/frontend
npm run lint
npm run build
```
