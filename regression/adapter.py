"""Replay the exact historical validator snapshot and actual corrected validator."""
import importlib.util
import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
import validators


class IntSub(int):
    pass


class StrSub(str):
    pass


def before():
    match = importlib.util.spec_from_file_location("validators_before", ROOT/"regression"/"validators_before.py")
    module = importlib.util.module_from_spec(match)
    match.loader.exec_module(module)
    return module


def evaluate_case(*, prompt, vars, test, provider):
    module = before() if provider["id"] == "historical_omega_validator" else validators
    data = vars["value"]
    if vars.get("subtype") == "int":
        data = IntSub(data)
    if vars.get("subtype") == "str":
        data = StrSub(data)
    fn = getattr(module, vars["validator"])
    return json.dumps({"valid": bool(fn(data))})
