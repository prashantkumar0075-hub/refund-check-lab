"""Genuine ALK callable: evaluates the actual agent against a named local fixture."""
import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent
# ALK loads callbacks by file path, without necessarily adding cwd to sys.path.
sys.path.insert(0, str(ROOT))
from fixtures import cases
from refund_check import analyze, load_case


def evaluate_case(*, prompt, vars, test, provider):
    name = vars["case"]
    if name not in cases():
        raise ValueError("Unknown fixture")
    return json.dumps(analyze(load_case(ROOT / "fixtures" / (name + ".json"))), sort_keys=True)
