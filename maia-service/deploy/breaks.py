"""Deliberate breaks of the Nest hosting files; each must fail deploy/tests.

    cd maia-service && .venv/bin/python deploy/breaks.py [name-filter]

Applies one break, runs pytest on deploy/tests, restores the file (also on error).
No engine runs: the tests use a fake ssh and parse files.
"""
from __future__ import annotations

import subprocess
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
REPO = HERE.parents[1]
SCRIPT = REPO / "scripts" / "deploy-maia-nest.sh"
UNIT = HERE / "chessics-maia.service"
LOCKED = HERE / "locked.py"
ENV = HERE / "maia.env.example"
SHA = HERE / "weights.sha256"
TEST = HERE / "tests" / "test_unit_and_lock.py"

BREAKS = [
    ("exit code trusted at preflight", SCRIPT, "if grep -q '^NEST_MAIA_PROBLEM' <<<\"$out\" || ! grep -q '^NEST_MAIA_PREFLIGHT_OK$' <<<\"$out\"; then", "if grep -q '^NEST_MAIA_PROBLEM' <<<\"$out\"; then"),
    ("problem line ignored", SCRIPT, "if grep -q '^NEST_MAIA_PROBLEM' <<<\"$out\" || ! grep", "if ! grep"),
    ("memory floor dropped", SCRIPT, '[ "$avail" -lt 1000 ]', '[ "$avail" -lt 10 ]'),
    ("local weights sha unchecked", SCRIPT, 'if [ "$have" != "$want" ]; then', 'if false; then'),
    ("weights always resent", SCRIPT, 'if [ "$remote_sha" != "$want" ]; then', 'if true; then'),
    ("weights never sent", SCRIPT, 'if [ "$remote_sha" != "$want" ]; then', 'if false; then'),
    ("weights marker unchecked", SCRIPT, "if ! grep -q '^NEST_WEIGHTS_OK$' <<<\"$out\"; then", "if false; then"),
    ("build marker unchecked", SCRIPT, "if ! grep -q '^NEST_MAIA_BUILD_OK$' <<<\"$out\"; then", "if false; then"),
    ("swap continues after failure", SCRIPT, 'set -e\n  since=', 'since='),
    ("deploy marker unchecked", SCRIPT, "if ! grep -q '^NEST_MAIA_DEPLOY_OK$' <<<\"$out\"; then", "if false; then"),
    ("uncommitted changes allowed", SCRIPT, 'if [ -n "$(git status --porcelain maia-service)" ]; then', 'if false; then'),
    ("working tree sent instead of HEAD", SCRIPT, "git archive --format=tar HEAD maia-service |", "tar -cf - maia-service |"),
    ("host hard-coded", SCRIPT, 'NEST_HOST=${NEST_HOST:-nest}', 'NEST_HOST=nest'),
    ("worker restarted", SCRIPT, "systemctl stop chessics-maia 2>/dev/null", "systemctl restart chessics-worker; systemctl stop chessics-maia 2>/dev/null"),
    ("drive download at deploy", SCRIPT, "uv venv --quiet", "MAIA_ALLOW_DOWNLOAD=1 uv venv --quiet"),
    ("rollback hint dropped", SCRIPT, "check service health and DEPLOYED_COMMIT", "check service health"),
    ("binds every interface", UNIT, "--host 127.0.0.1", "--host 0.0.0.0"),
    ("two uvicorn workers", UNIT, "--workers 1", "--workers 2"),
    ("port of the shim", UNIT, "--port 8318", "--port 8317"),
    ("threads unpinned", UNIT, "Environment=MAIA_THREADS=1\n", ""),
    ("download allowed", UNIT, "Environment=MAIA_MODEL_TYPE=rapid", "Environment=MAIA_MODEL_TYPE=rapid\nEnvironment=MAIA_ALLOW_DOWNLOAD=1"),
    ("runs as root", UNIT, "User=chessics", "User=root"),
    ("memory cap too small to load", UNIT, "MemoryMax=800M", "MemoryMax=512M"),
    ("memory cap crowds the worker", UNIT, "MemoryMax=800M", "MemoryMax=1500M"),
    ("caps overfill the container", UNIT, "MemoryMax=800M", "MemoryMax=900M"),
    ("throttled below the load size", UNIT, "MemoryHigh=768M", "MemoryHigh=700M"),
    ("worker cap left at 1500M", TEST, "WORKER_CAP_MB = 900", "WORKER_CAP_MB = 1500"),
    ("network open", UNIT, "IPAddressDeny=any", "IPAddressDeny="),
    ("cpu unbounded", UNIT, "CPUQuota=100%", "CPUQuota=200%"),
    ("token committed", ENV, "MAIA_TOKEN=\n", "MAIA_TOKEN=abc123\n"),
    ("wrong pinned sha", SHA, "65aae846", "65aae847"),
    ("lock not taken", LOCKED, "        fcntl.lockf(fd, fcntl.LOCK_EX)\n", ""),
    ("lock non-blocking steal", LOCKED, "fcntl.lockf(fd, fcntl.LOCK_EX)", "fcntl.lockf(fd, fcntl.LOCK_SH)"),
    ("exit code lost", LOCKED, "return subprocess.call(command)", "subprocess.call(command); return 0"),
]


def main() -> int:
    only = sys.argv[1] if len(sys.argv) > 1 else ""
    caught = survived = 0
    for name, path, old, new in BREAKS:
        if only and only not in name:
            continue
        text = path.read_text()
        if old not in text:
            print(f"SKIP     {name}: pattern not found in {path.name}")
            survived += 1
            continue
        try:
            path.write_text(text.replace(old, new, 1))
            r = subprocess.run([sys.executable, "-m", "pytest", "-q", "-x", "deploy/tests"],
                               cwd=HERE.parent, capture_output=True, text=True)
            if r.returncode != 0:
                print(f"CAUGHT   {name}")
                caught += 1
            else:
                print(f"SURVIVED {name}")
                survived += 1
        finally:
            path.write_text(text)
    print(f"{caught} caught, {survived} survived")
    return 0 if survived == 0 else 1


if __name__ == "__main__":
    sys.exit(main())
