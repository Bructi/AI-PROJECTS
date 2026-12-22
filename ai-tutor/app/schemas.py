from typing import Optional
from pydantic import BaseModel, Field


class LearnerProfile(BaseModel):
    id: str = "default"
    name: str = "Learner"
    goal: str = "Master core concepts deeply"
    learning_style: str = "Clear intuition first, concrete examples, then short step-by-step practice"
    strengths: list[str] = Field(default_factory=list)
    struggles: list[str] = Field(default_factory=list)
    mastery: dict[str, int] = Field(default_factory=dict)
    system_prompt: str = (
        "Adapt to the learner's pace. Start with intuition and a concrete example, "
        "keep steps concise, and end with one quick check-for-understanding question."
    )


class Flashcard(BaseModel):
    front: str
    back: str


class ChatRequest(BaseModel):
    learner_id: str = "default"
    session_id: Optional[str] = None
    message: str


class ProfileUpdateRequest(BaseModel):
    name: Optional[str] = None
    goal: Optional[str] = None
    learning_style: Optional[str] = None
    system_prompt: Optional[str] = None


class CreateLearnerRequest(BaseModel):
    name: str
    goal: str = "Learn effectively"


class CreateSessionRequest(BaseModel):
    learner_id: str = "default"
    title: str = "New study session"
