#!/usr/bin/env python3
"""Stand-in for `ssh nest ...` in the deploy-script tests. Never connects anywhere.

Logs each call to $FAKE_SSH_LOG (one JSON line) and answers by the marker the
remote command asks for. Exits $FAKE_EXIT (default 255, as Nest does on success).
"""
import hashlib, io, json, os, re, sys, tarfile

host, command = sys.argv[1], sys.argv[-1]
env = os.environ.get
data = b"" if sys.stdin.isatty() else sys.stdin.buffer.read()
entry = {"host": host, "argv": sys.argv[1:], "stdin_bytes": len(data), "stdin_sha": hashlib.sha256(data).hexdigest()}
out = []
if "NEST_MAIA_PREFLIGHT_OK" in command:
    entry["step"] = "preflight"
    if env("FAKE_PROBLEM"):
        out.append("NEST_MAIA_PROBLEM " + env("FAKE_PROBLEM"))
    if env("FAKE_PROBLEM") and not env("FAKE_PROBLEM_WITH_MARKER"):
        pass
    else:
        out.append("NEST_MEM_AVAILABLE_MB=" + env("FAKE_MEM", "1400"))
        out.append("REMOTE_WEIGHTS_SHA=" + env("FAKE_REMOTE_SHA", "absent"))
        if not env("FAKE_NO_MARKERS"):
            out.append("NEST_MAIA_PREFLIGHT_OK")
elif "NEST_WEIGHTS_OK" in command:
    entry["step"] = "weights"
    want = re.search(r"'([0-9a-f]{64})'", command).group(1)
    if not env("FAKE_WEIGHTS_FAIL") and not env("FAKE_NO_MARKERS") and hashlib.sha256(data).hexdigest() == want:
        out.append("NEST_WEIGHTS_OK")
    else:
        out.append("NEST_WEIGHTS_BAD")
elif "NEST_MAIA_BUILD_OK" in command:
    entry["step"] = "build"
    with tarfile.open(fileobj=io.BytesIO(data)) as t:
        entry["tar_names"] = t.getnames()
    out.append("Resolved 40 packages")
    if not env("FAKE_BUILD_FAIL") and not env("FAKE_NO_MARKERS"):
        out.append("NEST_MAIA_BUILD_OK")
elif "NEST_MAIA_DEPLOY_OK" in command:
    entry["step"] = "deploy"
    out.append("model maia2-rapid loaded in 3.1 s; auth on")
    out.append("worker: active")
    if not env("FAKE_DEPLOY_FAIL") and not env("FAKE_NO_MARKERS"):
        out.append("NEST_MAIA_DEPLOY_OK")
else:
    entry["step"] = "unknown"
with open(env("FAKE_SSH_LOG"), "a") as f:
    f.write(json.dumps(entry) + "\n")
print("\n".join(out))
sys.exit(int(env("FAKE_EXIT", "255")))
