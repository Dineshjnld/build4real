-- Only an independent reviewer can attest to a provider for one catalog offer.
-- No mailbox, personnel record or raw evidence belongs in this table.
CREATE TABLE referral_attestations (
 offer uuid PRIMARY KEY REFERENCES referral_offers(id) ON DELETE CASCADE,
 provider uuid NOT NULL REFERENCES people(id) ON DELETE CASCADE,
 listing text NOT NULL,
 reviewed timestamptz NOT NULL DEFAULT now(),
 expires timestamptz NOT NULL,
 CHECK (expires > reviewed AND expires <= reviewed + interval '30 days')
);
REVOKE ALL ON referral_attestations FROM PUBLIC,b4r_app,b4r_review;
GRANT SELECT ON referral_attestations TO b4r_app;
CREATE FUNCTION review_referrer(target uuid, approve boolean) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public AS $$
DECLARE r record;
BEGIN
 SELECT id,provider,job INTO STRICT r FROM public.referral_offers
 WHERE id=target AND listing_key IS NOT NULL FOR UPDATE;
 DELETE FROM public.referral_attestations WHERE offer=target;
 IF approve IS TRUE THEN
  INSERT INTO public.referral_attestations(offer,provider,listing,expires)
  VALUES(target,r.provider,r.job,now()+interval '30 days');
 END IF;
 PERFORM pg_notify('b4r_referrals','catalog');
END $$;
REVOKE ALL ON FUNCTION review_referrer(uuid,boolean) FROM PUBLIC,b4r_app;
GRANT EXECUTE ON FUNCTION review_referrer(uuid,boolean) TO b4r_review;
