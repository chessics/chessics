"""The Nest unit file, the env template, the pinned sha, and deploy/locked.py."""
from __future__ import annotations

import fcntl
import os
import re
import subprocess
import sys
from pathlib import Path

import pytest

DEPLOY = Path(__file__).resolve().parents[1]
UNIT = DEPLOY / "chessics-maia.service"
NEST_RAM_MB = 2048
WORKER_PEAK_MB = 550  # §13.17, and `systemctl status` on 25 Nov: peak 547.1M
LOAD_OK_MB = 768  # smallest container limit that started (RESULTS.md)
WORKER_CAP_MB = 900  # the worker's MemoryMax on Nest, lowered by the rollout checklist
OS_HEADROOM_MB = 256  # outside both caps, for the system, sshd and page cache


def unit():
    d: dict[str, list[str]] = {}
    for line in UNIT.read_text().splitlines():
        line = line.strip()
        if not line or line.startswith(("#", "[")):
            continue
        k, _, v = line.partition("=")
        d.setdefault(k, []).append(v)
    return d


def mb(v: str) -> int:
    m = re.fullmatch(r"(\d+)([MG])", v)
    assert m, v
    return int(m.group(1)) * (1024 if m.group(2) == "G" else 1)


def test_binds_loopback_only_one_worker():
    exec_ = unit()["ExecStart"][0]
    assert "--host 127.0.0.1" in exec_ and "0.0.0.0" not in exec_
    assert "--workers 1" in exec_
    assert "--port 8318" in exec_  # 8317 is the worker's Stockfish shim
    assert unit()["IPAddressDeny"] == ["any"] and unit()["IPAddressAllow"] == ["localhost"]


def test_environment():
    env = dict(e.split("=", 1) for e in unit()["Environment"])
    assert env["MAIA_THREADS"] == "1"
    assert env["MAIA_MODEL_DIR"] == "/opt/chessics/maia-weights"
    assert env["MAIA_MODEL_TYPE"] == "rapid"
    assert "MAIA_ALLOW_DOWNLOAD" not in env and "MAIA_TOKEN" not in env
    assert unit()["EnvironmentFile"] == ["/etc/chessics/maia.env"]


def test_not_root():
    assert unit()["User"] == ["chessics"]
    assert unit()["NoNewPrivileges"] == ["yes"] and unit()["ProtectSystem"] == ["strict"]


def test_memory_fits_beside_the_worker():
    hi, mx = mb(unit()["MemoryHigh"][0]), mb(unit()["MemoryMax"][0])
    assert LOAD_OK_MB <= mx
    assert mx + WORKER_PEAK_MB <= NEST_RAM_MB - 512  # leave headroom: no swap on Nest
    assert mx + WORKER_CAP_MB <= NEST_RAM_MB - OS_HEADROOM_MB  # both caps fit at once
    assert WORKER_PEAK_MB < WORKER_CAP_MB
    assert LOAD_OK_MB <= hi < mx  # no throttling below the size known to start
    assert unit()["MemorySwapMax"] == ["0"]


def test_cpu_bounded():
    assert unit()["Nice"] == ["19"]
    assert "/.venv/bin/python -m uvicorn " in unit()["ExecStart"][0]
    assert unit()["CPUQuota"] == ["100%"]


def test_env_template_holds_no_secret():
    lines = [l for l in (DEPLOY / "maia.env.example").read_text().splitlines() if l and not l.startswith("#")]
    assert lines == ["MAIA_TOKEN="]


def test_pinned_sha_is_maia2s_rapid_sha():
    model = pytest.importorskip("maia2.model")
    pinned = (DEPLOY / "weights.sha256").read_text().split()[0]
    assert pinned == model._MODEL_ASSETS["rapid"]["sha256"]


LOCKED = DEPLOY / "locked.py"
PROBE = ("import fcntl,os,sys; fd=os.open(sys.argv[1], os.O_RDWR)\n"
         "try: fcntl.lockf(fd, fcntl.LOCK_EX|fcntl.LOCK_NB)\n"
         "except BlockingIOError: sys.exit(7)\n"
         "sys.exit(0)")


def test_lock_is_held_while_the_command_runs(tmp_path):
    lock = tmp_path / "x.lock"
    p = subprocess.run([sys.executable, str(LOCKED), str(lock), "--", sys.executable, "-c", PROBE, str(lock)])
    assert p.returncode == 7  # a second taker is refused while the command runs


def test_lock_released_after_and_exit_code_passed(tmp_path):
    lock = tmp_path / "x.lock"
    p = subprocess.run([sys.executable, str(LOCKED), str(lock), "--", sys.executable, "-c", "raise SystemExit(3)"])
    assert p.returncode == 3
    fd = os.open(lock, os.O_RDWR)
    fcntl.lockf(fd, fcntl.LOCK_EX | fcntl.LOCK_NB)  # free again
    os.close(fd)


def test_lock_waits_rather_than_steals(tmp_path):
    lock = tmp_path / "x.lock"
    fd = os.open(lock, os.O_RDWR | os.O_CREAT)
    fcntl.lockf(fd, fcntl.LOCK_EX)
    p = subprocess.Popen([sys.executable, str(LOCKED), str(lock), "--", sys.executable, "-c", "pass"])
    with pytest.raises(subprocess.TimeoutExpired):
        p.wait(timeout=1.0)
    os.close(fd)
    assert p.wait(timeout=10) == 0


def test_lock_is_exclusive_against_a_shared_holder(tmp_path):
    lock = tmp_path / "x.lock"
    fd = os.open(lock, os.O_RDWR | os.O_CREAT)
    fcntl.lockf(fd, fcntl.LOCK_SH)
    p = subprocess.Popen([sys.executable, str(LOCKED), str(lock), "--", sys.executable, "-c", "pass"])
    with pytest.raises(subprocess.TimeoutExpired):
        p.wait(timeout=1.0)
    os.close(fd)
    assert p.wait(timeout=10) == 0


def test_usage():
    p = subprocess.run([sys.executable, str(LOCKED), "/tmp/x"], capture_output=True)
    assert p.returncode == 2
