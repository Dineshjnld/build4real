-- Keep unauthenticated GitHub API calls below their shared egress quota.
CREATE TABLE IF NOT EXISTS github_preview_attempts(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 owner_id uuid NOT NULL REFERENCES people ON DELETE CASCADE,
 created timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS github_preview_attempts_created ON github_preview_attempts(created);
CREATE INDEX IF NOT EXISTS github_preview_attempts_owner_created ON github_preview_attempts(owner_id,created);
REVOKE ALL ON github_preview_attempts FROM PUBLIC;
GRANT SELECT,DELETE ON github_preview_attempts TO b4r_app;
GRANT INSERT(owner_id) ON github_preview_attempts TO b4r_app;
