"""Verify per-skill consent, worker eligibility and independent project revocation."""
from concurrent.futures import ThreadPoolExecutor
import json
import sys
import time
import requests
from screening_check import BASE, ORIGIN, post, read, denied, reply


def run(live):
    owner,provider,other=[requests.Session() for _ in range(3)]
    accounts=[]
    snapshot=lambda:read(owner,'referrals')
    preview=lambda path:BASE+'skills/'+path
    def lookup(**fields):
        return owner.post(preview('repository'),headers=ORIGIN,timeout=14,json=fields)
    try:
        for index,account in enumerate((owner,provider,other)):
            post(account,'start',alias=f'Skill demo {index}',consent=True,adult=True)
            accounts.append(account)
        base=dict(skill='Python',years=7,interest='Developer',project='Primary Python project',testing='Primary answer only')
        rev=post(owner,'agent_memory',**base)
        otherrev=post(other,'agent_memory',**base)
        role=next(r for r in read(owner,'referrals/catalog') if 'Flutter' in r['skills'] and r['job'].endswith(' · Kakinada'))
        offer=post(provider,'offer_referral',job=role['job'],listing_key=role['key'],skill='Flutter',years=1,topic='testing')
        detail=dict(skill='Flutter',years=1,project='Approved mobile excerpt',source='github',
            repository='https://github.com/octocat/Hello-World',testing='Mobile tests only',debugging='Hidden mobile debug')
        for bad in [dict(owner_id='x'),dict(skill='Python'),dict(skill='Unknown skill'),dict(confirm=False),
                    dict(years=-1),dict(years='1'),dict(source='resume'),dict(repository='https://example.org/o/p'),
                    dict(repository='a/../b'),dict(ownership='x'*401),dict(project='')]:
            denied(owner,'save_skill',revision=rev,**{**detail,**bad})
        assert not snapshot()['memory']['skills']
        args=dict(repository='octocat/Hello-World',revision=rev,confirm=True)
        for bad in [dict(confirm=False),dict(revision=otherrev),dict(repository='a/b?access=bad'),dict(extra=True)]:
            assert lookup(**{**args,**bad}).status_code in (400,409,422)
        if live:
            result=lookup(**args)
            assert result.ok,(result.status_code,result.text[:200])
            assert result.json()['repository'].lower()=='octocat/hello-world'
            assert set(result.json())=={'repository','language','archived','fork'}
            print('PASS public GitHub metadata with a reference repository',flush=True)
        # An answer on the primary profile is never a fallback for a
        # different skill, even if both projects address the same role.
        empty=post(owner,'save_skill',revision=rev,**{**detail,'testing':''})
        first=snapshot()['memory']['skills'][0]['record']
        assert read(owner,'referrals/evidence',record=first,topic='testing')['fields']=={}
        pending=post(owner,'request_referral',record=first,id=offer,revision=empty)
        denied(owner,'respond_screening',id=pending,topic='testing',decision='share',revision=empty)
        assert not read(provider,'referrals')['threads'][0]['evidence']
        add=dict(id=pending,record=first,topic='testing',body='Private new note',revision=empty)
        for bad in [dict(confirm=False),dict(topic='ownership'),dict(record=offer),dict(id=offer),dict(body='')]:
            denied(owner,'add_skill_note',**{**add,**bad})
        denied(other,'add_skill_note',**{**add,'revision':otherrev})
        saved=post(owner,'add_skill_note',**add)
        denied(owner,'add_skill_note',**add)
        denied(owner,'add_skill_note',**{**add,'revision':saved})
        assert read(owner,'referrals/evidence',record=first,topic='testing')['fields']=={'testing':'Private new note'}
        assert read(owner,'referrals/evidence',record=first,topic='debugging')['fields']=={'debugging':'Hidden mobile debug'}
        assert not read(provider,'referrals')['threads'][0]['evidence']
        print('PASS append-only private follow-up, ownership, topic, sibling note and revision checks')
        fresh=post(owner,'save_skill',revision=saved,record=first,**detail)
        denied(owner,'respond_screening',id=pending,topic='testing',decision='share',revision=fresh)
        denied(provider,'approve_referral',id=pending)
        post(owner,'close_referral',id=pending)
        denied(owner,'save_skill',revision=fresh,**detail)
        entry=snapshot()['memory']['skills'][0]
        rec=entry['record']
        for s in (other,provider,requests.Session()):
            assert s.get(preview(rec),params={'purpose':'edit'},timeout=8).status_code in (401,409)
            assert s.get(BASE+'referrals/evidence',params=dict(record=rec,topic='testing'),timeout=8).status_code in (401,409)
            assert rec not in str(read(s))
        denied(other,'delete_skill',revision=otherrev,record=rec)
        denied(owner,'delete_skill',revision=rev,record=rec)
        assert entry['topics']==['debugging','testing']
        assert 'mobile' not in json.dumps(snapshot()).lower()
        actual=read(owner,'skills/'+rec,purpose='preview')
        assert actual=={'revision':fresh,'project':detail['project']}
        edit=read(owner,'skills/'+rec,purpose='edit')
        assert edit['repository']=='octocat/Hello-World' and edit['notes']['testing']==detail['testing']
        assert read(owner,'referrals/evidence',record=rec,topic='testing')['fields']=={'testing':detail['testing']}
        assert 'Flutter' not in str(read(owner,'referrals/evidence'))
        assert read(owner,'referrals/city',city='Kakinada',skill='Flutter')['matched']>=1
        for kwargs in ({},{'record':rec,'answer':'Unapproved text'},{'record':'bad'}):
            denied(owner,'request_referral',id=offer,revision=fresh,**kwargs)
        for tool in ('jobs','referrals'):
            fresh=post(owner,'save_schedule',revision=fresh,tool=tool,hours=6,city='Kakinada')
        for _ in range(60):
            snap=snapshot()
            if {hit['tool'] for hit in snap['alerts']}=={'jobs','referrals'}:break
            time.sleep(.3)
        assert len(snap['alerts'])==2,snap['alerts']
        fresh=post(owner,'toggle_skill',record=rec,enabled=False,revision=fresh)
        assert not snapshot()['alerts']
        assert not read(owner,'referrals/city',city='Kakinada',skill='Flutter')['matched']
        denied(owner,'request_referral',record=rec,id=offer,revision=fresh)
        assert owner.get(preview(rec),params={'purpose':'preview'},timeout=8).status_code==409
        assert read(owner,'skills/'+rec,purpose='edit')['notes']['testing']==detail['testing']
        fresh=post(owner,'toggle_skill',record=rec,enabled=True,revision=fresh)
        thread=post(owner,'request_referral',record=rec,id=offer,revision=fresh)
        peer=lambda:read(provider,'referrals')['threads'][0]
        assert peer()['years']==1 and peer()['answer']==detail['project'] and not peer()['evidence']
        assert all(x not in str(peer()) for x in (rec,'octocat','Primary','Hidden mobile','Mobile tests only'))
        fresh=post(owner,'toggle_skill',revision=fresh,record=rec,enabled=False)
        denied(owner,'respond_screening',id=thread,topic='testing',decision='share',revision=fresh)
        assert owner.get(BASE+'referrals/evidence',params=dict(record=rec,topic='testing'),timeout=8).status_code==409
        fresh=post(owner,'toggle_skill',revision=fresh,record=rec,enabled=True)
        post(owner,'respond_screening',id=thread,topic='testing',decision='share',revision=fresh)
        assert peer()['evidence']==detail['testing']
        fresh=post(owner,'edit_note',revision=fresh,topic='testing',body='Another primary answer')
        assert peer()['evidence']==detail['testing']
        for account in (provider,owner):
            post(account,'approve_referral',id=thread)
        post(provider,'referral_note',id=thread,body='The chat stays open')
        bad={**detail,'skill':'Java'}
        denied(owner,'save_skill',record=rec,revision=fresh,**bad)
        assert peer()['evidence']==detail['testing']
        fresh=post(owner,'save_skill',record=rec,revision=fresh,**{**detail,'project':'Private new version'})
        assert peer()['removed'] and peer()['answer'] is None and peer()['evidence'] is None and peer()['notes']
        assert all(x not in str(peer()) for x in ('Private new version','Approved mobile','Mobile tests only','Primary'))
        assert owner.get(preview(rec),params={'purpose':'edit'},timeout=8).status_code==409
        latest=snapshot()['memory']['skills'][0]['record']
        assert latest!=rec
        with ThreadPoolExecutor(2) as pool:
            work=[pool.submit(reply,owner,dict(op='toggle_skill',enabled=False,revision=fresh,record=latest,confirm=True)) for _ in range(2)]
        assert sorted(w.result() for w in work)==[200,409]
        fresh=post(owner,'delete_skill',revision=snapshot()['memory']['revision'],record=latest)
        assert not snapshot()['memory']['skills'] and peer()['notes']
        fresh=post(owner,'save_skill',revision=fresh,**detail)
        post(owner,'forget_memory',revision=fresh)
        assert not snapshot()['memory'] and not snapshot()['schedules'] and not read(provider,'referrals')['threads']
        print('PASS skill isolation, source controls, independent years, schedules, stale edits, approvals, erasure and chat retention')
    finally:
        for s in accounts:
            post(s,'delete')

if __name__=='__main__':
    run('--github' in sys.argv)
