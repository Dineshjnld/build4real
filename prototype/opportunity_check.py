from time import time,sleep
from uuid import uuid4
from datetime import datetime,timedelta
import requests
from playwright.sync_api import sync_playwright,expect
from review_startup import review

home='http://127.0.0.1:8746'
api=home+'/api/workspace'
owner,other=requests.Session(),requests.Session()
title='Sample jam '+uuid4().hex[:8]
def send(u,op,**fields):
    return u.post(api,json=dict(op=op,**fields),headers={'Origin':home},timeout=8)
def public():
    return [s for s in requests.get(home+'/api/opportunities',timeout=8).json() if s['name']==title]
try:
    for u in (owner,other):
        send(u,'start',alias='Event tester',adult=True,consent=True).raise_for_status()
    fields=dict(name=title,city='Tokyo',category='Hackathon',deadline=int(time())+86400,
                organizer='Test group',url='https://example.org/'+uuid4().hex,confirm=True)
    for invalid in [dict(category='Unknown'),dict(city='Anywhere'),dict(deadline=1),dict(starts=1),dict(confirm=False)]:
        assert send(owner,'submit_event',**(fields|invalid)).status_code in (400,409)
    uid=send(owner,'submit_event',**fields).json()['id']
    assert not public() and other.get(api).json()['submissions']==[]
    assert send(other,'withdraw_event',id=uid).status_code==409
    assert review('approve',uid,True)==[uid]
    assert len(public())==1 and 'owner_id' not in public()[0]
    with sync_playwright() as pw:
        browser=pw.chromium.launch(channel='chrome')
        p=browser.new_page(viewport=dict(width=375,height=830))
        p.set_default_timeout(8000)
        p.on('dialog',lambda d:d.accept())
        p.goto(home+'/#opportunities')
        p.locator('#country').select_option('JP')
        p.locator('#event-category').select_option(label='Hackathon')
        p.locator('#event-city').select_option(label='Tokyo')
        expect(p.locator('#events article')).to_have_count(1)
        expect(p.locator('#events')).to_contain_text(title)
        p.locator('#event-category').select_option(label='Workshop')
        expect(p.locator('#events article')).to_have_count(0)
        assert p.evaluate('document.documentElement.scrollWidth<=innerWidth')
        p.locator('#new').click()
        f=p.locator('#fields')
        f.locator('[name=alias]').fill('Sample')
        f.locator('[name=adult]').check()
        f.locator('[name=consent]').check()
        f.locator('[type=submit]').click()
        f.locator('[name=category]').select_option(label='Workshop')
        f.locator('[name=city]').select_option(label='Online')
        for k,v in dict(name='Design lab',organizer='Example',url='https://example.org/workshop',
                        deadline=(datetime.now()+timedelta(days=2)).strftime('%Y-%m-%dT%H:%M')).items():
            f.locator('[name='+k+']').fill(v)
        f.locator('[name=confirm]').check()
        f.locator('[type=submit]').click()
        expect(p.locator('#content')).to_contain_text('Workshop · Online · pending')
        p.get_by_text('Withdraw opportunity',exact=True).click()
        expect(p.locator('#feedback')).to_have_text('Opportunity withdrawn.')
        p.get_by_text('Delete demo profile',exact=True).click()
        expect(p.locator('#feedback')).to_have_text('Profile deleted.')
        browser.close()
    send(owner,'withdraw_event',id=uid).raise_for_status()
    assert not public()
    expiry=int(time())+6
    uid=send(owner,'submit_event',**(fields|dict(deadline=expiry))).json()['id']
    review('approve',uid,True)
    assert public()
    sleep(max(0,expiry-time()+0.3))
    assert not public() and owner.get(api).json()['submissions'][0]['state']=='expired'
finally:
    for u in (owner,other):
        if u.cookies:send(u,'delete',confirm=True).raise_for_status()
print('PASS event review, isolation, mobile publishing, filters, withdrawal and deadline expiry')
