<div align="center">

# DataChat — Chat With Your Database

**Ask your database in English, Hinglish, Hindi, or any native language. Get verified read-only SQL, KPI metrics, interactive Chart.js visualizations, and a sortable data grid.**

![Python](https://img.shields.io/badge/Python-3.12%2B-3776AB?style=for-the-badge&logo=python&logoColor=white)
![FastAPI](https://img.shields.io/badge/FastAPI-009688?style=for-the-badge&logo=fastapi&logoColor=white)
![Gemini](https://img.shields.io/badge/Gemini_NL2SQL-3ECF8E?style=for-the-badge&logo=google&logoColor=171717)
![SQLite](https://img.shields.io/badge/SQLite-Demo_%26_CSV-003B57?style=for-the-badge&logo=sqlite&logoColor=white)
![PostgreSQL](https://img.shields.io/badge/PostgreSQL-Supported-4169E1?style=for-the-badge&logo=postgresql&logoColor=white)

</div>

---

## Why DataChat?

Exploring a dataset shouldn't require writing boilerplate `JOIN`s or wrestling with BI tools. **DataChat** inspects your schema and real sample rows, translates natural-language (or Hinglish) questions into safe read-only SQL, and renders KPIs, charts, and a filterable table in one clean workspace.

### Real-World Use Cases
- **Instant CSV Analytics**: Upload any Kaggle dataset (`superstore.csv`, `iris.csv`, `titanic.csv`) or bank/expense CSV and start asking questions immediately.
- **Multilingual & Follow-Up Exploration**: Ask *"Sabse zyada profit kis category me hai?"* and follow up with *"Ab isme se top 5 states dikhao"* — DataChat remembers your last 4 query turns and replies in your language.
- **Read-Only PostgreSQL Copilot**: Connect a production read-replica (`postgresql://...`) with strict `SELECT`-only enforcement.

---

## Core Capabilities

| Capability | Details |
| --- | --- |
| **Multilingual NL-to-SQL** | Understands English, Hinglish, Hindi, Marathi, and follow-up context using 4-turn history + 3 sample rows per table |
| **Zero-Setup Demo Store** | Pre-seeded SQLite e-commerce database (`customers`, `products`, `orders`, `order_items`) ready out of the box |
| **CSV, SQLite & Postgres** | Upload `.csv` (auto-infers column types), `.db` / `.sqlite`, or connect `postgresql://...` |
| **Interactive Chart Studio** | Auto-selects **Bar**, **Line**, **Area**, or **Doughnut** (with dual Y-axes for multi-scale metrics) + 1-click switcher |
| **BI Workspace Tools** | KPI summary strip, syntax-highlighted SQL + **Copy SQL**, live row filter, click-to-sort columns, and **Download CSV** |
| **Collapsible Schema Rail** | Accordion table explorer, **Ask** quick-preview, click-to-insert column names, **Recent queries**, and `/` shortcut |
| **Strict SQL Guardrails** | Allows only single-statement `SELECT` / `WITH` queries; blocks mutating keywords & `;` injection; caps at 500 rows |

---

## Architecture

```mermaid
flowchart LR
    A["English / Hinglish Question"] --> B["Schema + 3 Sample Rows + 4-Turn History"]
    B --> C["Gemini NL-to-SQL"]
    C --> D["Read-Only SQL Validator"]
    D --> E["SQLite / PostgreSQL Execution"]
    E --> F["KPIs + Chart.js + SQL + Sortable Table + Follow-ups"]
```

---

## Quick Start

```powershell
cd chat-with-database

# 1. Install dependencies
pip install -r requirements.txt

# 2. Configure .env
copy .env.example .env
# Set GOOGLE_API_KEY in .env (falls back to ../receipt-scanner/.env if unset)

# 3. Start the server
python -m uvicorn app.main:app --reload --port 8002
```

Open **http://localhost:8002** in your browser. Press **`/`** anytime to focus the query bar.

---

## API Reference

| Method | Endpoint | Description |
| --- | --- | --- |
| `GET` | `/` | Serves the DataChat BI studio UI |
| `GET` | `/api/health` | Returns service status and active `MODEL_NAME` |
| `GET` | `/api/databases` | Lists active SQLite, uploaded CSV, and PostgreSQL connections |
| `GET` | `/api/schema/{db_id}` | Inspects tables and column types for a database |
| `POST` | `/api/upload` | Uploads a `.csv`, `.db`, or `.sqlite` file into a queryable source |
| `POST` | `/api/connect` | Registers a PostgreSQL connection (`{ name, connection_url }`) |
| `POST` | `/api/query` | Translates `{ question, db_id, history }` into safe SQL, rows, chart config, and follow-ups |

---

## Project Structure

```text
chat-with-database/
├── app/
│   ├── config.py          # Loads .env & configures paths (falls back to ../receipt-scanner/.env)
│   ├── schemas.py         # QueryRequest, QueryResponse, ChartConfig & HistoryTurn models
│   ├── db.py              # Demo Store seeder, CSV-to-SQLite loader, Postgres & read-only SQL guard
│   ├── nl2sql.py          # Multilingual NL-to-SQL, sample-row grounding & chart selection
│   ├── main.py            # FastAPI server & REST endpoints
│   └── static/
│       ├── index.html     # Collapsible schema rail + BI workspace
│       ├── styles.css     # Supabase-inspired clean light/night tokens
│       └── app.js         # Chart.js dual-axis rendering, sorting, filtering & SQL highlighting
├── tests/
│   └── test_api.py        # 6 unit tests (SQL safety, CSV upload, sample rows, query endpoint)
├── .env.example
└── requirements.txt
```

## Testing

```powershell
python -m unittest tests/test_api.py -v
```
