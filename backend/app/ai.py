from anthropic import Anthropic
from fastapi import APIRouter, Depends

from app.auth import current_user

# Cheapest current model, chosen to keep API cost low.
MODEL = "claude-haiku-5-5"

router = APIRouter(prefix="/api/ai")


def client() -> Anthropic:
    # Reads ANTHROPIC_API_KEY from the environment.
    return Anthropic()


def ask(prompt: str) -> str:
    response = client().messages.create(
        model=MODEL,
        max_tokens=1024,  # room for thinking plus a short answer
        output_config={"effort": "low"},
        messages=[{"role": "user", "content": prompt}],
    )
    # Thinking blocks may come first; the answer is in the text blocks.
    return "".join(block.text for block in response.content if block.type == "text")


# Temporary connectivity check; removed in Part 9.
@router.post("/test")
def ai_test(_: str = Depends(current_user)):
    return {"answer": ask("What is 2+2? Reply with just the number.")}
