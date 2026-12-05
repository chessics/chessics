CREATE TABLE IF NOT EXISTS move_human_scores (
  move_id UUID NOT NULL REFERENCES moves(id) ON DELETE CASCADE,
  model TEXT NOT NULL CHECK (model IN ('maia2-rapid', 'maia2-blitz')),
  weights_sha TEXT NOT NULL CHECK (weights_sha ~ '^[0-9a-f]{64}$'),
  elo_used INTEGER NOT NULL CHECK (elo_used BETWEEN 0 AND 4000),
  elo_band SMALLINT NOT NULL,
  platform TEXT NOT NULL CHECK (platform IN ('chess_com', 'lichess', 'upload')),
  rating_source TEXT NOT NULL CHECK (rating_source IN ('game_record')),
  p_played DOUBLE PRECISION NOT NULL CHECK (p_played >= 0 AND p_played <= 1),
  top_uci TEXT NOT NULL CHECK (top_uci ~ '^[a-h][1-8][a-h][1-8][qrbn]?$'),
  p_top DOUBLE PRECISION NOT NULL CHECK (p_top >= 0 AND p_top <= 1),
  best_uci TEXT CHECK (best_uci ~ '^[a-h][1-8][a-h][1-8][qrbn]?$'),
  p_best DOUBLE PRECISION CHECK (p_best >= 0 AND p_best <= 1),
  engine_label TEXT CHECK (btrim(engine_label) <> ''),
  depth INTEGER CHECK (depth > 0),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (move_id, model),
  CONSTRAINT move_human_scores_band_matches_elo CHECK (
    elo_band = CASE WHEN elo_used < 1100 THEN 0
                    WHEN elo_used >= 2000 THEN 10
                    ELSE elo_used / 100 - 10 END
  ),
  CONSTRAINT move_human_scores_top_is_max CHECK (p_played <= p_top AND (p_best IS NULL OR p_best <= p_top)),
  CONSTRAINT move_human_scores_best_complete CHECK (
    (best_uci IS NULL AND p_best IS NULL AND engine_label IS NULL AND depth IS NULL)
    OR (best_uci IS NOT NULL AND p_best IS NOT NULL AND engine_label IS NOT NULL AND depth IS NOT NULL)
  )
);

ALTER TABLE move_human_scores ENABLE ROW LEVEL SECURITY;

CREATE OR REPLACE FUNCTION public.move_human_score_visible(p_move_id UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT EXISTS (
    SELECT 1 FROM moves m JOIN games g ON g.id = m.game_id
    WHERE m.id = p_move_id AND g.user_id = auth.uid()
      AND NOT EXISTS (
        SELECT 1 FROM training_positions tp
        WHERE tp.game_id = m.game_id AND tp.root_ply = m.ply_number
          AND NOT EXISTS (
            SELECT 1 FROM interactions i
            WHERE i.position_id = tp.id AND i.user_id = auth.uid()
          )
      )
  )
$$;
REVOKE ALL ON FUNCTION public.move_human_score_visible(UUID) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.move_human_score_visible(UUID) FROM anon;
GRANT EXECUTE ON FUNCTION public.move_human_score_visible(UUID) TO authenticated;

DROP POLICY IF EXISTS "Users can view scores of own moves" ON move_human_scores;
CREATE POLICY "Users can view scores of own moves" ON move_human_scores
  FOR SELECT TO authenticated USING (public.move_human_score_visible(move_human_scores.move_id));

REVOKE ALL ON TABLE public.move_human_scores FROM anon;
REVOKE ALL ON TABLE public.move_human_scores FROM authenticated;
GRANT SELECT ON TABLE public.move_human_scores TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.move_human_scores TO service_role;
