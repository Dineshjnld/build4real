-- The caller holds the author's people row lock for this transaction.
WITH eligible AS (
  SELECT t.id AS thread, $1::text::uuid AS author, $3::text AS body, $4::text::uuid AS request_id
  FROM referral_threads t JOIN referral_offers o ON o.id=t.offer
  JOIN people a ON a.id=t.seeker JOIN people b ON b.id=o.provider
  WHERE t.id::text=$2 AND t.seeker_ok AND t.provider_ok
    AND $1::text IN (t.seeker::text,o.provider::text)
    AND least(a.joined,b.joined)>now()-interval '7 days'
), sent AS (
  INSERT INTO referral_notes(thread,author,body,request_id)
  SELECT thread,author,body,request_id FROM eligible
  ON CONFLICT (thread,author,request_id) WHERE request_id IS NOT NULL DO NOTHING
  RETURNING thread
)
SELECT thread::text FROM sent
UNION ALL
SELECT e.thread::text FROM eligible e
JOIN referral_notes n USING (thread,author,request_id,body)
WHERE e.request_id IS NOT NULL
