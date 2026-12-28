CREATE TABLE private_plans (
 owner_id uuid PRIMARY KEY REFERENCES people(id) ON DELETE CASCADE,
 revision uuid NOT NULL DEFAULT gen_random_uuid(),
 entries jsonb NOT NULL CHECK(jsonb_typeof(entries)='array' AND jsonb_array_length(entries)<=100 AND octet_length(entries::text)<=65536)
);
REVOKE ALL ON private_plans FROM PUBLIC;
GRANT SELECT, INSERT, UPDATE ON private_plans TO b4r_app;
