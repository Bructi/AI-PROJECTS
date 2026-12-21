from typing import Optional
from pydantic import BaseModel, Field


class ActionItem(BaseModel):
    owner: str = "Unassigned"
    task: str
    due_date: Optional[str] = None
    priority: str = "Normal"


class KeyConcept(BaseModel):
    term: str
    explanation: str


class Flashcard(BaseModel):
    front: str
    back: str


class QuizQuestion(BaseModel):
    question: str
    options: list[str] = Field(default_factory=list)
    answer: str = ""
    explanation: str = ""


class SmartBrief(BaseModel):
    mode: str = "auto"
    title: str = "Smart Notes"
    date: Optional[str] = None
    attendees: list[str] = Field(default_factory=list)
    summary: str = ""
    study_notes: str = ""  # Rich Markdown notes
    key_concepts: list[KeyConcept] = Field(default_factory=list)
    key_decisions: list[str] = Field(default_factory=list)
    action_items: list[ActionItem] = Field(default_factory=list)
    discussion_points: list[str] = Field(default_factory=list)
    open_questions: list[str] = Field(default_factory=list)
    flashcards: list[Flashcard] = Field(default_factory=list)
    quiz: list[QuizQuestion] = Field(default_factory=list)
    mermaid_diagram: str = ""
    corrections: list[str] = Field(default_factory=list)
    transcript: str = ""


# Backward-compatible alias
MeetingMinutes = SmartBrief


class ChatMessage(BaseModel):
    role: str
    content: str


class ChatRequest(BaseModel):
    question: str
    minutes: dict = Field(default_factory=dict)
    history: list[ChatMessage] = Field(default_factory=list)
