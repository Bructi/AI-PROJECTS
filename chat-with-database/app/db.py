import csv
import io
from pathlib import Path
import re
import sqlite3
import time
from typing import Any
import uuid

from app.config import DATA_DIR, DEMO_DB_PATH

FORBIDDEN_SQL_RE = re.compile(
    r"\b(INSERT|UPDATE|DELETE|DROP|ALTER|CREATE|REPLACE|TRUNCATE|ATTACH|DETACH|PRAGMA|GRANT|REVOKE|COPY|VACUUM)\b",
    re.IGNORECASE,
)

# Registry of active SQLite paths or Postgres URLs by db_id
_DB_REGISTRY: dict[str, dict[str, str]] = {}


def ensure_demo_db() -> Path:
    """Create and seed a realistic e-commerce SQLite database if missing."""
    DATA_DIR.mkdir(parents=True, exist_ok=True)
    if DEMO_DB_PATH.exists():
        return DEMO_DB_PATH

    conn = sqlite3.connect(DEMO_DB_PATH)
    cur = conn.cursor()
    cur.executescript(
        """
        CREATE TABLE customers (
            id INTEGER PRIMARY KEY,
            name TEXT NOT NULL,
            email TEXT NOT NULL,
            city TEXT NOT NULL,
            segment TEXT NOT NULL,
            joined_date TEXT NOT NULL
        );

        CREATE TABLE products (
            id INTEGER PRIMARY KEY,
            name TEXT NOT NULL,
            category TEXT NOT NULL,
            unit_price REAL NOT NULL,
            stock INTEGER NOT NULL
        );

        CREATE TABLE orders (
            id INTEGER PRIMARY KEY,
            customer_id INTEGER NOT NULL,
            order_date TEXT NOT NULL,
            status TEXT NOT NULL,
            total_amount REAL NOT NULL,
            FOREIGN KEY (customer_id) REFERENCES customers(id)
        );

        CREATE TABLE order_items (
            id INTEGER PRIMARY KEY,
            order_id INTEGER NOT NULL,
            product_id INTEGER NOT NULL,
            quantity INTEGER NOT NULL,
            line_total REAL NOT NULL,
            FOREIGN KEY (order_id) REFERENCES orders(id),
            FOREIGN KEY (product_id) REFERENCES products(id)
        );

        INSERT INTO customers (id, name, email, city, segment, joined_date) VALUES
            (1, 'Aarav Mehta', 'aarav@example.com', 'Mumbai', 'Enterprise', '2025-01-12'),
            (2, 'Priya Sharma', 'priya@example.com', 'Bengaluru', 'Pro', '2025-02-04'),
            (3, 'Rohan Verma', 'rohan@example.com', 'Pune', 'Starter', '2025-03-19'),
            (4, 'Sneha Nair', 'sneha@example.com', 'Kochi', 'Enterprise', '2025-04-08'),
            (5, 'Vikram Joshi', 'vikram@example.com', 'Delhi', 'Pro', '2025-05-22'),
            (6, 'Ananya Iyer', 'ananya@example.com', 'Chennai', 'Starter', '2025-06-15');

        INSERT INTO products (id, name, category, unit_price, stock) VALUES
            (1, 'Cloud Analytics Seat', 'Software', 4500.0, 999),
            (2, 'AI Copilot Add-on', 'Software', 2500.0, 999),
            (3, 'Mechanical Keyboard', 'Hardware', 6800.0, 42),
            (4, 'USB-C Dock Pro', 'Hardware', 5200.0, 28),
            (5, 'Onboarding Workshop', 'Services', 12000.0, 50),
            (6, 'Priority SLA Plan', 'Services', 9000.0, 100);

        INSERT INTO orders (id, customer_id, order_date, status, total_amount) VALUES
            (101, 1, '2026-01-15', 'Completed', 16500.0),
            (102, 2, '2026-01-28', 'Completed', 7000.0),
            (103, 4, '2026-02-10', 'Completed', 21000.0),
            (104, 3, '2026-02-18', 'Completed', 6800.0),
            (105, 5, '2026-03-05', 'Completed', 12200.0),
            (106, 1, '2026-03-22', 'Completed', 13500.0),
            (107, 6, '2026-04-09', 'Pending', 5200.0),
            (108, 2, '2026-04-21', 'Completed', 14500.0),
            (109, 4, '2026-05-11', 'Completed', 25500.0),
            (110, 5, '2026-05-27', 'Completed', 9500.0),
            (111, 1, '2026-06-14', 'Completed', 23000.0),
            (112, 3, '2026-06-25', 'Refunded', 6800.0);

        INSERT INTO order_items (id, order_id, product_id, quantity, line_total) VALUES
            (1, 101, 1, 1, 4500.0), (2, 101, 5, 1, 12000.0),
            (3, 102, 1, 1, 4500.0), (4, 102, 2, 1, 2500.0),
            (5, 103, 5, 1, 12000.0), (6, 103, 6, 1, 9000.0),
            (7, 104, 3, 1, 6800.0),
            (8, 105, 2, 2, 5000.0), (9, 105, 3, 1, 7200.0),
            (10, 106, 1, 3, 13500.0),
            (11, 107, 4, 1, 5200.0),
            (12, 108, 1, 1, 4500.0), (13, 108, 6, 1, 10000.0),
            (14, 109, 5, 1, 12000.0), (15, 109, 1, 3, 13500.0),
            (16, 110, 2, 1, 2500.0), (17, 110, 3, 1, 7000.0),
            (18, 111, 1, 2, 9000.0), (19, 111, 5, 1, 14000.0),
            (20, 112, 3, 1, 6800.0);
        """
    )
    conn.commit()
    conn.close()
    return DEMO_DB_PATH


def init_registry() -> None:
    ensure_demo_db()
    _DB_REGISTRY["demo"] = {
        "id": "demo",
        "name": "Demo Store (SQLite)",
        "kind": "sqlite",
        "target": str(DEMO_DB_PATH),
    }


def list_databases() -> list[dict[str, str]]:
    if not _DB_REGISTRY:
        init_registry()
    return [
        {"id": info["id"], "name": info["name"], "kind": info["kind"]}
        for info in _DB_REGISTRY.values()
    ]


def register_postgres(name: str, connection_url: str) -> dict[str, str]:
    if not connection_url.startswith(("postgres://", "postgresql://")):
        raise ValueError("PostgreSQL URL must start with postgresql:// or postgres://")
    db_id = f"pg_{len(_DB_REGISTRY) + 1}"
    _DB_REGISTRY[db_id] = {
        "id": db_id,
        "name": name.strip() or "PostgreSQL DB",
        "kind": "postgres",
        "target": connection_url.strip(),
    }
    return {"id": db_id, "name": _DB_REGISTRY[db_id]["name"], "kind": "postgres"}


def register_csv_as_sqlite(filename: str, csv_bytes: bytes) -> dict[str, str]:
    DATA_DIR.mkdir(parents=True, exist_ok=True)
    stem = re.sub(r"[^a-zA-Z0-9_]+", "_", Path(filename).stem).strip("_").lower() or "uploaded_table"
    db_id = f"csv_{uuid.uuid4().hex[:8]}"
    db_path = DATA_DIR / f"{db_id}.db"

    text = csv_bytes.decode("utf-8-sig", errors="replace")
    reader = csv.reader(io.StringIO(text))
    rows = list(reader)
    if len(rows) < 2:
        raise ValueError("CSV file must include a header row and at least one data row.")

    headers = [re.sub(r"[^a-zA-Z0-9_]+", "_", h.strip()).strip("_").lower() or f"col_{i}" for i, h in enumerate(rows[0])]
    data_rows = rows[1:]

    # Infer column types (INTEGER, REAL, TEXT)
    col_types = []
    for col_idx in range(len(headers)):
        vals = [r[col_idx].strip() for r in data_rows if col_idx < len(r) and r[col_idx].strip()]
        if vals and all(re.fullmatch(r"-?\d+", v) for v in vals):
            col_types.append("INTEGER")
        elif vals and all(re.fullmatch(r"-?\d+(?:\.\d+)?", v) for v in vals):
            col_types.append("REAL")
        else:
            col_types.append("TEXT")

    conn = sqlite3.connect(db_path)
    cols_ddl = ", ".join(f'"{h}" {t}' for h, t in zip(headers, col_types))
    conn.execute(f'CREATE TABLE "{stem}" ({cols_ddl})')
    placeholders = ", ".join("?" for _ in headers)
    for r in data_rows:
        padded = [r[i].strip() if i < len(r) and r[i].strip() != "" else None for i in range(len(headers))]
        conn.execute(f'INSERT INTO "{stem}" VALUES ({placeholders})', padded)
    conn.commit()
    conn.close()

    _DB_REGISTRY[db_id] = {
        "id": db_id,
        "name": f"{filename} (CSV)",
        "kind": "sqlite",
        "target": str(db_path),
    }
    return {"id": db_id, "name": _DB_REGISTRY[db_id]["name"], "kind": "sqlite"}


def register_sqlite_file(filename: str, db_bytes: bytes) -> dict[str, str]:
    DATA_DIR.mkdir(parents=True, exist_ok=True)
    db_id = f"sqlite_{uuid.uuid4().hex[:8]}"
    db_path = DATA_DIR / f"{db_id}.db"
    db_path.write_bytes(db_bytes)
    _DB_REGISTRY[db_id] = {
        "id": db_id,
        "name": filename,
        "kind": "sqlite",
        "target": str(db_path),
    }
    return {"id": db_id, "name": filename, "kind": "sqlite"}


def _get_db(db_id: str) -> dict[str, str]:
    if not _DB_REGISTRY:
        init_registry()
    if db_id not in _DB_REGISTRY:
        raise ValueError(f"Database '{db_id}' not found.")
    return _DB_REGISTRY[db_id]


def get_schema(db_id: str) -> dict[str, list[dict[str, str]]]:
    info = _get_db(db_id)
    if info["kind"] == "sqlite":
        conn = sqlite3.connect(f"file:{info['target']}?mode=ro", uri=True)
        cur = conn.cursor()
        tables = [
            row[0]
            for row in cur.execute(
                "SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%' ORDER BY name"
            ).fetchall()
        ]
        schema: dict[str, list[dict[str, str]]] = {}
        for t in tables:
            cols = cur.execute(f'PRAGMA table_info("{t}")').fetchall()
            schema[t] = [{"name": c[1], "type": c[2] or "TEXT"} for c in cols]
        conn.close()
        return schema

    try:
        import psycopg
    except ImportError as exc:
        raise RuntimeError("Install psycopg (`pip install psycopg[binary]`) to connect to PostgreSQL.") from exc

    with psycopg.connect(info["target"]) as conn:
        with conn.cursor() as cur:
            cur.execute(
                """
                SELECT table_name, column_name, data_type
                FROM information_schema.columns
                WHERE table_schema = 'public'
                ORDER BY table_name, ordinal_position
                """
            )
            schema = {}
            for t, c, dtype in cur.fetchall():
                schema.setdefault(t, []).append({"name": c, "type": dtype})
            return schema


def validate_readonly_sql(sql: str) -> str:
    cleaned = sql.strip().rstrip(";").strip()
    if not cleaned:
        raise ValueError("Generated SQL is empty.")
    if ";" in cleaned:
        raise ValueError("Only a single read-only SQL statement is allowed.")
    if not re.match(r"^(SELECT|WITH)\b", cleaned, re.IGNORECASE):
        raise ValueError("Only SELECT or WITH queries are allowed.")
    if FORBIDDEN_SQL_RE.search(cleaned):
        raise ValueError("Mutating SQL keywords are not permitted.")
    return cleaned


def execute_readonly_sql(db_id: str, sql: str, max_rows: int = 500) -> tuple[list[str], list[dict[str, Any]], float]:
    safe_sql = validate_readonly_sql(sql)
    info = _get_db(db_id)
    start = time.perf_counter()

    if info["kind"] == "sqlite":
        conn = sqlite3.connect(f"file:{info['target']}?mode=ro", uri=True)
        conn.row_factory = sqlite3.Row
        cur = conn.execute(safe_sql)
        fetched = cur.fetchmany(max_rows)
        columns = [desc[0] for desc in (cur.description or [])]
        rows = [{k: row[k] for k in columns} for row in fetched]
        conn.close()
    else:
        import psycopg
        with psycopg.connect(info["target"], options="-c default_transaction_read_only=on") as conn:
            with conn.cursor() as cur:
                cur.execute(safe_sql)
                fetched = cur.fetchmany(max_rows)
                columns = [desc[0] for desc in (cur.description or [])]
                rows = [dict(zip(columns, r)) for r in fetched]

    elapsed_ms = round((time.perf_counter() - start) * 1000, 1)
    return columns, rows, elapsed_ms


def get_sample_rows(db_id: str, limit: int = 3) -> dict[str, list[dict[str, Any]]]:
    """Fetch a few sample rows per table so NL-to-SQL knows exact date/string formats."""
    schema = get_schema(db_id)
    samples: dict[str, list[dict[str, Any]]] = {}
    for table in schema:
        try:
            _, rows, _ = execute_readonly_sql(db_id, f'SELECT * FROM "{table}" LIMIT {int(limit)}', max_rows=limit)
            samples[table] = rows
        except Exception:
            samples[table] = []
    return samples
