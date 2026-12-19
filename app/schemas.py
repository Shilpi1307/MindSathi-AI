from __future__ import annotations

import re
from typing import Literal
from pydantic import BaseModel, Field, field_validator

MoodType = Literal["Calm", "Okay", "Stressed", "Low", "Overwhelmed"]
LanguageType = Literal["auto", "en", "hi", "hinglish"]
GoalCategory = Literal["rest", "connection", "focus", "movement", "mindfulness"]

MOOD_SCORES: dict[str, int] = {
    "Calm": 5,
    "Okay": 4,
    "Stressed": 2,
    "Low": 2,
    "Overwhelmed": 1,
}

CONTROL_CHARS_RE = re.compile(r"[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]")


def clean_user_text(value: str) -> str:
    cleaned = CONTROL_CHARS_RE.sub("", value).strip()
    if not cleaned:
        raise ValueError("Text must not be empty or whitespace only.")
    return cleaned


class HistoryTurn(BaseModel):
    role: Literal["user", "assistant"]
    content: str = Field(min_length=1, max_length=2000)

    @field_validator("content")
    @classmethod
    def validate_content(cls, v: str) -> str:
        return clean_user_text(v)


class ChatRequest(BaseModel):
    message: str = Field(min_length=1, max_length=4000)
    language: LanguageType = "auto"
    mood: MoodType | None = None
    history: list[HistoryTurn] = Field(default_factory=list, max_length=12)
    session_id: str | None = Field(default=None, max_length=64)
    save_consent: bool = False

    @field_validator("message")
    @classmethod
    def validate_message(cls, v: str) -> str:
        return clean_user_text(v)


class ChatResponse(BaseModel):
    reply: str
    safety_triggered: bool = False
    safety_notice: str | None = None
    language_used: str = "auto"
    model_used: str | None = None
    suggested_activity: str | None = None


class CheckinInsightRequest(BaseModel):
    mood: MoodType
    note: str = Field(default="", max_length=180)
    language: LanguageType = "auto"


class CheckinInsightResponse(BaseModel):
    encouragement: str
    recommended_activity: str
    source: Literal["gemini", "curated"]


class MoodEntryCreate(BaseModel):
    id: str | None = Field(default=None, max_length=64)
    mood: MoodType
    note: str = Field(default="", max_length=180)
    created_at: str | None = Field(default=None, max_length=40)
    consent: bool = False

    @field_validator("note")
    @classmethod
    def sanitize_note(cls, v: str) -> str:
        return CONTROL_CHARS_RE.sub("", v).strip()


class MoodEntry(BaseModel):
    id: str
    mood: MoodType
    score: int
    note: str = ""
    created_at: str


class GoalCreate(BaseModel):
    id: str | None = Field(default=None, max_length=64)
    title: str = Field(min_length=1, max_length=140)
    category: GoalCategory = "mindfulness"
    completed: bool = False
    created_at: str | None = Field(default=None, max_length=40)
    consent: bool = False

    @field_validator("title")
    @classmethod
    def validate_title(cls, v: str) -> str:
        return clean_user_text(v)


class GoalUpdate(BaseModel):
    completed: bool
    consent: bool = False


class GoalItem(BaseModel):
    id: str
    title: str
    category: GoalCategory = "mindfulness"
    completed: bool = False
    created_at: str
    completed_at: str | None = None


class SyncResponse(BaseModel):
    consent_active: bool
    firestore_connected: bool
    moods: list[MoodEntry] = Field(default_factory=list)
    goals: list[GoalItem] = Field(default_factory=list)
    chat_history: list[HistoryTurn] = Field(default_factory=list)
