"""Private referral records, simultaneous requests and local moderator controls."""
from concurrent.futures import ThreadPoolExecutor
from threading import Barrier
from uuid import uuid4
import requests
from screening_check import post, read, denied, reply, ROLE
from review_referrals import review


def snapshot(s):
    return read(s, 'referrals')


def check(a, b, c):
    revisions = {}
    offers = {}
    for s, alias in zip([a,b,c], ['Red Kite','Blue Kite','Green Kite']):
        post(s,'start',alias=alias,adult=True,consent=True)
        revisions[s] = post(s,'agent_memory',skill='Python',interest='Trainee',
                            years=1,project='Fictional weather client')
        offers[s] = post(s,'offer_referral',job=ROLE,skill='Python',years=0)
    def request(s, peer):
        return dict(op='request_referral',id=offers[peer],revision=revisions[s],confirm=True)
    def visible(s, peer):
        return any(o['id']==offers[peer] for o in snapshot(s)['offers'])
    def city(s):
        return read(s,'referrals/city',city='Vijayawada',skill='Python')['matched']
    before=city(a)
    t=post(a,**request(a,b))
    ctx=dict(scope='thread',id=t)
    denied(c,'block_referral',**ctx)
    denied(a,'block_referral',scope='offer',id=offers[a])
    denied(c,'report_referral',**ctx,reason='Spam')
    denied(a,'report_referral',**ctx,reason='Spam',peer='override')
    denied(a,'report_referral',**ctx,reason='invalid')
    denied(a,'report_referral',**ctx,reason='Other',detail='a'*351)
    denied(a,'report_referral',**ctx,reason='Other',detail='a\nb')
    denied(a,'block_referral',**ctx,confirm=False)
    post(a,'approve_referral',id=t)
    denied(a,'referral_progress',id=t,stage='Applied')
    post(b,'approve_referral',id=t)
    post(a,'referral_note',id=t,body='Test message')
    denied(c,'referral_progress',id=t,stage='Applied')
    denied(a,'referral_progress',id=t,stage='Fake')
    post(a,'referral_progress',id=t,stage='Applied')
    first=snapshot(a)['threads'][0]['progress']
    assert first['stage']=='Applied' and not snapshot(b)['threads'][0]['progress']
    denied(a,'referral_progress',id=t,stage='Interviewing')
    post(b,'referral_progress',id=t,stage='Referred')
    post(a,'referral_progress',id=t,stage='Interviewing',revision=first['revision'])
    denied(a,'referral_progress',id=t,stage='Clear',revision=first['revision'])
    current=snapshot(a)['threads'][0]['progress']
    assert current['stage']=='Interviewing'
    post(a,'referral_progress',id=t,stage='Clear',revision=current['revision'])
    assert not snapshot(a)['threads'][0]['progress']
    assert snapshot(b)['threads'][0]['progress']['stage']=='Referred'
    detail='Test case '+str(uuid4())
    case=post(a,'report_referral',**ctx,reason='Spam',detail=detail)
    denied(a,'report_referral',**ctx,reason='Other',block=True)
    assert snapshot(a)['reports'][0]['state']=='pending' and visible(a,b)
    assert case not in str(read(b)) and case not in str(read(c))
    assert all(detail not in str(read(s)) for s in [a,b,c])
    record=next(r for r in review() if r['id']==case)
    assert record['detail']==detail and set(record)=={'id','created','job','reason','detail','state','reviewed'}
    assert review('resolve',case)==[case] and not review('resolve',case)
    assert snapshot(a)['reports'][0]['state']=='reviewed'
    post(b,**request(b,a))
    receipt=post(a,'block_referral',**ctx)
    assert receipt==snapshot(a)['blocks'][0]['id'] and not snapshot(b)['blocks']
    assert not snapshot(a)['threads'] and not snapshot(b)['threads']
    assert not visible(a,b) and not visible(b,a) and visible(c,b)
    assert city(a)==before-1
    denied(b,'referral_note',id=t,body='Should fail')
    denied(b,'unblock_referral',id=receipt)
    denied(b,**request(b,a))
    denied(a,**request(a,b))
    post(a,'unblock_referral',id=receipt)
    assert not snapshot(a)['threads'] and visible(a,b) and city(a)==before
    for _ in range(4):
        gate=Barrier(2)
        def attempt(s, payload):
            gate.wait(timeout=4)
            return reply(s,payload)
        with ThreadPoolExecutor(2) as pool:
            block=pool.submit(attempt,a,dict(op='block_referral',scope='offer',id=offers[b],confirm=True))
            reverse=pool.submit(attempt,b,request(b,a))
            assert (block.result(),reverse.result()) in [(200,200),(200,409)]
        assert not snapshot(a)['threads'] and not snapshot(b)['threads']
        post(a,'unblock_referral',id=snapshot(a)['blocks'][0]['id'])
        assert not snapshot(a)['threads']
    post(c,**request(c,b))
    case=post(a,'report_referral',scope='offer',id=offers[b],reason='Request for payment',block=True)
    assert snapshot(a)['blocks'] and not visible(a,b) and visible(c,b)
    try:
        review('restrict',case)
    except ValueError:
        pass
    else:
        raise AssertionError('Missing manual confirmation')
    assert review('restrict',case,confirm_restriction=True)==[case]
    assert snapshot(b)['restricted'] and not snapshot(b)['offers']
    assert not visible(c,b) and not snapshot(c)['threads'] and visible(c,a)
    denied(b,'offer_referral',job=ROLE,skill='Python',years=0)
    denied(b,**request(b,a))
    assert snapshot(a)['reports'][0]['state']=='reviewed'
    print('PASS independent outcome revisions, report privacy, reviewer controls, block races, city and inbox isolation')


if __name__=='__main__':
    members=[requests.Session() for _ in range(3)]
    try:
        check(*members)
    finally:
        for member in members:
            if member.cookies:
                post(member,'delete')
