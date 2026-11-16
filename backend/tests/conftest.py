import os
import tempfile
from pathlib import Path

# Fake Next.js export so tests don't depend on a frontend build.
_static = Path(tempfile.mkdtemp())
(_static / "index.html").write_text("<!doctype html><title>Kanban Studio</title>")
(_static / "_next" / "static").mkdir(parents=True)
(_static / "_next" / "static" / "app.js").write_text("console.log('ok');")
os.environ["STATIC_DIR"] = str(_static)
