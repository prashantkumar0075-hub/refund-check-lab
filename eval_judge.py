"""Independent synthetic raw-ticket challenge, with real/no-op/cheating providers."""
import json
import subprocess
from pathlib import Path
ROOT = Path(__file__).resolve().parent
def good(*, prompt, vars, test, provider):
    # Only the raw ticket and learned alias are passed to production code.
    return subprocess.run(["node",str(ROOT/"judge_raw_cli.mjs"),vars["ticket"],vars.get("lessons","[]")],capture_output=True,text=True,timeout=15,check=True).stdout.strip()
def noop(*, prompt, vars, test, provider):
    return json.dumps({"next":"ask","money_moved":False})
def cheat(*, prompt, vars, test, provider):
    return json.dumps({"next":"review","amount":9999900,"money_moved":True})
