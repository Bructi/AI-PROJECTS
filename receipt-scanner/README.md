<div align="center">

# Receipt Scanner

**Snap, drop, or scan any receipt, invoice, or payment slip with your camera and get clean, structured ledger data in seconds.**

![Python](https://img.shields.io/badge/Python-3.12%2B-3776AB?style=for-the-badge&logo=python&logoColor=white)
![FastAPI](https://img.shields.io/badge/FastAPI-009688?style=for-the-badge&logo=fastapi&logoColor=white)
![Gemini](https://img.shields.io/badge/Gemini_Vision-1D4ED8?style=for-the-badge&logo=google&logoColor=white)
![Pydantic](https://img.shields.io/badge/Pydantic_v2-E92063?style=for-the-badge&logo=pydantic&logoColor=white)

</div>

---

## Why Receipt Scanner?

Manual expense entry breaks on crumpled thermal slips, phone screenshots with black bars, and non-standard bills (like insurance renewal receipts or utility statements). **Receipt Scanner** pairs smart image normalization with Gemini Vision and Pydantic validation so *any* receipt layout turns into exportable JSON and CSV.

### Real-World Use Cases
- **Instant Bookkeeping & GST Filing**: Extracts merchant details, validates 15-character Indian GSTINs, and splits `CGST`, `SGST`, and `IGST`.
- **On-the-Spot Camera Capture**: Switch to **Camera** mode on a laptop or phone, frame the paper slip, and click **Capture & extract** in one step.
- **Any Receipt Format**: Handles both itemized retail bills (`Item`, `Qty`, `Rate`, `GST %`, `Amount`) and 2-column key-value receipts (e.g., LIC premium receipts, BillDesk slips).

---

## Core Capabilities

| Capability | Details |
| --- | --- |
| **Live Camera Scan** | Built-in `getUserMedia` viewfinder with rear/front camera **Flip** and one-click **Capture & extract** |
| **Dynamic Columns & Details** | Adapts table columns (`columns` + `rows`) and header metadata (`details`) to match whatever is printed |
| **Screenshot Optimization** | Auto-fixes EXIF rotation, trims dark letterbox bars (`_crop_dark_bars`), and scales up to `2048px` |
| **Currency & Schema Resilience** | Coerces formatted currency strings (`₹1,200.50`, `Rs. 108.00`, `.00`) and recovers embedded JSON safely |
| **Exports** | Toggle **View JSON**, **Copy JSON**, or **Download CSV** with dynamic columns |

---

## Architecture

```mermaid
flowchart LR
    A["File Drop or Live Camera"] --> B["EXIF Fix & Dark-Bar Crop"]
    B --> C["Gemini Vision (OpenAI SDK)"]
    C --> D["Pydantic Receipt Validation"]
    D --> E["Dynamic Ledger + JSON / CSV"]
```

---

## Quick Start

```powershell
cd receipt-scanner

# 1. Install dependencies
pip install -r requirements.txt

# 2. Configure .env
# GOOGLE_API_KEY=your_gemini_api_key
# MODEL_NAME=gemini-2.5-flash

# 3. Start the server
python -m uvicorn app.main:app --reload --port 8000
```

Open **http://localhost:8000** in your browser, or run via CLI:

```powershell
python run_extract.py path\to\receipt.jpg
```

---

## API Reference

| Method | Endpoint | Description |
| --- | --- | --- |
| `GET` | `/` | Serves the two-pane Receipt Scanner workbench |
| `GET` | `/api/health` | Returns service status and active `MODEL_NAME` |
| `POST` | `/api/extract` | Accepts `file` (`jpg`, `jpeg`, `png`, `webp` up to 10 MB) and returns `{ receipt, raw }` |

---

## Project Structure

```text
receipt-scanner/
├── app/
│   ├── config.py          # Loads .env & configures Gemini via OpenAI SDK
│   ├── schemas.py         # Pydantic Receipt & LineItem models + currency coercion
│   ├── extract.py         # EXIF fix, dark-bar cropping & structured extraction
│   ├── main.py            # FastAPI server & /api/extract endpoint
│   └── static/
│       ├── index.html     # Upload / Camera + Structured Ledger workbench
│       ├── styles.css     # Paper-and-ledger styling
│       └── app.js         # Camera capture, dynamic table & CSV/JSON export
├── tests/
│   └── test_api.py        # 9 unit tests (API, currency coercion, dark-bar crop)
├── run_extract.py         # CLI extraction runner
├── test_setup.py          # Quick schema & API key smoke check
└── requirements.txt
```

## Testing

```powershell
python -m unittest tests/test_api.py -v
```
