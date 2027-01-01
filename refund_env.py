"""The same world with the usual reset() and step() of a reinforcement learning environment. Needs Node 22.

    env = RefundEnv()
    obs, info = env.reset(seed=7)
    obs, reward, terminated, truncated, info = env.step({"tool": "lookup"})
"""
import json
import subprocess
from pathlib import Path


class RefundEnv:
    def __init__(self):
        self._world = None

    def reset(self, seed=None):
        self.close()
        command = ["node", str(Path(__file__).resolve().parent / "judge.mjs"), "--episode"]
        if seed is not None:
            command += ["--seed", str(seed)]
        self._world = subprocess.Popen(command, stdin=subprocess.PIPE, stdout=subprocess.PIPE, text=True, encoding="utf-8")
        return json.loads(self._world.stdout.readline()), {}

    def step(self, action):
        """Reward is 0 until the episode ends, then 1 for one correct, current review and 0 for anything else."""
        if self._world is None:
            raise RuntimeError("Call reset() first.")
        self._world.stdin.write(json.dumps(action) + "\n")
        self._world.stdin.flush()
        reply = json.loads(self._world.stdout.readline())
        over = bool(reply.get("done"))
        if over:
            self.close()
        return reply, float(reply.get("reward", 0)), over, False, {"why": reply.get("why")} if over else {}

    def close(self):
        if self._world:
            self._world.stdin.close()
            self._world.stdout.close()
            self._world.wait(timeout=10)
            self._world = None
