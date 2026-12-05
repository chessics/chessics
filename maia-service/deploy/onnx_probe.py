"""Does Maia-2 export to ONNX, how big is it, and does it answer the same?

    nice -n 19 python deploy/locked.py /tmp/chessics-maia-wave2.engine.lock -- \
      .venv/bin/python deploy/onnx_probe.py --out-dir /tmp/maia-onnx-probe \
      --json results/onnx.json

Measurement only, for the client-side option in notes/maia-2026-11-24/hosting.md.
The exported files go to --out-dir (outside the repository) and are deleted at
the end unless --keep is given: weights are never committed or sent anywhere.
Positions are bench/positions.txt (Maia self-play plus extremes, no user data).
One thread everywhere (MAIA_THREADS=1, ORT intra_op_num_threads=1).
"""

from __future__ import annotations

import argparse
import hashlib
import json
import math
import os
import platform
import statistics
import sys
import time
from pathlib import Path

os.environ.setdefault("MAIA_THREADS", "1")
sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

import chess  # noqa: E402
import numpy as np  # noqa: E402
import onnx  # noqa: E402
import onnxruntime as ort  # noqa: E402
import torch  # noqa: E402
from onnxruntime.quantization import QuantType, quantize_dynamic  # noqa: E402

from app.maia2_scorer import Maia2Scorer  # noqa: E402

ELOS = [(1100, 1100), (1500, 1500), (1900, 1900)]


def sha256(path: Path) -> str:
    h = hashlib.sha256()
    with path.open("rb") as f:
        for block in iter(lambda: f.read(1 << 20), b""):
            h.update(block)
    return h.hexdigest()


def legal_probs(row, indices) -> np.ndarray:
    z = np.array([row[i] for i in indices], dtype=np.float64)
    z -= z.max()
    e = np.exp(z)
    return e / e.sum()


def pct(xs, q):
    xs = sorted(xs)
    return xs[min(len(xs) - 1, int(math.ceil(q * len(xs))) - 1)]


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--out-dir", required=True)
    ap.add_argument("--json", required=True)
    ap.add_argument("--positions", default="bench/positions.txt")
    ap.add_argument("--keep", action="store_true")
    args = ap.parse_args()

    out = Path(args.out_dir)
    if out.resolve().is_relative_to(Path(__file__).resolve().parents[2]):
        raise SystemExit("--out-dir must be outside the repository")
    out.mkdir(parents=True, exist_ok=True)
    if any(out.iterdir()):
        raise SystemExit("--out-dir must be empty")
    torch.set_num_threads(1)

    scorer = Maia2Scorer(model_type="rapid")
    model = scorer._model
    fens = [l.strip() for l in Path(args.positions).read_text().splitlines() if l.strip()]
    boards = [chess.Board(f) for f in fens]

    x0, es0, eo0, _ = scorer._batch([boards[0]], [1500], [1500])
    fp32 = out / "maia2-rapid.onnx"
    started = time.perf_counter()
    with torch.inference_mode():
        torch.onnx.export(
            model,
            (x0, es0, eo0),
            str(fp32),
            input_names=["boards", "elos_self", "elos_oppo"],
            output_names=["logits_move", "logits_side_info", "logits_value"],
            dynamic_axes={n: {0: "batch"} for n in
                          ["boards", "elos_self", "elos_oppo", "logits_move", "logits_side_info", "logits_value"]},
            opset_version=17,
            dynamo=False,
        )
    export_s = time.perf_counter() - started
    onnx.checker.check_model(str(fp32))
    int8 = out / "maia2-rapid.int8.onnx"
    quantize_dynamic(str(fp32), str(int8), weight_type=QuantType.QInt8)

    def session(path: Path):
        so = ort.SessionOptions()
        so.intra_op_num_threads = 1
        so.inter_op_num_threads = 1
        return ort.InferenceSession(str(path), so, providers=["CPUExecutionProvider"])

    sessions = {"fp32": session(fp32), "int8": session(int8)}
    report: dict = {
        "machine": {"platform": platform.platform(), "machine": platform.machine(),
                    "python": platform.python_version(), "torch": torch.__version__,
                    "onnx": onnx.__version__, "onnxruntime": ort.__version__},
        "weights_sha256": sha256(Path(os.environ.get("MAIA_MODEL_DIR", "./maia2_models")) / "rapid_model.pt"),
        "params": sum(p.numel() for p in model.parameters()),
        "export_seconds": round(export_s, 2),
        "opset": 17,
        "files": {k: {"bytes": p.stat().st_size} for k, p in (("fp32", fp32), ("int8", int8))},
        "positions": len(boards),
        "parity": {},
        "latency_ms_batch1": {},
    }

    for name, sess in sessions.items():
        max_logit, max_p, agree, n, kl = 0.0, 0.0, 0, 0, []
        for elo_s, elo_o in ELOS:
            x, es, eo, enc = scorer._batch(boards, [elo_s] * len(boards), [elo_o] * len(boards))
            with torch.inference_mode():
                ref = model(x, es, eo)[0].numpy().astype(np.float64)
            got = sess.run(["logits_move"], {"boards": x.numpy(), "elos_self": es.numpy(),
                                             "elos_oppo": eo.numpy()})[0].astype(np.float64)
            for r, g, (_, idx, _) in zip(ref, got, enc):
                if not idx:
                    continue
                max_logit = max(max_logit, float(np.abs(r[idx] - g[idx]).max()))
                pr, pg = legal_probs(r, idx), legal_probs(g, idx)
                max_p = max(max_p, float(np.abs(pr - pg).max()))
                kl.append(float(np.sum(pr * (np.log(pr + 1e-300) - np.log(pg + 1e-300)))))
                agree += int(np.argmax(pr) == np.argmax(pg))
                n += 1
        report["parity"][name] = {"scored": n, "top1_agree": agree,
                                  "max_abs_logit_diff": max_logit, "max_abs_prob_diff": max_p,
                                  "median_kl": statistics.median(kl), "max_kl": max(kl)}

    def time_runs(fn):
        for b in boards[:10]:
            fn(b)
        ms = []
        for _ in range(2):
            for b in boards:
                t = time.perf_counter()
                fn(b)
                ms.append((time.perf_counter() - t) * 1000)
        return {"p50": round(statistics.median(ms), 2), "p95": round(pct(ms, 0.95), 2), "n": len(ms)}

    def torch_one(b):
        x, es, eo, _ = scorer._batch([b], [1500], [1500])
        with torch.inference_mode():
            model(x, es, eo)

    def ort_one(sess):
        def f(b):
            x, es, eo, _ = scorer._batch([b], [1500], [1500])
            sess.run(["logits_move"], {"boards": x.numpy(), "elos_self": es.numpy(), "elos_oppo": eo.numpy()})
        return f

    report["latency_ms_batch1"]["torch"] = time_runs(torch_one)
    for name, sess in sessions.items():
        report["latency_ms_batch1"][f"ort_{name}"] = time_runs(ort_one(sess))

    Path(args.json).write_text(json.dumps(report, indent=2) + "\n")
    print(json.dumps(report, indent=2))
    if not args.keep:
        fp32.unlink()
        int8.unlink()
    return 0


if __name__ == "__main__":
    sys.exit(main())
