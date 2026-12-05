"""Run a command while holding an exclusive POSIX advisory lock.

    python deploy/locked.py /tmp/chessics-maia-wave2.engine.lock -- <command> [args...]

The lock (fcntl.lockf, LOCK_EX) is taken before the command starts and held
until it has exited, so a job that starts the Maia service holds it through
the service's shutdown too. It blocks until the lock is free; it never steals
it. Every real engine job (Maia, ONNX Runtime, Stockfish) in the Maia Wave 2
worktrees goes through /tmp/chessics-maia-wave2.engine.lock; full-suite and
build jobs through /tmp/chessics-maia-wave2.build.lock.
"""

from __future__ import annotations

import fcntl
import os
import subprocess
import sys


def main(argv: list[str]) -> int:
    if len(argv) < 3 or argv[1] != "--":
        print("usage: locked.py <lockfile> -- <command> [args...]", file=sys.stderr)
        return 2
    path, command = argv[0], argv[2:]
    fd = os.open(path, os.O_RDWR | os.O_CREAT, 0o644)
    try:
        fcntl.lockf(fd, fcntl.LOCK_EX)
        print(f"[locked] holding {path}", file=sys.stderr, flush=True)
        return subprocess.call(command)
    finally:
        os.close(fd)  # closing the descriptor releases the lock


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
