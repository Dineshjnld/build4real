-- Legacy callers may omit the ID. A receipt lives exactly as long as its note.
ALTER TABLE referral_notes ADD COLUMN request_id uuid;
CREATE UNIQUE INDEX referral_note_requests ON referral_notes(thread,author,request_id)
  WHERE request_id IS NOT NULL;
GRANT INSERT(request_id) ON referral_notes TO b4r_app;
