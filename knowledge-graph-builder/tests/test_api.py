import json
import unittest
from unittest.mock import patch
from fastapi.testclient import TestClient

from app.graph import merge_graphs, to_neo4j_cypher
from app.main import app
from app.schemas import GraphEdge, GraphNode, KnowledgeGraph


class KnowledgeGraphTests(unittest.TestCase):
    def setUp(self):
        self.client = TestClient(app)

    def test_index_and_health(self):
        resp = self.client.get("/")
        self.assertEqual(resp.status_code, 200)
        self.assertIn("GraphCraft", resp.text)

        health = self.client.get("/api/health")
        self.assertEqual(health.status_code, 200)
        self.assertEqual(health.json()["status"], "ok")

    @patch("app.main.build_graph_from_text")
    def test_build_graph_from_text_and_merge(self, mock_build):
        mock_build.return_value = KnowledgeGraph(
            title="AI Stack",
            summary="Connects FastAPI and Gemini.",
            nodes=[
                GraphNode(id="fastapi", label="FastAPI", type="Technology", description="Web framework"),
                GraphNode(id="gemini", label="Gemini", type="Technology", description="LLM"),
            ],
            edges=[GraphEdge(source="fastapi", target="gemini", relation="CALLS")],
        )

        resp = self.client.post("/api/build", data={"text": "FastAPI calls Gemini."})
        self.assertEqual(resp.status_code, 200)
        g = resp.json()["graph"]
        self.assertEqual(len(g["nodes"]), 2)
        self.assertEqual(g["edges"][0]["relation"], "CALLS")

        # Test merge
        resp2 = self.client.post(
            "/api/build",
            data={"text": "FastAPI calls Gemini.", "existing_graph": json.dumps(g)},
        )
        self.assertEqual(resp2.status_code, 200)
        self.assertEqual(len(resp2.json()["graph"]["nodes"]), 2)

    @patch("app.main.build_graph_from_url")
    def test_build_graph_from_youtube_url(self, mock_url):
        mock_url.return_value = KnowledgeGraph(
            title="YouTube Graph",
            nodes=[GraphNode(id="rag", label="RAG", type="Concept")],
            edges=[],
        )
        resp = self.client.post("/api/build", data={"url": "https://www.youtube.com/watch?v=abc123"})
        self.assertEqual(resp.status_code, 200)
        self.assertEqual(resp.json()["graph"]["title"], "YouTube Graph")

    @patch("app.main.ask_graph")
    def test_ask_graph_endpoint(self, mock_ask):
        mock_ask.return_value = "**FastAPI** calls **Gemini**."
        g = KnowledgeGraph(
            title="AI Stack",
            nodes=[GraphNode(id="fastapi", label="FastAPI", type="Technology")],
            edges=[],
        )
        resp = self.client.post("/api/ask", json={"question": "What does FastAPI do?", "graph": g.model_dump()})
        self.assertEqual(resp.status_code, 200)
        self.assertIn("FastAPI", resp.json()["answer"])

    def test_neo4j_cypher_export(self):
        g = KnowledgeGraph(
            title="Test",
            nodes=[
                GraphNode(id="a", label="Alpha", type="Concept"),
                GraphNode(id="b", label="Beta", type="Technology"),
            ],
            edges=[GraphEdge(source="a", target="b", relation="USES")],
        )
        cypher = to_neo4j_cypher(g)
        self.assertIn("MERGE (n_a:Concept", cypher)
        self.assertIn("MERGE (a)-[:USES", cypher)

        resp = self.client.post("/api/export/cypher", json={"graph": g.model_dump()})
        self.assertEqual(resp.status_code, 200)
        self.assertIn("MERGE (a)-[:USES", resp.text)


if __name__ == "__main__":
    unittest.main()
