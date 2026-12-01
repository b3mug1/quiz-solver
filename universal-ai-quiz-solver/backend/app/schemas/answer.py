from typing import Literal

from pydantic import BaseModel, Field

from app.schemas.question import Option, QuestionType


class Answer(BaseModel):
    question_id: str
    question_type: QuestionType
    selected_option_ids: list[str] = Field(default_factory=list)
    text_answer: str | None = None
    explanation: str = Field(max_length=8000)
    confidence: float = Field(ge=0, le=1)
    status: Literal["solved", "uncertain", "error"]
    error: str | None = None
    cached: bool = False
    input_tokens: int | None = None
    output_tokens: int | None = None


class BatchResponse(BaseModel):
    answers: list[Answer]


class ExtractedAnswer(BaseModel):
    question_text: str = Field(max_length=12000)
    question_type: QuestionType = "single_choice"
    options: list[Option] = Field(default_factory=list)
    selected_option_ids: list[str] = Field(default_factory=list)
    selected_option_texts: list[str] = Field(default_factory=list)
    text_answer: str | None = None
    explanation: str = Field(default="", max_length=8000)
    confidence: float = Field(default=0.0, ge=0, le=1)
    status: Literal["solved", "uncertain", "error"] = "solved"


class ExtractSolveResponse(BaseModel):
    items: list[ExtractedAnswer] = Field(default_factory=list)
    input_tokens: int | None = None
    output_tokens: int | None = None
