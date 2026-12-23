CREATE TABLE IF NOT EXISTS course_tries (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  account_id UUID REFERENCES sync_accounts(id) ON DELETE CASCADE,
  chapter TEXT NOT NULL CHECK (chapter IN ('moved', 'lastmove', 'mate')),
  danger TEXT NOT NULL CHECK (danger IN ('moved', 'lastmove', 'mate')),
  game_id UUID NOT NULL REFERENCES games(id) ON DELETE CASCADE,
  ply_number INTEGER NOT NULL CHECK (ply_number > 0),
  stage TEXT NOT NULL CHECK (stage IN ('practice', 'check')),
  move TEXT CHECK (move ~ '^[a-h][1-8][a-h][1-8][qrbn]?$'),
  result TEXT NOT NULL CHECK (result IN ('held', 'missed', 'shown', 'unread')),
  ends_set BOOLEAN NOT NULL,
  time_to_commit_ms INTEGER CHECK (time_to_commit_ms >= 0),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT course_tries_shown_has_no_move CHECK ((move IS NULL) = (result = 'shown'))
);

CREATE INDEX IF NOT EXISTS course_tries_by_player
  ON course_tries (user_id, account_id, created_at);
CREATE INDEX IF NOT EXISTS course_tries_by_game ON course_tries (game_id);

ALTER TABLE course_tries ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS course_tries_select_own ON course_tries;
CREATE POLICY course_tries_select_own ON course_tries
  FOR SELECT TO authenticated USING (user_id = (SELECT auth.uid()));

DROP POLICY IF EXISTS course_tries_insert_own ON course_tries;
CREATE POLICY course_tries_insert_own ON course_tries
  FOR INSERT TO authenticated WITH CHECK (
    user_id = (SELECT auth.uid())
    AND EXISTS (
      SELECT 1 FROM games g
      WHERE g.id = course_tries.game_id AND g.user_id = (SELECT auth.uid())
    )
    AND (
      account_id IS NULL
      OR EXISTS (
        SELECT 1 FROM sync_accounts s
        WHERE s.id = course_tries.account_id AND s.user_id = (SELECT auth.uid())
      )
    )
  );

REVOKE ALL ON course_tries FROM anon, authenticated;
GRANT SELECT ON course_tries TO authenticated;
GRANT INSERT (user_id, account_id, chapter, danger, game_id, ply_number, stage, move, result, ends_set, time_to_commit_ms)
  ON course_tries TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON course_tries TO service_role;
