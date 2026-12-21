import unittest
from unittest.mock import patch
from fastapi.testclient import TestClient

from PIL import Image

from app.extract import _crop_dark_bars, _parse_json
from app.main import app
from app.schemas import LineItem, Receipt


class ReceiptApiTests(unittest.TestCase):
    def setUp(self):
        self.client = TestClient(app)

    def test_index_serves_html(self):
        resp = self.client.get("/")
        self.assertEqual(resp.status_code, 200)
        self.assertIn("Receipt Scanner", resp.text)

    def test_health_returns_ok_and_model(self):
        resp = self.client.get("/api/health")
        self.assertEqual(resp.status_code, 200)
        body = resp.json()
        self.assertEqual(body["status"], "ok")
        self.assertIn("model", body)

    def test_extract_rejects_unsupported_extension(self):
        resp = self.client.post(
            "/api/extract",
            files={"file": ("notes.txt", b"hello", "text/plain")},
        )
        self.assertEqual(resp.status_code, 400)
        self.assertIn("Unsupported file type", resp.json()["detail"])

    def test_extract_rejects_empty_file(self):
        resp = self.client.post(
            "/api/extract",
            files={"file": ("receipt.jpg", b"", "image/jpeg")},
        )
        self.assertEqual(resp.status_code, 400)
        self.assertIn("empty", resp.json()["detail"])

    @patch("app.main.extract_receipt")
    def test_extract_returns_structured_receipt(self, mock_extract):
        sample = Receipt(
            merchant_name="Blinkit",
            merchant_gstin="29ABCDE1234F1Z5",
            invoice_number="INV-1042",
            date="2026-10-25",
            currency="INR",
            items=[LineItem(name="Milk", qty=2, unit_price=34.0, amount=68.0, gst_rate=0)],
            subtotal=68.0,
            total=68.0,
        )
        mock_extract.return_value = (sample, sample.model_dump(mode="json"))

        resp = self.client.post(
            "/api/extract",
            files={"file": ("receipt.png", b"\x89PNG\r\n\x1a\nfake", "image/png")},
        )
        self.assertEqual(resp.status_code, 200)
        data = resp.json()
        self.assertEqual(data["receipt"]["merchant_name"], "Blinkit")
        self.assertEqual(data["receipt"]["date"], "2026-10-25")
        self.assertEqual(data["receipt"]["total"], 68.0)

    @patch("app.main.extract_receipt")
    def test_extract_supports_dynamic_columns_and_details(self, mock_extract):
        sample = Receipt(
            document_type="Insurance Premium",
            merchant_name="Life Insurance Corporation of India",
            invoice_number="LIC-998811",
            date="2026-10-25",
            details={"Policy No": "123456789", "Mode": "Quarterly"},
            columns=["Particulars", "Due Date", "Amount"],
            rows=[
                {"Particulars": "Renewal Premium", "Due Date": "2026-10-25", "Amount": 5400.0},
                {"Particulars": "Late Fee", "Due Date": "2026-10-25", "Amount": 0.0},
            ],
            total=5400.0,
        )
        mock_extract.return_value = (sample, sample.model_dump(mode="json"))

        resp = self.client.post(
            "/api/extract",
            files={"file": ("receipt_lic.jpeg", b"\xff\xd8\xff\xe0fake", "image/jpeg")},
        )
        self.assertEqual(resp.status_code, 200)
        data = resp.json()
        self.assertEqual(data["receipt"]["columns"], ["Particulars", "Due Date", "Amount"])
        self.assertEqual(data["receipt"]["details"]["Policy No"], "123456789")
        self.assertEqual(len(data["receipt"]["rows"]), 2)

    def test_crop_dark_bars_trims_letterbox_padding(self):
        img = Image.new("RGB", (400, 800), (0, 0, 0))
        receipt_area = Image.new("RGB", (360, 200), (255, 255, 255))
        img.paste(receipt_area, (20, 300))

        cropped = _crop_dark_bars(img)
        self.assertLess(cropped.height, 300)
        self.assertGreaterEqual(cropped.width, 360)

    def test_schema_coerces_formatted_currency_strings(self):
        receipt = Receipt(
            merchant_name="Test Mart",
            subtotal="₹1,200.50",
            cgst="Rs. 108.00",
            total="1,308.50",
            items=[LineItem(name="Tea", qty="2", unit_price="₹600.25", amount="1,200.50")],
        )
        self.assertEqual(receipt.subtotal, 1200.5)
        self.assertEqual(receipt.cgst, 108.0)
        self.assertEqual(receipt.total, 1308.5)
        self.assertEqual(receipt.items[0].qty, 2.0)

    def test_parse_json_extracts_embedded_object(self):
        parsed = _parse_json('Here is the JSON:\n{"total": 582.0}\nThanks!')
        self.assertEqual(parsed["total"], 582.0)


if __name__ == "__main__":
    unittest.main()
