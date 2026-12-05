"""scripts/deploy-maia-nest.sh against a fake ssh: markers decide, never exit codes."""
from __future__ import annotations

import io
import hashlib
import json
import os
import re
import shlex
import shutil
import urllib.request
import subprocess
from pathlib import Path

import pytest

REPO = Path(__file__).resolve().parents[3]
SCRIPT = REPO / "scripts" / "deploy-maia-nest.sh"
FAKE = Path(__file__).with_name("fake_ssh.py")
WEIGHTS = b"not the real weights, just bytes for the test\n" * 1000


def git(cwd, *args):
    subprocess.run(["git", "-c", "user.name=t", "-c", "user.email=t@t", *args], cwd=cwd, check=True,
                   capture_output=True)


@pytest.fixture
def repo(tmp_path):
    root = tmp_path / "repo"
    (root / "scripts").mkdir(parents=True)
    shutil.copy(SCRIPT, root / "scripts" / SCRIPT.name)
    svc = root / "maia-service"
    shutil.copytree(REPO / "maia-service" / "deploy", svc / "deploy",
                    ignore=shutil.ignore_patterns("tests", "__pycache__"))
    shutil.copy(REPO / "maia-service" / ".gitignore", svc / ".gitignore")
    (svc / "app").mkdir()
    (svc / "app" / "main.py").write_text("x = 1\n")
    (svc / "requirements.txt").write_text("maia2==0.11.0\n")
    (svc / "deploy" / "weights.sha256").write_text(hashlib.sha256(WEIGHTS).hexdigest() + "  rapid_model.pt\n")
    (svc / "maia2_models").mkdir()
    (svc / "maia2_models" / "rapid_model.pt").write_bytes(WEIGHTS)
    (svc / ".env").write_text("MAIA_TOKEN=secret\n")  # untracked: must never be sent
    (root / ".gitignore").write_text("maia-service/.env\n")
    git(root, "init", "-q")
    git(root, "add", "-A")
    git(root, "commit", "-qm", "init")
    bindir = tmp_path / "bin"
    bindir.mkdir()
    (bindir / "ssh").symlink_to(FAKE)
    return root, bindir, tmp_path / "ssh.log"


def run(repo, **env):
    root, bindir, log = repo
    e = {**os.environ, "PATH": f"{bindir}:{os.environ['PATH']}", "FAKE_SSH_LOG": str(log), **env}
    e.pop("NEST_HOST", None) if "NEST_HOST" not in env else None
    p = subprocess.run(["bash", str(root / "scripts" / SCRIPT.name)], cwd=root, env=e,
                       capture_output=True, text=True, timeout=60)
    calls = [json.loads(l) for l in log.read_text().splitlines()] if log.exists() else []
    return p, calls


def steps(calls):
    return [c["step"] for c in calls]


def test_swap_health_requires_matching_runtime_sha(repo, monkeypatch):
    _, calls = run(repo)
    swap = next(c["argv"][-1] for c in calls if c["step"] == "deploy")
    probe = next(line for line in swap.splitlines() if "/health" in line)
    code = shlex.split(probe)[3]
    pin = hashlib.sha256(WEIGHTS).hexdigest()
    for model, sha, status in [("maia2-rapid", pin, 0), ("maia2-rapid", "0" * 64, 1),
                               ("maia2-blitz", pin, 1), ("maia2-rapid", None, 1)]:
        reply = json.dumps({"ok": True, "model": model, "weights_sha": sha}).encode()
        monkeypatch.setattr(urllib.request, "urlopen", lambda *a, **kw: io.BytesIO(reply))
        with pytest.raises(SystemExit) as result:
            exec(code, {})
        assert result.value.code == status


def test_success_when_every_ssh_exits_255(repo):
    p, calls = run(repo)
    assert p.returncode == 0, p.stderr
    assert steps(calls) == ["preflight", "weights", "build", "deploy"]
    assert "Deployed maia-service" in p.stdout
    assert "NEST_MAIA_DEPLOY_OK" not in p.stdout  # markers are swallowed


def test_exit_zero_without_markers_is_a_failure(repo):
    p, calls = run(repo, FAKE_EXIT="0", FAKE_NO_MARKERS="1")
    assert p.returncode == 1
    assert steps(calls) == ["preflight"]


def test_weights_not_resent_when_nest_has_them(repo):
    sha = hashlib.sha256(WEIGHTS).hexdigest()
    p, calls = run(repo, FAKE_REMOTE_SHA=sha)
    assert p.returncode == 0, p.stderr
    assert steps(calls) == ["preflight", "build", "deploy"]


def test_wrong_remote_weights_are_replaced(repo):
    p, calls = run(repo, FAKE_REMOTE_SHA="0" * 64)
    assert p.returncode == 0
    w = [c for c in calls if c["step"] == "weights"][0]
    assert w["stdin_sha"] == hashlib.sha256(WEIGHTS).hexdigest()
    assert w["stdin_bytes"] == len(WEIGHTS)


@pytest.mark.parametrize("problem", ["no /etc/chessics/maia.env", "MAIA_TOKEN is missing or blank",
                                     "uv is not installed"])
def test_preflight_problem_changes_nothing(repo, problem):
    p, calls = run(repo, FAKE_PROBLEM=problem)
    assert p.returncode == 1
    assert steps(calls) == ["preflight"]
    assert problem in p.stdout


def test_problem_line_fails_even_with_the_marker(repo):
    p, calls = run(repo, FAKE_PROBLEM="maia.env must be root-owned, mode 600", FAKE_PROBLEM_WITH_MARKER="1")
    assert p.returncode == 1
    assert steps(calls) == ["preflight"]


def test_low_memory_changes_nothing(repo):
    p, calls = run(repo, FAKE_MEM="999")
    assert p.returncode == 1
    assert steps(calls) == ["preflight"]
    assert "999 MB available" in p.stderr


def test_bad_local_weights_are_not_sent(repo):
    root, _, _ = repo
    (root / "maia-service" / "maia2_models" / "rapid_model.pt").write_bytes(b"tampered")
    p, calls = run(repo)
    assert p.returncode == 1
    assert steps(calls) == ["preflight"]
    assert "Not sending it" in p.stderr


def test_missing_local_weights_stop(repo):
    p, calls = run(repo, MAIA_WEIGHTS_FILE="/nonexistent/rapid_model.pt")
    assert p.returncode == 1
    assert steps(calls) == ["preflight"]


def test_weights_failure_stops_before_build(repo):
    p, calls = run(repo, FAKE_WEIGHTS_FAIL="1")
    assert p.returncode == 1
    assert steps(calls) == ["preflight", "weights"]


def test_build_failure_stops_before_swap(repo):
    p, calls = run(repo, FAKE_BUILD_FAIL="1")
    assert p.returncode == 1
    assert steps(calls) == ["preflight", "weights", "build"]
    assert "not touched" in p.stderr


def test_failure_guidance_preserves_the_live_install(repo):
    p, calls = run(repo, FAKE_DEPLOY_FAIL="1")
    assert p.returncode == 1
    assert "rm -rf /opt/chessics/maia" not in p.stderr
    assert "/opt/chessics/maia.recovery" in p.stderr
    assert "DEPLOYED_COMMIT" in p.stderr


def test_uncommitted_changes_refuse_before_ssh(repo):
    root, _, _ = repo
    (root / "maia-service" / "app" / "main.py").write_text("x = 2\n")
    p, calls = run(repo)
    assert p.returncode == 1
    assert calls == []


def test_only_committed_service_files_are_sent(repo):
    p, calls = run(repo)
    names = [c for c in calls if c["step"] == "build"][0]["tar_names"]
    assert "maia-service/app/main.py" in names
    assert all(n == "maia-service" or n.startswith("maia-service/") for n in names)
    assert not any(n.endswith((".pt", ".env")) or "/.venv" in n or "maia2_models" in n for n in names)


def test_nest_host_override(repo):
    p, calls = run(repo, NEST_HOST="other-nest")
    assert p.returncode == 0
    assert {c["host"] for c in calls} == {"other-nest"}


def test_script_never_stops_or_restarts_the_worker():
    text = SCRIPT.read_text()
    assert not re.search(r"systemctl\s+(stop|start|restart|disable|enable|kill)[^\n]*chessics-worker", text)
    assert "is-active --quiet chessics-worker" in text


def test_script_never_downloads_weights_from_drive():
    text = SCRIPT.read_text()
    assert "drive.google" not in text and "fetch_weights.py --" not in text
    assert "MAIA_ALLOW_DOWNLOAD" not in text


@pytest.mark.parametrize("failure", ["install", "stop", "mv"])
def test_failed_swap_step_stops_before_next_step(repo, tmp_path, failure):
    # Exercise the recorded shell fragment against a temporary installation.
    # systemctl, install and mv are all local stand-ins. No host is contacted.
    p, calls = run(repo)
    assert p.returncode == 0
    command = next(c["argv"][-1] for c in calls if c["step"] == "deploy")
    swap = command.split("  ok=", 1)[0]
    stage = tmp_path / "stage"
    (stage / "maia").mkdir(parents=True)
    (stage / "maia.new").mkdir()
    swap = swap.replace("/opt/chessics", str(stage)).replace("/etc/systemd/system", str(stage))
    stub = '''
install() { [ "$FAIL_STEP" != install ]; }
systemctl() { [ "$1" != stop ] || [ "$FAIL_STEP" != stop ]; }
mv() { [ "$FAIL_STEP" != mv ] && command mv "$@"; }
'''
    result = subprocess.run(["bash", "-c", stub + swap + "\necho advanced-to-health-check"],
                            env={**os.environ, "FAIL_STEP": failure}, capture_output=True, text=True)
    assert "advanced-to-health-check" not in result.stdout
    assert (stage / "maia").is_dir()

def test_failed_start_preserves_install_unit_and_weights_across_retry(repo, tmp_path):
    p, calls = run(repo)
    assert p.returncode == 0
    stage = tmp_path / "host"
    live = stage / "maia"
    live.mkdir(parents=True)
    (live / "DEPLOYED_COMMIT").write_text("working")
    unit = stage / "chessics-maia.service"
    unit.write_text("working unit")
    weights = stage / "maia-weights" / "rapid_model.pt"
    weights.parent.mkdir()
    weights.write_bytes(b"previous weights")

    def fragment(step):
        cmd = next(c["argv"][-1] for c in calls if c["step"] == step)
        return cmd.replace("/opt/chessics", str(stage)).replace("/etc/systemd/system", str(stage))

    # Run only shell file operations in the sandbox, with a fake systemctl.
    # The upload checks the real SHA of synthetic bytes in the fake ssh fixture.
    upload = subprocess.run(["bash", "-c", fragment("weights")], input=WEIGHTS, capture_output=True)
    assert b"NEST_WEIGHTS_OK" in upload.stdout
    assert weights.read_bytes() == b"previous weights"
    swap = fragment("deploy").split("  ok=", 1)[0]
    cmd = 'systemctl() { [ "$1" != start ]; }\n' + swap
    for _ in range(2):
        (stage / "maia.new" / "deploy").mkdir(parents=True, exist_ok=True)
        (stage / "maia.new" / "DEPLOYED_COMMIT").write_text("candidate")
        (stage / "maia.new" / "deploy" / unit.name).write_text("candidate unit")
        assert subprocess.run(["bash", "-c", cmd], capture_output=True).returncode != 0
        assert weights.read_bytes() == WEIGHTS
        backup = stage / "maia.recovery"
        assert (backup / "install" / "DEPLOYED_COMMIT").read_text() == "working"
        assert (backup / unit.name).read_text() == "working unit"
        assert (backup / "rapid_model.pt").read_bytes() == b"previous weights"
