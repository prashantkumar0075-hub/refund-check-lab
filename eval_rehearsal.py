"""Future AGI ALK adapter: read-only evaluator runs one synthetic tool-world case.
Expected labels never leave the environment or enter an agent prompt.
The answer-only negative control deliberately copies the local oracle to prove
that even perfect-looking prose cannot satisfy the environment state gate.
"""
from pathlib import Path
import subprocess
ROOT=Path(__file__).resolve().parent

def run(vars, provider):
 return subprocess.run(['node',str(ROOT/'rehearsal-cli.mjs'),vars['kind'],str(vars['seed']),provider],capture_output=True,text=True,check=True,timeout=15).stdout.strip()
def good(*,prompt,vars,test,provider): return run(vars,'good')
def noop(*,prompt,vars,test,provider): return run(vars,'noop')
def answer_only(*,prompt,vars,test,provider): return run(vars,'answer_only')
