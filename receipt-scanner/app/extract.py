import base64
import io
import json
from PIL import Image, ImageOps
from app.config import client, MODEL_NAME
from app.schemas import Receipt

PROMPT = """Extract all structured data from this receipt, bill, or invoice image as JSON.
Return ONLY a JSON object with these keys. Use null for any single value that is not clearly visible — NEVER guess:
- document_type: short label (e.g. "Insurance Premium", "Retail Receipt", "Tax Invoice", "Utility Bill", "Restaurant Bill")
- merchant_name, merchant_gstin, invoice_number (or Transaction Reference / Receipt No), date (YYYY-MM-DD if possible), currency (default "INR" if ₹/Rs)
- details: flat JSON object of all extra key-value fields printed in headers/boxes (e.g. "Transaction Reference Number", "Order Id", "Policy Number", "Name", "Branch", "Due Date", "Next Due", etc.)
- columns: array of exact column header names for the main table on this receipt. If the table is a 2-column key-value breakdown without printed headers (like "Policy Details"), use ["Particulars", "Value"].
- rows: array of objects, one per row in the main table, using the exact keys from `columns`
- items: array of {name, qty, unit_price, amount, gst_rate} if line items exist, else []
- subtotal, cgst, sgst, igst, total (e.g. Grand Total / Amount Paid), payment_method (e.g. UPI, Card, BillDesk, Cash)

Convert Indian currency formats like "₹1,200.00", "Rs. 1,200", or ".00" to numbers (1200.0 or 0.0) in numeric summary fields. Keep exact text/values in `rows` and `details`."""


def _crop_dark_bars(img: Image.Image) -> Image.Image:
    """Trim solid dark letterbox bars (common in phone screenshots) so text stays sharp."""
    mask = img.convert("L").point(lambda p: 255 if p > 24 else 0)
    bbox = mask.getbbox()
    if not bbox:
        return img
    left, top, right, bottom = bbox
    w, h = img.size
    crop_w, crop_h = right - left, bottom - top
    if crop_w < w * 0.2 or crop_h < h * 0.2:
        return img
    pad = 12
    return img.crop((max(0, left - pad), max(0, top - pad), min(w, right + pad), min(h, bottom + pad)))


def _to_base64(path: str) -> str:
    img = Image.open(path)
    img = ImageOps.exif_transpose(img)  # fixes sideways phone photos
    img = img.convert("RGB")
    img = _crop_dark_bars(img)
    w, h = img.size
    if max(w, h) > 2048:  # keep small receipt text legible
        s = 2048 / max(w, h)
        img = img.resize((int(w * s), int(h * s)), Image.Resampling.LANCZOS)
    buf = io.BytesIO()
    img.save(buf, format="JPEG", quality=92)
    return base64.b64encode(buf.getvalue()).decode()


def _parse_json(raw: str) -> dict:
    raw = raw.strip()
    if raw.startswith("```"):  # models sometimes wrap JSON in code fences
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


def _clean(data: dict) -> dict:
    if not isinstance(data, dict):
        return {}
    if not isinstance(data.get("items"), list):
        data["items"] = []
    if not isinstance(data.get("columns"), list):
        data["columns"] = []
    else:
        data["columns"] = [str(c) for c in data["columns"] if c is not None]
    if not isinstance(data.get("rows"), list):
        data["rows"] = []
    else:
        data["rows"] = [r for r in data["rows"] if isinstance(r, dict)]
    if not isinstance(data.get("details"), dict):
        data["details"] = {}
    else:
        data["details"] = {
            str(k): (json.dumps(v) if isinstance(v, (dict, list)) else v)
            for k, v in data["details"].items()
        }
    if not data.get("currency"):
        data["currency"] = "INR"
    if isinstance(data.get("date"), str) and not data["date"].strip():
        data["date"] = None
    return data


def extract_receipt(path: str):
    b64 = _to_base64(path)
    resp = client.chat.completions.create(
        model=MODEL_NAME,
        temperature=0,  # determinism = reproducible evals
        response_format={"type": "json_object"},
        messages=[
            {
                "role": "user",
                "content": [
                    {"type": "text", "text": PROMPT},
                    {
                        "type": "image_url",
                        "image_url": {"url": f"data:image/jpeg;base64,{b64}"},
                    },
                ],
            }
        ],
    )
    data = _clean(_parse_json(resp.choices[0].message.content))
    return Receipt.model_validate(data), data
