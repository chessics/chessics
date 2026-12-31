CREATE TABLE IF NOT EXISTS feedback (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  user_id UUID REFERENCES profiles(id) ON DELETE CASCADE,
  message TEXT NOT NULL CHECK (char_length(message) BETWEEN 1 AND 4000),
  email TEXT CHECK (char_length(email) <= 300),
  page TEXT CHECK (char_length(page) <= 200),
  facts TEXT CHECK (char_length(facts) <= 1500),
  fen TEXT CHECK (char_length(fen) <= 100),
  screenshot TEXT CHECK (char_length(screenshot) <= 1400000 AND screenshot LIKE 'data:image/jpeg;base64,%'),
  screen TEXT CHECK (char_length(screen) <= 40),
  browser TEXT CHECK (char_length(browser) <= 300),
  version TEXT CHECK (char_length(version) <= 40)
);

CREATE INDEX IF NOT EXISTS feedback_by_date ON feedback (created_at DESC);
CREATE INDEX IF NOT EXISTS feedback_by_player ON feedback (user_id, created_at);

ALTER TABLE feedback ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS feedback_select_own ON feedback;
CREATE POLICY feedback_select_own ON feedback
  FOR SELECT TO authenticated USING (user_id = (SELECT auth.uid()));

REVOKE ALL ON feedback FROM anon, authenticated;
GRANT SELECT ON feedback TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON feedback TO service_role;
