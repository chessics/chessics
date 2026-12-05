CREATE TABLE IF NOT EXISTS course_progress (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  account_id UUID REFERENCES sync_accounts(id) ON DELETE CASCADE,
  chapter TEXT NOT NULL CHECK (chapter IN ('moved', 'lastmove', 'mate')),
  practice_finished_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE course_progress ALTER COLUMN practice_finished_at SET DEFAULT now();

CREATE UNIQUE INDEX IF NOT EXISTS course_progress_one_per_chapter
  ON course_progress (user_id, COALESCE(account_id, '00000000-0000-0000-0000-000000000000'::uuid), chapter);

ALTER TABLE course_progress ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS course_progress_select_own ON course_progress;
CREATE POLICY course_progress_select_own ON course_progress
  FOR SELECT TO authenticated USING (user_id = auth.uid());

DROP POLICY IF EXISTS course_progress_insert_own ON course_progress;
CREATE POLICY course_progress_insert_own ON course_progress
  FOR INSERT TO authenticated WITH CHECK (
    user_id = auth.uid()
    AND (
      account_id IS NULL
      OR EXISTS (
        SELECT 1 FROM sync_accounts s
        WHERE s.id = course_progress.account_id AND s.user_id = auth.uid()
      )
    )
  );

REVOKE ALL ON course_progress FROM anon, authenticated;
GRANT SELECT ON course_progress TO authenticated;
GRANT INSERT (user_id, account_id, chapter) ON course_progress TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON course_progress TO service_role;
