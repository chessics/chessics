"""Reading POST /v1/policy and /v1/policy/batch bodies. Every rejection maps to one contract error."""

from __future__ import annotations

import json
import math
from dataclasses import dataclass

import chess

INVALID_FEN = "invalid_fen"
GAME_OVER = "game_over"
BAD_ELO = "bad_elo"
BAD_BATCH = "bad_batch"

MAX_BODY_BYTES = 4096
# POST /v1/policy/batch: at most this many positions, in a body of at most
# this many bytes. 64 of the longest valid items (a 120-character FEN and two
# four-digit ratings) take about 7 KB, so the cap refuses only padding.
MAX_BATCH = 64
MAX_BATCH_BODY_BYTES = 32768
MAX_FEN_CHARS = 120

# Ratings outside this range are not ratings: rejected as bad_elo.
ELO_ACCEPT_MIN = 0
ELO_ACCEPT_MAX = 4000

# maia2 has 11 rating bands: below 1100, then 1100-1199 ... 1900-1999, then
# 2000 and up. Clamping to [1099, 2000] is the tightest range that moves no
# rating into a different band, so 900 and 1099 get the same answer, as do
# 2000 and 2600.
ELO_CLAMP_MIN = 1099
ELO_CLAMP_MAX = 2000


@dataclass(frozen=True)
class PolicyRequest:
    board: chess.Board
    elo_self: int
    elo_oppo: int


def parse_board(fen: object) -> chess.Board | str:
    if not isinstance(fen, str) or len(fen) > MAX_FEN_CHARS:
        return INVALID_FEN
    # Exactly the six FEN fields. python-chess fills in a missing side to move
    # as White, which would answer for the wrong player without saying so.
    if len(fen.split()) != 6:
        return INVALID_FEN
    try:
        board = chess.Board(fen)
    except ValueError:
        return INVALID_FEN
    if not board.is_valid():
        return INVALID_FEN
    return board


def clamp_elo(elo: float) -> int:
    return int(math.floor(min(max(elo, ELO_CLAMP_MIN), ELO_CLAMP_MAX)))


def parse_elo(value: object) -> int | None:
    # bool is an int subclass in Python; true is not a rating.
    if isinstance(value, bool) or not isinstance(value, (int, float)):
        return None
    # Python reads NaN and Infinity in JSON. Big ints compare without
    # overflowing, so only floats need the finiteness check.
    if isinstance(value, float) and not math.isfinite(value):
        return None
    if value < ELO_ACCEPT_MIN or value > ELO_ACCEPT_MAX:
        return None
    return clamp_elo(value)


def parse_policy_body(body: object) -> PolicyRequest | str:
    """One decoded request object, or the error code to answer with.

    Order: the FEN (invalid_fen), then the ratings (bad_elo), then whether the
    position still has a game in it (game_over). Shared by /v1/policy and
    every item of /v1/policy/batch.
    """
    if not isinstance(body, dict):
        return INVALID_FEN

    board = parse_board(body.get("fen"))
    if isinstance(board, str):
        return board

    elo_self = parse_elo(body.get("elo_self"))
    elo_oppo = parse_elo(body.get("elo_oppo"))
    if elo_self is None or elo_oppo is None:
        return BAD_ELO

    # Checkmate, stalemate, insufficient material, the 75-move rule. Positions
    # carry no history, so repetition is never detected here.
    if board.is_game_over():
        return GAME_OVER

    return PolicyRequest(board=board, elo_self=elo_self, elo_oppo=elo_oppo)


def parse_policy_request(raw: bytes) -> PolicyRequest | str:
    """The request, or the error code to answer with."""
    if len(raw) > MAX_BODY_BYTES:
        return INVALID_FEN
    try:
        body = json.loads(raw)
    except (ValueError, UnicodeDecodeError):
        return INVALID_FEN
    return parse_policy_body(body)


def parse_batch_request(raw: bytes) -> list[PolicyRequest | str] | str:
    """Each item parsed as /v1/policy would parse it, or BAD_BATCH for the whole.

    The whole request is refused only when it is not a batch: not a JSON
    object, `positions` not a non-empty list of at most MAX_BATCH, or a body
    over MAX_BATCH_BODY_BYTES. A bad item is that item's error, in its place.
    """
    if len(raw) > MAX_BATCH_BODY_BYTES:
        return BAD_BATCH
    try:
        body = json.loads(raw)
    except (ValueError, UnicodeDecodeError):
        return BAD_BATCH
    if not isinstance(body, dict):
        return BAD_BATCH
    items = body.get("positions")
    if not isinstance(items, list) or not items or len(items) > MAX_BATCH:
        return BAD_BATCH
    return [parse_policy_body(item) for item in items]
