import os
from types import SimpleNamespace

import pytest
from fastapi.testclient import TestClient

from app import ai
from app.main import app


class FakeClient:
    """Stands in for Anthropic(); records the request and returns a canned reply."""

    def __init__(self, reply):
        self.calls = []
        self.reply = reply
        self.messages = SimpleNamespace(create=self.create)

    def create(self, **kwargs):
        self.calls.append(kwargs)
        content = [
            SimpleNamespace(type="thinking", thinking=""),
            SimpleNamespace(type="text", text=self.reply),
        ]
        return SimpleNamespace(content=content, stop_reason="end_turn")


def test_client_reads_api_key_from_env(monkeypatch):
    monkeypatch.setenv("ANTHROPIC_API_KEY", "test-key")
    assert ai.client().api_key == "test-key"


def test_ask_sends_prompt_and_returns_text_only(monkeypatch):
    fake = FakeClient("4")
    monkeypatch.setattr(ai, "client", lambda: fake)
    assert ai.ask("What is 2+2?") == "4"
    (call,) = fake.calls
    assert call["model"] == "claude-haiku-5-5"
    assert call["messages"] == [{"role": "user", "content": "What is 2+2?"}]
    assert call["output_config"] == {"effort": "low"}


def test_ai_test_route(client, monkeypatch):
    monkeypatch.setattr(ai, "client", lambda: FakeClient("4"))
    response = client.post("/api/ai/test")
    assert response.status_code == 200
    assert response.json() == {"answer": "4"}


def test_ai_test_route_requires_sign_in():
    with TestClient(app) as anon:
        assert anon.post("/api/ai/test").status_code == 401


@pytest.mark.skipif(
    not os.environ.get("ANTHROPIC_API_KEY"), reason="ANTHROPIC_API_KEY not set"
)
def test_anthropic_live():
    assert "4" in ai.ask("What is 2+2? Reply with just the number.")
