"""Check independent review and revocation using only a synthetic local offer."""
import os, subprocess, uuid
from devdb import base,port
from screening_ui_check import BASE,api,sync_playwright

def review(role,offer,approve):
    env=dict(os.environ,PGHOST='127.0.0.1',PGPORT=port,PGUSER=role,PGDATABASE='postgres',
             PGPASSWORD=(base/(role+'-password')).read_text().strip())
    return subprocess.run(['psql','-X','-c',f"select review_referrer('{uuid.UUID(offer)}',{approve})"],
                          env=env,capture_output=True)

assert BASE.startswith('http://127.0.0.1:8746/')
if __name__=='__main__':
    with sync_playwright() as pw:
        browser=pw.chromium.launch(channel='chrome')
        page=browser.new_page()
        api(page,'start',alias='Demo Alder',adult=True,consent=True)
        try:
            role=next(r for r in page.request.get(BASE+'referrals/catalog').json() if 'Flutter' in r['skills'] and (r['minimum'] or 0)<=1)
            api(page,'offer_referral',job=role['job'],listing_key=role['key'],skill='Flutter',years=0,topic='testing')
            def mine():
                return next(o for o in page.request.get(BASE+'referrals').json()['offers'] if o['mine'])
            offer=mine()['id']
            assert mine()['verifiedUntil'] is None
            assert b'permission denied' in review('b4r_app',offer,True).stderr
            for approve in (True,False):
                review('b4r_review',offer,approve).check_returncode()
                assert bool(mine()['verifiedUntil'])==approve
            print('PASS reviewer-only attestation and revocation')
        finally:
            api(page,'delete')
            browser.close()
