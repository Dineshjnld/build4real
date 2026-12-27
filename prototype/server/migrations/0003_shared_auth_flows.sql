-- WebAuthn ceremony state is server-side and single-use across app replicas.
-- Only the SHA-256 digest of the random browser lookup token is persisted.
CREATE TABLE IF NOT EXISTS auth_flows(
 flow_hash bytea PRIMARY KEY CHECK(octet_length(flow_hash)=32),
 state jsonb NOT NULL CHECK(jsonb_typeof(state)='object' AND octet_length(state::text)<=65536),
 expires timestamptz NOT NULL
);
CREATE INDEX IF NOT EXISTS auth_flows_expiring ON auth_flows(expires);
REVOKE ALL ON auth_flows FROM PUBLIC;
GRANT SELECT,INSERT,DELETE ON auth_flows TO b4r_app;
