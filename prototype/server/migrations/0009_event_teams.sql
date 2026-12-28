CREATE TABLE event_teams(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 owner_id uuid NOT NULL REFERENCES people(id) ON DELETE CASCADE,
 title text NOT NULL CHECK(length(title) BETWEEN 1 AND 120),
 capacity integer NOT NULL CHECK(capacity BETWEEN 2 AND 12),
 invite uuid UNIQUE NOT NULL DEFAULT gen_random_uuid(),
 milestone text NOT NULL DEFAULT '' CHECK(length(milestone)<=250)
);
CREATE INDEX event_owner ON event_teams(owner_id);
CREATE TABLE event_members(
 team uuid REFERENCES event_teams(id) ON DELETE CASCADE,
 member uuid REFERENCES people(id) ON DELETE CASCADE,
 role text NOT NULL CHECK(length(role) BETWEEN 1 AND 60),
 PRIMARY KEY(team,member)
);
CREATE INDEX event_member ON event_members(member);
REVOKE ALL ON event_teams,event_members FROM PUBLIC;
GRANT SELECT,INSERT,DELETE ON event_teams,event_members TO b4r_app;
GRANT UPDATE(invite,milestone) ON event_teams TO b4r_app;
