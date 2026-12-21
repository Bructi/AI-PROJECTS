import unittest
from unittest.mock import patch
from fastapi.testclient import TestClient

from app.db import get_sample_rows, validate_readonly_sql
from app.main import app
from app.schemas import ChartConfig, QueryResponse


class ChatWithDatabaseTests(unittest.TestCase):
    def setUp(self):
        self.client = TestClient(app)

    def test_index_and_health(self):
        resp = self.client.get("/")
        self.assertEqual(resp.status_code, 200)
        self.assertIn("DataChat", resp.text)

        health = self.client.get("/api/health")
        self.assertEqual(health.status_code, 200)
        self.assertEqual(health.json()["status"], "ok")

    def test_demo_database_and_schema_loaded(self):
        dbs = self.client.get("/api/databases").json()["databases"]
        self.assertTrue(any(d["id"] == "demo" for d in dbs))

        schema = self.client.get("/api/schema/demo").json()["tables"]
        self.assertIn("customers", schema)
        self.assertIn("orders", schema)
        self.assertIn("products", schema)

    def test_sql_safety_blocks_mutations_and_multi_statements(self):
        with self.assertRaises(ValueError):
            validate_readonly_sql("DROP TABLE orders")
        with self.assertRaises(ValueError):
            validate_readonly_sql("SELECT 1; DELETE FROM orders")
        with self.assertRaises(ValueError):
            validate_readonly_sql("UPDATE customers SET segment='VIP'")
        self.assertEqual(
            validate_readonly_sql("SELECT name, total_amount FROM orders;"),
            "SELECT name, total_amount FROM orders",
        )

    def test_csv_upload_creates_queryable_database(self):
        csv_data = b"region,sales\nNorth,1200\nSouth,1850\n"
        resp = self.client.post(
            "/api/upload",
            files={"file": ("regional_sales.csv", csv_data, "text/csv")},
        )
        self.assertEqual(resp.status_code, 200)
        payload = resp.json()
        self.assertIn("regional_sales", payload["tables"])

    @patch("app.main.answer_database_question")
    def test_query_endpoint_returns_rows_and_chart(self, mock_answer):
        mock_answer.return_value = QueryResponse(
            question="Revenue by category",
            sql="SELECT p.category, SUM(oi.line_total) AS revenue FROM order_items oi JOIN products p ON oi.product_id = p.id GROUP BY p.category",
            explanation="Sums order item totals grouped by product category.",
            columns=["category", "revenue"],
            rows=[{"category": "Services", "revenue": 57000.0}, {"category": "Software", "revenue": 39500.0}],
            row_count=2,
            elapsed_ms=1.2,
            chart=ChartConfig(type="bar", x_key="category", y_keys=["revenue"], title="Revenue by Category"),
            follow_ups=["Compare profit by category", "Top 5 products in Services"],
        )
        resp = self.client.post(
            "/api/query",
            json={
                "question": "Sabse zyada revenue kis category me hai?",
                "db_id": "demo",
                "history": [{"question": "Total orders", "sql": "SELECT COUNT(*) FROM orders", "explanation": "12 orders"}],
            },
        )
        self.assertEqual(resp.status_code, 200)
        data = resp.json()
        self.assertEqual(data["row_count"], 2)
        self.assertEqual(data["chart"]["type"], "bar")
        self.assertEqual(len(data["follow_ups"]), 2)

    def test_sample_rows_returns_rows_for_demo_tables(self):
        samples = get_sample_rows("demo", limit=2)
        self.assertIn("orders", samples)
        self.assertEqual(len(samples["orders"]), 2)


if __name__ == "__main__":
    unittest.main()
