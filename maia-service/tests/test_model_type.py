"""MAIA_MODEL_TYPE: which of maia2's two weight sets answers."""

from __future__ import annotations

import hashlib
import os

import pytest

from conftest import POSITIONS, body, make_client

maia2_scorer = pytest.importorskip("app.maia2_scorer")


def test_default_and_allowed_types():
    assert maia2_scorer.model_type_from_env(None) == "rapid"
    assert maia2_scorer.model_type_from_env("") == "rapid"
    assert maia2_scorer.model_type_from_env("rapid") == "rapid"
    assert maia2_scorer.model_type_from_env("blitz") == "blitz"


@pytest.mark.parametrize("bad", ["Blitz", "bullet", "rapid ", "classical"])
def test_unknown_type_refuses_to_start(bad):
    with pytest.raises(ValueError):
        maia2_scorer.model_type_from_env(bad)
    with pytest.raises(ValueError):
        maia2_scorer.Maia2Scorer(model_dir="/nonexistent", model_type=bad)


def test_offline_corrupt_weights_do_not_attempt_a_download(tmp_path, monkeypatch):
    from maia2 import utils

    (tmp_path / "rapid_model.pt").write_bytes(b"incomplete synthetic mirror")
    monkeypatch.setattr(utils, "_gdown_download",
                        lambda *a, **kw: pytest.fail("offline startup attempted a download"))
    with pytest.raises(RuntimeError, match="SHA-256"):
        maia2_scorer.Maia2Scorer(model_dir=str(tmp_path), model_type="rapid")


def test_hash_and_deserialization_use_same_open_checkpoint(tmp_path, monkeypatch):
    weights = tmp_path / "rapid_model.pt"
    original = b"synthetic checkpoint bytes"
    weights.write_bytes(original)
    pin = hashlib.sha256(original).hexdigest()
    asset = maia2_scorer.maia2_model._MODEL_ASSETS["rapid"]
    monkeypatch.setitem(asset, "sha256", pin)

    class CheckedFile(Exception):
        pass

    def load(source, **kwargs):
        replacement = tmp_path / "staged"
        replacement.write_bytes(b"different checkpoint")
        replacement.replace(weights)
        assert source.read() == original
        raise CheckedFile

    monkeypatch.setattr(maia2_scorer.torch, "load", load)
    with pytest.raises(CheckedFile):
        maia2_scorer.Maia2Scorer(model_dir=str(tmp_path), model_type="rapid")
    with pytest.raises(RuntimeError, match="SHA-256 mismatch"):
        maia2_scorer.Maia2Scorer(model_dir=str(tmp_path), model_type="rapid")


def test_blitz_weights_answer_as_maia2_blitz():
    model_dir = os.environ.get("MAIA_MODEL_DIR", "./maia2_models")
    if not os.path.isfile(os.path.join(model_dir, "blitz_model.pt")):
        pytest.skip("blitz weights not fetched")
    scorer = maia2_scorer.Maia2Scorer(model_dir=model_dir, model_type="blitz")
    assert scorer.model_name == "maia2-blitz"
    with make_client(scorer) as c:
        assert c.get("/health").json() == {"ok": True, "model": "maia2-blitz", "weights_sha": scorer.weights_sha}
        fen = POSITIONS["middlegame_black"]
        blitz = c.post("/v1/policy", json=body(fen)).json()
    assert blitz["model"] == "maia2-blitz"
    rapid = maia2_scorer.Maia2Scorer(model_dir=model_dir, model_type="rapid")
    with make_client(rapid) as c:
        r = c.post("/v1/policy", json=body(fen)).json()
    # Two weight sets, two different policies over the same legal moves.
    assert {m["uci"] for m in r["moves"]} == {m["uci"] for m in blitz["moves"]}
    assert {m["uci"]: m["p"] for m in r["moves"]} != {m["uci"]: m["p"] for m in blitz["moves"]}
