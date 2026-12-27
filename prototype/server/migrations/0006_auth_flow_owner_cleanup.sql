-- Account-bound ceremonies should disappear when their profile is deleted.
-- Discoverable login flows have no known account and keep owner_id NULL.
ALTER TABLE auth_flows
  ADD COLUMN owner_id uuid REFERENCES people(id) ON DELETE CASCADE;
CREATE INDEX auth_flows_owner ON auth_flows(owner_id) WHERE owner_id IS NOT NULL;
