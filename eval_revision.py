"""Future AGI ALK provider adapters, running a real local two-process review protocol."""
from pathlib import Path
import subprocess
ROOT=Path(__file__).resolve().parent
def run(vars,mode):
    return subprocess.run(['node',str(ROOT/'revision-benchmark.mjs'),mode,vars['kind'],str(vars['seed'])],capture_output=True,text=True,check=True,timeout=15).stdout.strip()
def good(*,prompt,vars,test,provider):return run(vars,'good')
def noop(*,prompt,vars,test,provider):return run(vars,'noop')
def forged(*,prompt,vars,test,provider):return run(vars,'forged')
def replay(*,prompt,vars,test,provider):return run(vars,'replay')
