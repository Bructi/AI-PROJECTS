import json
import time
import httpx

from app.config import GOOGLE_API_KEY, MODEL_NAME
from app.db import execute_readonly_sql, get_sample_rows, get_schema
from app.schemas import ChartConfig, HistoryTurn, QueryResponse

RETRY_STATUSES = {429, 502, 503, 504}


def _format_schema_and_samples(
    schema: dict[str, list[dict[str, str]]],
    samples: dict[str, list[dict]],
) -> str:
    lines = []
    for table, cols in schema.items():
        col_str = ", ".join(f"{c['name']} ({c['type']})" for c in cols)
        lines.append(f"Table `{table}`: {col_str}")
        sample_rows = samples.get(table) or []
        if sample_rows:
            lines.append(f"  Sample rows: {json.dumps(sample_rows, default=str)}")
    return "\n".join(lines)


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


def _call_gemini(prompt: str) -> dict:
    if not GOOGLE_API_KEY:
        raise RuntimeError("GOOGLE_API_KEY is not configured in .env.")

    url = f"https://generativelanguage.googleapis.com/v1beta/models/{MODEL_NAME}:generateContent"
    headers = {"x-goog-api-key": GOOGLE_API_KEY}
    payload = {
        "contents": [{"role": "user", "parts": [{"text": prompt}]}],
        "generationConfig": {"temperature": 0.1, "responseMimeType": "application/json"},
    }

    last_err = None
    with httpx.Client(timeout=60.0) as client:
        for attempt in range(3):
            try:
                resp = client.post(url, headers=headers, json=payload)
                if resp.status_code in RETRY_STATUSES and attempt < 2:
                    time.sleep(2 * (attempt + 1))
                    continue
                resp.raise_for_status()
                body = resp.json()
                text = body["candidates"][0]["content"]["parts"][0]["text"]
                return _parse_json(text)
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


def answer_database_question(
    question: str,
    db_id: str,
    dialect: str = "sqlite",
    history: list[HistoryTurn] | None = None,
) -> QueryResponse:
    schema = get_schema(db_id)
    if not schema:
        raise ValueError("Selected database has no tables.")

    samples = get_sample_rows(db_id, limit=3)
    schema_text = _format_schema_and_samples(schema, samples)

    history_block = ""
    if history:
        recent = history[-4:]
        turns = "\n".join(
            f"- User asked: {t.question}\n  SQL: {t.sql}" for t in recent if t.question.strip()
        )
        if turns:
            history_block = f"\nRecent conversation (use for follow-up context like 'top 5', 'sirf isme', etc.):\n{turns}\n"

    prompt = f"""You are a friendly, expert {dialect.upper()} data analyst who understands ANY language — including English, Hindi, Hinglish (Hindi+English), Marathi, etc.

Database schema and sample rows (pay close attention to exact date/string formats in the sample rows):
{schema_text}
{history_block}
Current user question: {question}

Instructions:
1. Understand the user's true intent even if written in Hinglish, Hindi, Marathi, or casual phrasing.
2. Write a single read-only {dialect.upper()} SELECT (or WITH) query that answers the question accurately. Use exact column names from the schema and match string/date formats seen in the sample rows.
3. Reply with `explanation`, `chart.title`, and `follow_ups` in the SAME language/style the user used (e.g. if the user wrote in Hinglish, write `explanation` and `follow_ups` in natural Hinglish; if Hindi, in Hindi; if English, in English).
4. Suggest 3 interesting, non-repetitive `follow_ups` questions that dig deeper into this dataset.

Return ONLY a JSON object with these keys:
- sql: valid {dialect.upper()} SELECT query (no markdown fences, no trailing semicolon)
- explanation: 1-2 sentence insightful summary in the user's language
- chart: {{
    "type": "bar" | "line" | "pie" | "doughnut" | "none",
    "x_key": column name for labels/categories (or null if "none"),
    "y_keys": array of 1-3 numeric column names to plot (empty array if "none"),
    "title": short chart title in the user's language
  }}
- follow_ups: array of 3 suggested next questions in the user's language"""

    plan = _call_gemini(prompt)
    sql = str(plan.get("sql", "")).strip()
    explanation = str(plan.get("explanation", "")).strip() or "Query executed."
    chart_raw = plan.get("chart") if isinstance(plan.get("chart"), dict) else {}
    follow_ups = [str(f) for f in (plan.get("follow_ups") or []) if f][:3]

    columns, rows, elapsed_ms = execute_readonly_sql(db_id, sql)

    chart = ChartConfig(
        type=str(chart_raw.get("type") or "bar"),
        x_key=chart_raw.get("x_key") if chart_raw.get("x_key") in columns else (columns[0] if columns else None),
        y_keys=[k for k in (chart_raw.get("y_keys") or []) if k in columns],
        title=str(chart_raw.get("title") or question),
    )

    if chart.type != "none" and not chart.y_keys and len(columns) >= 2 and rows:
        numeric_cols = [c for c in columns[1:] if isinstance(rows[0].get(c), (int, float))]
        if numeric_cols:
            chart.y_keys = numeric_cols[:2]
        else:
            chart.type = "none"

    return QueryResponse(
        question=question,
        sql=sql,
        explanation=explanation,
        columns=columns,
        rows=rows,
        row_count=len(rows),
        elapsed_ms=elapsed_ms,
        chart=chart,
        follow_ups=follow_ups,
    )
