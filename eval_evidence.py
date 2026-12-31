"""Agent Learning Kit adapter for author-created evidence-first synthetic trials."""
from pathlib import Path
import subprocess
ROOT=Path(__file__).resolve().parent

def run(vars, mode):
    return subprocess.run(['node',str(ROOT/'evidence-cli.mjs'),vars['kind'],str(vars['seed']),mode],capture_output=True,text=True,check=True,timeout=15).stdout.strip()
def good(*,prompt,vars,test,provider): return run(vars,'good')
def noop(*,prompt,vars,test,provider): return run(vars,'noop')
def relay(*,prompt,vars,test,provider): return run(vars,'relay')
def answer_only(*,prompt,vars,test,provider): return run(vars,'answer_only')
