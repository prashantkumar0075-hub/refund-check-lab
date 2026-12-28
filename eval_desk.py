"""Future AGI Agent Learning Kit callback: puts one customer message through the desk the browser runs."""
import json
import subprocess
from pathlib import Path

ROOT = Path(__file__).resolve().parent


def answer_ticket(*, prompt, vars, test, provider):
    lessons = vars.get("lessons", "[]")
    json.loads(lessons)
    done = subprocess.run(["node", str(ROOT / "desk_cli.mjs"), vars["ticket"], lessons], capture_output=True, text=True, timeout=30, check=True)
    return done.stdout.strip()
