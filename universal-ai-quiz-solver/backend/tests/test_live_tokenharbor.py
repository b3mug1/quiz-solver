"""Optional smoke test: run only when TOKENHARBOR_API_KEY is configured."""

import asyncio
import os

import pytest
from app.schemas.question import Question
from app.services.tokenharbor_service import TokenHarborService


@pytest.mark.skipif(not os.getenv("TOKENHARBOR_API_KEY"), reason="TOKENHARBOR_API_KEY not configured")
def test_live_tokenharbor():
    question = Question(id="live-smoke", text="What is 2 + 2?", question_type="single_choice",
                        options=[{"id": "A", "text": "3"}, {"id": "B", "text": "4"}])
    service = TokenHarborService(
        os.environ["TOKENHARBOR_API_KEY"],
        os.getenv("TOKENHARBOR_MODEL", "deepseek-v4.1-flash:free"),
        os.getenv("TOKENHARBOR_BASE_URL", "https://tokenharbor.ai/v1"),
    )
    answer = asyncio.run(service.solve(question))
    assert answer.selected_option_ids == ["B"]
