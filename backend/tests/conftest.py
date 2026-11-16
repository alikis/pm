import os
import tempfile
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

# Fake Next.js export so tests don't depend on a frontend build.
_static = Path(tempfile.mkdtemp())
(_static / "index.html").write_text("<!doctype html><title>Kanban Studio</title>")
(_static / "_next" / "static").mkdir(parents=True)
(_static / "_next" / "static" / "app.js").write_text("console.log('ok');")
os.environ["STATIC_DIR"] = str(_static)

from app.main import app  # noqa: E402


@pytest.fixture(autouse=True)
def temp_db(tmp_path, monkeypatch):
    path = tmp_path / "test.db"
    monkeypatch.setenv("DB_PATH", str(path))
    return path


@pytest.fixture
def client():
    """Signed-in client with the app lifespan (DB init) running."""
    with TestClient(app) as client:
        client.post("/api/auth/login", json={"username": "user", "password": "password"})
        yield client
