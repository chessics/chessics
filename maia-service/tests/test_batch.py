"""POST /v1/policy/batch: same answers, same validation, same auth as /v1/policy."""

from __future__ import annotations

import json

import pytest

from conftest import (
    CHECKMATE,
    POSITIONS,
    STALEMATE,
    DroppingScorer,
    StubScorer,
    body,
    legal,
    make_client,
)

ALL = sorted(POSITIONS.items())
BATCH = "/v1/policy/batch"


@pytest.fixture
def open_client():
    """A started client (the lifespan loads the scorer); closed after the test."""
    opened = []

    def _open(scorer, token=None):
        client = make_client(scorer, token=token)
        client.__enter__()
        opened.append(client)
        return client

    yield _open
    for client in opened:
        client.__exit__(None, None, None)


def test_each_result_equals_the_single_route(any_scorer, open_client):
    client = open_client(any_scorer)
    items = [body(fen, 1100 + 80 * i, 1900 - 70 * i) for i, (_, fen) in enumerate(ALL)]
    r = client.post(BATCH, json={"positions": items})
    assert r.status_code == 200
    data = r.json()
    assert set(data) == {"results", "model", "ms", "weights_sha"}
    assert data["weights_sha"] == any_scorer.weights_sha
    assert data["model"] == any_scorer.model_name
    assert isinstance(data["ms"], int) and data["ms"] >= 0
    assert len(data["results"]) == len(items)
    for item, res in zip(items, data["results"]):
        single = client.post("/v1/policy", json=item).json()
        assert set(res) == {"moves"}
        got = {m["uci"]: m["p"] for m in res["moves"]}
        want = {m["uci"]: m["p"] for m in single["moves"]}
        assert set(got) == set(want)
        # A batched forward pass differs from a single one in the last float
        # places (the same 1e-5 test_model.py allows); the stub is exact.
        tol = 0 if isinstance(any_scorer, StubScorer) else 1e-5
        assert max(abs(got[u] - want[u]) for u in got) <= tol
        keys = [(-m["p"], m["uci"]) for m in res["moves"]]
        assert keys == sorted(keys)
        assert {m["uci"] for m in res["moves"]} == legal(item["fen"])
        assert abs(sum(m["p"] for m in res["moves"]) - 1) <= 0.001


def test_one_forward_pass_for_the_whole_batch(open_client):
    stub = StubScorer()
    client = open_client(stub)
    items = [body(fen) for _, fen in ALL]
    before = stub.calls
    assert client.post(BATCH, json={"positions": items}).status_code == 200
    assert stub.calls - before == 1


def test_item_errors_are_per_item_and_keep_order(stub, open_client):
    client = open_client(stub)
    good = POSITIONS["start"]
    items = [
        body(good),
        body("not a fen"),
        body(good, elo_self="1500"),
        body(CHECKMATE),
        body(STALEMATE),
        "not an object",
        body(POSITIONS["black_after_e4"]),
        {"fen": "not a fen", "elo_self": True, "elo_oppo": 1500},  # invalid_fen first
        body(CHECKMATE, elo_oppo=-1),  # bad_elo before game_over
    ]
    r = client.post(BATCH, json={"positions": items})
    assert r.status_code == 200
    res = r.json()["results"]
    assert [x.get("error") for x in res] == [
        None, "invalid_fen", "bad_elo", "game_over", "game_over", "invalid_fen", None,
        "invalid_fen", "bad_elo",
    ]
    assert {m["uci"] for m in res[0]["moves"]} == legal(good)
    assert {m["uci"] for m in res[6]["moves"]} == legal(POSITIONS["black_after_e4"])
    for x in res:
        assert set(x) in ({"moves"}, {"error"})


def test_all_items_invalid_needs_no_model_call(open_client):
    stub = StubScorer()
    client = open_client(stub)
    before = stub.calls
    r = client.post(BATCH, json={"positions": [body("x"), body(CHECKMATE)]})
    assert r.status_code == 200
    assert [x["error"] for x in r.json()["results"]] == ["invalid_fen", "game_over"]
    assert stub.calls == before


@pytest.mark.parametrize(
    "raw",
    [
        b"",
        b"not json",
        b"[]",
        b'"positions"',
        b"{}",
        b'{"positions": null}',
        b'{"positions": {}}',
        b'{"positions": "x"}',
        b'{"positions": []}',
    ],
)
def test_malformed_batch_is_bad_batch(stub, raw, open_client):
    r = open_client(stub).post(BATCH, content=raw, headers={"content-type": "application/json"})
    assert r.status_code == 400
    assert r.json() == {"error": "bad_batch"}


def test_batch_size_limit(stub, open_client):
    from app.request import MAX_BATCH

    client = open_client(stub)
    fen = POSITIONS["start"]
    ok = client.post(BATCH, json={"positions": [body(fen)] * MAX_BATCH})
    assert ok.status_code == 200 and len(ok.json()["results"]) == MAX_BATCH
    over = client.post(BATCH, json={"positions": [body(fen)] * (MAX_BATCH + 1)})
    assert over.status_code == 400 and over.json() == {"error": "bad_batch"}
    assert MAX_BATCH == 64


def test_oversized_body_is_bad_batch(stub, open_client):
    from app.request import MAX_BATCH_BODY_BYTES

    pad = " " * (MAX_BATCH_BODY_BYTES + 1)
    raw = ('{"positions": [' + json.dumps(body(POSITIONS["start"])) + "]" + pad + "}").encode()
    r = open_client(stub).post(BATCH, content=raw, headers={"content-type": "application/json"})
    assert r.status_code == 400 and r.json() == {"error": "bad_batch"}
    # A full batch of the longest legal items fits under the cap.
    longest = {"fen": "x" * 120, "elo_self": 4000, "elo_oppo": 4000}
    assert len(json.dumps({"positions": [longest] * 64}).encode()) < MAX_BATCH_BODY_BYTES


def test_item_bodies_are_held_to_the_single_route_fen_cap(stub, open_client):
    long_fen = POSITIONS["start"] + " " * 200
    r = open_client(stub).post(BATCH, json={"positions": [body(long_fen)]})
    assert r.json()["results"] == [{"error": "invalid_fen"}]


def test_batch_auth_is_checked_before_the_body(stub, open_client):
    client = open_client(stub, token="s3cret")
    r = client.post(BATCH, content=b"garbage")
    assert r.status_code == 401 and r.json() == {"error": "unauthorized"}
    assert r.headers["www-authenticate"] == "Bearer"
    r = client.post(BATCH, json={"positions": [body(POSITIONS["start"])]}, headers={"Authorization": "Bearer s3creT"})
    assert r.status_code == 401
    r = client.post(BATCH, json={"positions": [body(POSITIONS["start"])]}, headers={"Authorization": "bearer s3cret"})
    assert r.status_code == 200


def test_scorer_bug_is_internal_not_a_result():
    from app.main import create_app
    from fastapi.testclient import TestClient

    app = create_app(scorer_factory=DroppingScorer, token=None)
    with TestClient(app, raise_server_exceptions=False) as c:
        r = c.post(BATCH, json={"positions": [body(POSITIONS["start"])]})
    assert r.status_code == 500 and r.json() == {"error": "internal"}


def test_ratings_are_clamped_per_item_like_the_single_route(stub, open_client):
    client = open_client(stub)
    fen = POSITIONS["middlegame_black"]
    res = client.post(BATCH, json={"positions": [body(fen, 900, 2600), body(fen, 1099, 2000)]}).json()["results"]
    assert res[0] == res[1]


def test_batch_body_cap_is_32_kb(open_client):
    from app.request import BAD_BATCH, MAX_BATCH_BODY_BYTES, parse_batch_request

    assert MAX_BATCH_BODY_BYTES == 32768
    item = json.dumps(body(POSITIONS["start"]))
    head = '{"positions": [' + item + "]"
    raw = (head + " " * (32768 - len(head) - 1) + "}").encode()
    assert len(raw) == 32768
    assert parse_batch_request(raw) != BAD_BATCH  # exactly at the cap: accepted
    over = raw[:-1] + b" }"
    assert parse_batch_request(over) == BAD_BATCH  # the parser holds its own cap
    client = open_client(StubScorer())
    assert client.post(BATCH, content=raw, headers={"content-type": "application/json"}).status_code == 200
    r = client.post(BATCH, content=over, headers={"content-type": "application/json"})
    assert r.status_code == 400 and r.json() == {"error": "bad_batch"}


def test_batch_uses_the_model_loaded_at_startup():
    from app.main import create_app
    from fastapi.testclient import TestClient

    loads = []

    def factory():
        loads.append(1)
        return StubScorer()

    with TestClient(create_app(scorer_factory=factory, token=None)) as c:
        for _ in range(3):
            assert c.post(BATCH, json={"positions": [body(POSITIONS["start"])]}).status_code == 200
    assert loads == [1]
