from datetime import date as DateType
import re
from typing import Any, Optional
from pydantic import BaseModel, Field, field_validator

# Standard Indian GSTIN format regex
GSTIN_RE = re.compile(r"^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z]{1}[A-Z0-9]{1}[Z]{1}[A-Z0-9]{1}$")
_NUM_EXTRACT_RE = re.compile(r"-?(?:\d+\.\d+|\d+|\.\d+)")


def _coerce_float(v: Any) -> Optional[float]:
    if v is None or isinstance(v, bool):
        return None
    if isinstance(v, (int, float)):
        return float(v)
    if isinstance(v, str):
        s = v.strip().replace(",", "")
        if not s:
            return None
        match = _NUM_EXTRACT_RE.search(s)
        if not match:
            return None
        try:
            return float(match.group(0))
        except ValueError:
            return None
    return None


class LineItem(BaseModel):
    name: Optional[str] = None
    qty: Optional[float] = None
    unit_price: Optional[float] = None
    amount: Optional[float] = None
    gst_rate: Optional[float] = None  # 0, 5, 12, 18, 28

    @field_validator("qty", "unit_price", "amount", "gst_rate", mode="before")
    @classmethod
    def parse_item_numbers(cls, v):
        return _coerce_float(v)


class Receipt(BaseModel):
    document_type: Optional[str] = None
    merchant_name: Optional[str] = None
    merchant_gstin: Optional[str] = None
    invoice_number: Optional[str] = None
    date: Optional[DateType | str] = None
    currency: str = "INR"
    details: dict[str, Any] = Field(default_factory=dict)
    columns: list[str] = Field(default_factory=list)
    rows: list[dict[str, Any]] = Field(default_factory=list)
    items: list[LineItem] = Field(default_factory=list)
    subtotal: Optional[float] = None
    cgst: Optional[float] = None
    sgst: Optional[float] = None
    igst: Optional[float] = None
    total: Optional[float] = None
    payment_method: Optional[str] = None

    @field_validator("subtotal", "cgst", "sgst", "igst", "total", mode="before")
    @classmethod
    def parse_totals(cls, v):
        return _coerce_float(v)

    @field_validator("merchant_gstin")
    @classmethod
    def check_gstin(cls, v):
        if v and not GSTIN_RE.match(v.replace(" ", "").upper()):
            pass
        return v
