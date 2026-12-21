from typing import Any, Optional
from pydantic import BaseModel, Field


class HistoryTurn(BaseModel):
    question: str
    sql: str = ""
    explanation: str = ""


class QueryRequest(BaseModel):
    question: str
    db_id: str = "demo"
    history: list[HistoryTurn] = Field(default_factory=list)


class ConnectRequest(BaseModel):
    name: str = "Custom DB"
    connection_url: str


class ChartConfig(BaseModel):
    type: str = "bar"  # bar | line | pie | doughnut | none
    x_key: Optional[str] = None
    y_keys: list[str] = Field(default_factory=list)
    title: str = ""


class QueryResponse(BaseModel):
    question: str
    sql: str
    explanation: str
    columns: list[str] = Field(default_factory=list)
    rows: list[dict[str, Any]] = Field(default_factory=list)
    row_count: int = 0
    elapsed_ms: float = 0.0
    chart: ChartConfig = Field(default_factory=ChartConfig)
    follow_ups: list[str] = Field(default_factory=list)
