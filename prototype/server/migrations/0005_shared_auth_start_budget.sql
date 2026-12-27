-- Coordinate passkey-start abuse limits across application replicas.
CREATE TABLE IF NOT EXISTS auth_start_attempts(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 created timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS auth_start_attempts_created ON auth_start_attempts(created);
REVOKE ALL ON auth_start_attempts FROM PUBLIC;
GRANT SELECT,INSERT,DELETE ON auth_start_attempts TO b4r_app;
