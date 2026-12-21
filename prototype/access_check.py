"""Local tool revocation and note disclosure tests using short-lived demo accounts."""
from concurrent.futures import ThreadPoolExecutor
from uuid import uuid4
import requests
from screening_check import ROLE, BASE, read, denied, reply, post


def run(s, a, b, c):
    for i, account in enumerate((s, a, b, c)):
        post(account, 'start', alias='Scope demo '+str(i), adult=True, consent=True)
    secret, other, replacement = (str(uuid4()) for _ in range(3))
    profile = dict(skill='Python', interest='Trainee', project='Demo', years=2, testing=secret, debugging=other)
    rev = post(s, 'agent_memory', **profile)
    def memory():
        return read(s, 'referrals')['memory']
    def thread(member):
        return read(member, 'referrals')['threads'][0]
    def set_tool(tool, enabled):
        nonlocal rev
        old = rev
        rev = post(s, 'set_tool', tool=tool, enabled=enabled, revision=rev)
        assert rev != old and memory()['tools'][tool] is enabled
        denied(s, 'set_tool', tool=tool, enabled=not enabled, revision=old)
    assert memory()['topics']==['debugging','testing']
    assert memory()['tools']==dict(jobs=True, referrals=True, drafts=True)
    assert secret not in str(read(s))
    for override in (dict(tool='email'), dict(enabled='false'), dict(confirm=False), dict(owner='test')):
        denied(s, 'set_tool', **{**dict(tool='jobs',enabled=False,revision=rev), **override})
    denied(a,'set_tool',tool='jobs',enabled=False,revision=rev)
    offers = [post(member, 'offer_referral', job=ROLE, skill='Python', years=0, topic=topic)
              for member,topic in ((a,'testing'), (b,'testing'), (c,'debugging'))]
    set_tool('jobs', False)
    assert read(s, 'referrals/city', city='Vijayawada')['matched']>=3
    set_tool('referrals', False)
    city = read(s, 'referrals/city', city='Vijayawada')
    assert city['disabled'] and not city['total'] and not city['matched'] and not city['results']
    denied(s,'request_referral',id=offers[0],revision=rev)
    set_tool('referrals', True)
    ids = [post(s,'request_referral',id=offer,revision=rev) for offer in offers]
    set_tool('drafts', False)
    assert s.get(BASE+'referrals/evidence?topic=testing',timeout=6).status_code==409
    assert read(s,'referrals/evidence',edit='testing')['fields']=={'testing':secret}
    assert s.get(BASE+'referrals/evidence?edit=testing&topic=testing',timeout=6).status_code==400
    assert a.get(BASE+'referrals/evidence?edit=testing',timeout=6).status_code==409
    denied(s,'respond_screening',id=ids[0],topic='testing',decision='share',revision=rev)
    set_tool('drafts', True)
    for i, ident in enumerate(ids):
        post(s,'respond_screening',id=ident,topic='debugging' if i==2 else 'testing',decision='share',revision=rev)
    assert thread(a)['evidence']==thread(b)['evidence']==secret and thread(c)['evidence']==other
    for member in (s, a):
        post(member, 'approve_referral', id=ids[0])
    post(a,'referral_note',id=ids[0],body='Keep this conversation')
    denied(a,'revoke_answer',id=ids[0],revision=rev)
    denied(s,'revoke_answer',id=ids[0],revision=rev,confirm=False)
    post(s,'revoke_answer',id=ids[0],revision=rev)
    denied(s,'revoke_answer',id=ids[0],revision=rev)
    assert thread(a)['decision']=='withdrawn' and thread(a)['evidence'] is None
    assert thread(b)['evidence']==secret and secret not in str(read(a))
    for body in ('', 'x'*401, 'one\ntwo'):
        denied(s,'edit_note',topic='testing',revision=rev,body=body)
    denied(s,'delete_note',topic='unknown',revision=rev)
    denied(b,'delete_note',topic='testing',revision=rev)
    stale=rev
    rev=post(s,'edit_note',topic='testing',body=replacement,revision=rev)
    denied(s,'delete_note',topic='testing',revision=stale)
    assert thread(b)['decision']=='withdrawn' and thread(c)['evidence']==other
    assert read(s,'referrals/evidence',topic='testing')['fields']=={'testing':replacement}
    rev=post(s,'edit_note',topic='testing',body=secret,revision=rev)
    assert all(secret not in str(read(m)) and replacement not in str(read(m)) for m in (a,b,c))
    rev=post(s,'set_matching',paused=True,revision=rev)
    rev=post(s,'delete_note',topic='debugging',revision=rev)
    assert memory()['topics']==['testing'] and thread(c)['decision']=='withdrawn'
    assert other not in str(read(c)) and thread(a)['notes'][0]['body']=='Keep this conversation'
    # Two tabs write to the same revision. Exactly one operation commits.
    changes=[dict(op='set_tool',tool=t,enabled=False,revision=rev,confirm=True) for t in ('drafts','referrals')]
    with ThreadPoolExecutor(2) as executor:
        assert sorted(executor.map(lambda v: reply(s,v),changes))==[200,409]
    settings=memory()
    post(s,'agent_memory',revision=settings['revision'],**profile)
    assert memory()['tools']==settings['tools'] and memory()['paused']
    print('PASS three tool settings, scoped owner reads, paused edits, withdrawals, chat retention, stale and concurrent actions')


if __name__=='__main__':
    accounts=[requests.Session() for _ in range(4)]
    try:
        run(*accounts)
    finally:
        for account in accounts:
            if account.cookies:
                post(account, 'delete')
