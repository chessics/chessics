CREATE TABLE IF NOT EXISTS move_best_moves (
  game_id UUID NOT NULL REFERENCES games(id) ON DELETE CASCADE,
  ply_number INTEGER NOT NULL CHECK (ply_number >= 1),
  best_move TEXT NOT NULL CHECK (best_move ~ '^[a-h][1-8][a-h][1-8][qrbn]?$'),
  engine TEXT NOT NULL,
  depth INTEGER NOT NULL CHECK (depth > 0),
  PRIMARY KEY (game_id, ply_number)
);

ALTER TABLE move_best_moves ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON move_best_moves FROM anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON move_best_moves TO service_role;
