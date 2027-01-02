ALTER TABLE public.move_human_scores
  ADD COLUMN IF NOT EXISTS p_good DOUBLE PRECISION,
  ADD COLUMN IF NOT EXISTS good_moves SMALLINT;

ALTER TABLE public.move_human_scores DROP CONSTRAINT IF EXISTS move_human_scores_good_complete;
ALTER TABLE public.move_human_scores ADD CONSTRAINT move_human_scores_good_complete CHECK (
  (p_good IS NULL AND good_moves IS NULL)
  OR (p_good IS NOT NULL AND good_moves IS NOT NULL AND p_best IS NOT NULL
      AND good_moves BETWEEN 1 AND 5
      AND p_good >= p_best AND p_good <= 1
      AND (good_moves > 1 OR p_good = p_best))
);
