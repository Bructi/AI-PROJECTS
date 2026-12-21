from typing import Optional
from pydantic import BaseModel, Field


class GraphNode(BaseModel):
    id: str
    label: str
    type: str = "Concept"  # Concept, Technology, Person, Organization, Event, Location, Document
    description: str = ""


class GraphEdge(BaseModel):
    source: str
    target: str
    relation: str
    weight: float = 1.0


class KnowledgeGraph(BaseModel):
    title: str = "Knowledge Graph"
    summary: str = ""
    nodes: list[GraphNode] = Field(default_factory=list)
    edges: list[GraphEdge] = Field(default_factory=list)


class AskHistoryTurn(BaseModel):
    role: str
    content: str


class AskGraphRequest(BaseModel):
    question: str
    graph: KnowledgeGraph
    history: list[AskHistoryTurn] = Field(default_factory=list)


class CypherExportRequest(BaseModel):
    graph: KnowledgeGraph
