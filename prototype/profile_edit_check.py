"""Preserve independent work across a primary profile change without inheriting consent."""
import requests
from screening_check import ROLE,post,read,denied


def run():
    accounts=[]
    owner,provider,pending,other=[requests.Session() for _ in range(4)]
    snapshot=lambda s:read(s,'referrals')
    peer=lambda s:snapshot(s)['threads'][0]
    rev=None
    base=dict(interest='Trainee',skill='Python',years=1,project='Original report',testing='Old evidence',debugging='',ownership='')
    def edit(replace,**fields):
        nonlocal rev
        rev=post(owner,'edit_profile',revision=rev,replace=replace,**{**base,**fields})
    try:
        for index,p in enumerate([owner,provider,pending,other]):
            post(p,'start',alias=f'Demo {index}',adult=True,consent=True)
            accounts.append(p)
        rev=post(owner,'agent_memory',**base)
        rev=post(owner,'save_skill',revision=rev,skill='Flutter',years=1,source='project',project='Extra mobile app')
        record=snapshot(owner)['memory']['skills'][0]['record']
        rev=post(owner,'save_schedule',revision=rev,tool='jobs',city='Kakinada',hours=6)
        rev=post(owner,'set_tool',tool='jobs',enabled=False,revision=rev)
        for s in (provider,pending):
            offer=post(s,'offer_referral',job=ROLE,skill='Python',years=1,topic='testing')
            thread=post(owner,'request_referral',id=offer,revision=rev)
            if s is pending:continue
            post(owner,'respond_screening',id=thread,topic='testing',decision='share',revision=rev)
            for a in (owner,s):post(a,'approve_referral',id=thread)
            post(s,'referral_note',id=thread,body='Keep this conversation')
        assert peer(provider)['answer']==base['project']
        for bad in (dict(replace=False,years=3),dict(replace=True,skill='Flutter'),
                    dict(replace=True),dict(replace=False,confirm=False),dict(replace=False,unexpected=True)):
            denied(owner,'edit_profile',revision=rev,**{**base,**bad})
        denied(other,'edit_profile',revision=rev,replace=False,**base)
        old=rev
        edit(False,interest='Software')
        denied(owner,'edit_profile',revision=old,replace=False,**base)
        assert peer(provider)['answer']==base['project'] and peer(provider)['evidence']==base['testing']
        assert peer(pending)['eligible']
        edit(False,testing='New note')
        assert peer(provider)['decision']=='withdrawn' and not peer(provider)['evidence']
        assert peer(provider)['answer']==base['project']
        edit(False)
        assert not peer(provider)['evidence']
        edit(True,project='Private second version')
        for s in (provider,pending):
            assert peer(s)['removed'] and not peer(s)['eligible'] and not peer(s)['answer'] and not peer(s)['evidence']
        denied(owner,'respond_screening',id=thread,topic='testing',decision='share',revision=rev)
        denied(pending,'approve_referral',id=thread)
        edit(True)
        assert not peer(provider)['answer'] and not peer(pending)['answer']
        assert peer(provider)['notes'][0]['body']=='Keep this conversation'
        assert snapshot(owner)['memory']['skills'][0]['record']==record
        assert not snapshot(owner)['memory']['tools']['jobs']
        assert snapshot(owner)['schedules']['jobs']['city']=='Kakinada'
        post(owner,'close_referral',id=thread)
        fresh=post(owner,'request_referral',id=offer,revision=rev)
        assert peer(pending)['answer']==base['project'] and not peer(pending)['removed']
        post(owner,'respond_screening',id=fresh,topic='testing',decision='share',revision=rev)
        assert peer(pending)['evidence']==base['testing']
        edit(True,years=2)
        assert not peer(pending)['answer'] and not peer(pending)['evidence']
        assert peer(provider)['notes']
        print('PASS keyword edit, CAS, immutable disclosures, no revival, new request, chats, tools, skills and schedules')
    finally:
        for member in accounts:post(member,'delete')

if __name__=='__main__':
    run()
