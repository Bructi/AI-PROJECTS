from contextlib import contextmanager
import json
import re
import sqlite3
from typing import Any
import uuid

from app.config import DATA_DIR, DB_PATH
from app.schemas import LearnerProfile


@contextmanager
def _conn():
    DATA_DIR.mkdir(parents=True, exist_ok=True)
    conn = sqlite3.connect(DB_PATH)
    conn.row_factory = sqlite3.Row
    try:
        yield conn
        conn.commit()
    finally:
        conn.close()


def init_db() -> None:
    with _conn() as conn:
        conn.executescript(
            """
            CREATE TABLE IF NOT EXISTS learners (
                id TEXT PRIMARY KEY,
                name TEXT NOT NULL,
                goal TEXT NOT NULL,
                learning_style TEXT NOT NULL,
                strengths_json TEXT NOT NULL,
                struggles_json TEXT NOT NULL,
                mastery_json TEXT NOT NULL,
                system_prompt TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS sessions (
                id TEXT PRIMARY KEY,
                learner_id TEXT NOT NULL,
                title TEXT NOT NULL,
                created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                FOREIGN KEY (learner_id) REFERENCES learners(id)
            );

            CREATE TABLE IF NOT EXISTS messages (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                learner_id TEXT NOT NULL,
                session_id TEXT DEFAULT '',
                role TEXT NOT NULL,
                content TEXT NOT NULL,
                memory_note TEXT DEFAULT '',
                extras_json TEXT DEFAULT '{}',
                created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                FOREIGN KEY (learner_id) REFERENCES learners(id)
            );
            """
        )
        cols = [r["name"] for r in conn.execute("PRAGMA table_info(messages)").fetchall()]
        if "session_id" not in cols:
            conn.execute("ALTER TABLE messages ADD COLUMN session_id TEXT DEFAULT ''")
        if "extras_json" not in cols:
            conn.execute("ALTER TABLE messages ADD COLUMN extras_json TEXT DEFAULT '{}'")

        row = conn.execute("SELECT id FROM learners WHERE id = 'default'").fetchone()
        if not row:
            save_profile(LearnerProfile(), conn=conn)


def _row_to_profile(row: sqlite3.Row) -> LearnerProfile:
    return LearnerProfile(
        id=row["id"],
        name=row["name"],
        goal=row["goal"],
        learning_style=row["learning_style"],
        strengths=json.loads(row["strengths_json"]),
        struggles=json.loads(row["struggles_json"]),
        mastery=json.loads(row["mastery_json"]),
        system_prompt=row["system_prompt"],
    )


def list_profiles() -> list[dict[str, str]]:
    init_db()
    with _conn() as conn:
        rows = conn.execute("SELECT id, name, goal FROM learners ORDER BY rowid").fetchall()
        return [{"id": r["id"], "name": r["name"], "goal": r["goal"]} for r in rows]


def get_profile(learner_id: str = "default") -> LearnerProfile:
    init_db()
    with _conn() as conn:
        row = conn.execute("SELECT * FROM learners WHERE id = ?", (learner_id,)).fetchone()
        if not row:
            raise ValueError(f"Learner '{learner_id}' not found.")
        return _row_to_profile(row)


def create_profile(name: str, goal: str = "Learn effectively") -> LearnerProfile:
    init_db()
    slug = re.sub(r"[^a-z0-9]+", "_", name.strip().lower()).strip("_") or "learner"
    with _conn() as conn:
        base = slug
        idx = 2
        while conn.execute("SELECT 1 FROM learners WHERE id = ?", (slug,)).fetchone():
            slug = f"{base}_{idx}"
            idx += 1
        profile = LearnerProfile(id=slug, name=name.strip(), goal=goal.strip() or "Learn effectively")
        save_profile(profile, conn=conn)
        return profile


def save_profile(profile: LearnerProfile, conn: sqlite3.Connection | None = None) -> LearnerProfile:
    if conn is not None:
        conn.execute(
            """
            INSERT INTO learners (id, name, goal, learning_style, strengths_json, struggles_json, mastery_json, system_prompt)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?)
            ON CONFLICT(id) DO UPDATE SET
                name = excluded.name,
                goal = excluded.goal,
                learning_style = excluded.learning_style,
                strengths_json = excluded.strengths_json,
                struggles_json = excluded.struggles_json,
                mastery_json = excluded.mastery_json,
                system_prompt = excluded.system_prompt
            """,
            (
                profile.id,
                profile.name,
                profile.goal,
                profile.learning_style,
                json.dumps(profile.strengths),
                json.dumps(profile.struggles),
                json.dumps(profile.mastery),
                profile.system_prompt,
            ),
        )
        return profile

    with _conn() as c:
        return save_profile(profile, conn=c)


def list_sessions(learner_id: str) -> list[dict[str, Any]]:
    init_db()
    with _conn() as conn:
        rows = conn.execute(
            """
            SELECT s.id, s.title, s.created_at, COUNT(m.id) AS msg_count
            FROM sessions s
            LEFT JOIN messages m ON m.session_id = s.id
            WHERE s.learner_id = ?
            GROUP BY s.id
            ORDER BY s.rowid DESC
            """,
            (learner_id,),
        ).fetchall()
        return [
            {
                "id": r["id"],
                "title": r["title"],
                "msg_count": r["msg_count"],
                "created_at": r["created_at"],
            }
            for r in rows
        ]


def create_session(learner_id: str, title: str = "New study session") -> dict[str, str]:
    init_db()
    sid = f"sess_{uuid.uuid4().hex[:10]}"
    clean_title = title.strip()[:60] or "New study session"
    with _conn() as conn:
        conn.execute(
            "INSERT INTO sessions (id, learner_id, title) VALUES (?, ?, ?)",
            (sid, learner_id, clean_title),
        )
    return {"id": sid, "learner_id": learner_id, "title": clean_title}


def update_session_title(session_id: str, title: str) -> None:
    init_db()
    with _conn() as conn:
        conn.execute("UPDATE sessions SET title = ? WHERE id = ?", (title.strip()[:60], session_id))


def delete_session(session_id: str) -> None:
    init_db()
    with _conn() as conn:
        conn.execute("DELETE FROM messages WHERE session_id = ?", (session_id,))
        conn.execute("DELETE FROM sessions WHERE id = ?", (session_id,))


def get_history(learner_id: str = "default", session_id: str = "", limit: int = 40) -> list[dict[str, Any]]:
    init_db()
    with _conn() as conn:
        if session_id:
            rows = conn.execute(
                "SELECT role, content, memory_note, extras_json FROM messages WHERE learner_id = ? AND session_id = ? ORDER BY id DESC LIMIT ?",
                (learner_id, session_id, limit),
            ).fetchall()
        else:
            rows = conn.execute(
                "SELECT role, content, memory_note, extras_json FROM messages WHERE learner_id = ? ORDER BY id DESC LIMIT ?",
                (learner_id, limit),
            ).fetchall()
        result = []
        for r in reversed(rows):
            try:
                extras = json.loads(r["extras_json"] or "{}")
            except Exception:
                extras = {}
            result.append(
                {
                    "role": r["role"],
                    "content": r["content"],
                    "memory_note": r["memory_note"] or "",
                    "flashcards": extras.get("flashcards", []),
                    "quiz": extras.get("quiz", []),
                    "mermaid_diagram": extras.get("mermaid_diagram", ""),
                }
            )
        return result


def append_message(
    learner_id: str,
    role: str,
    content: str,
    memory_note: str = "",
    session_id: str = "",
    extras: dict | None = None,
) -> None:
    init_db()
    with _conn() as conn:
        conn.execute(
            "INSERT INTO messages (learner_id, session_id, role, content, memory_note, extras_json) VALUES (?, ?, ?, ?, ?, ?)",
            (learner_id, session_id, role, content, memory_note, json.dumps(extras or {})),
        )


def clear_history(learner_id: str, session_id: str = "") -> None:
    init_db()
    with _conn() as conn:
        if session_id:
            conn.execute("DELETE FROM messages WHERE learner_id = ? AND session_id = ?", (learner_id, session_id))
        else:
            conn.execute("DELETE FROM messages WHERE learner_id = ?", (learner_id,))


def delete_profile(learner_id: str) -> None:
    if learner_id == "default":
        raise ValueError("Cannot delete the default learner profile.")
    init_db()
    with _conn() as conn:
        conn.execute("DELETE FROM messages WHERE learner_id = ?", (learner_id,))
        conn.execute("DELETE FROM sessions WHERE learner_id = ?", (learner_id,))
        conn.execute("DELETE FROM learners WHERE id = ?", (learner_id,))
