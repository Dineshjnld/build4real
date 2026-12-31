"""Exercise two browser policies with disposable, isolated demo accounts."""
import argparse
from time import perf_counter
from uuid import uuid4
from playwright.sync_api import expect, sync_playwright

parser = argparse.ArgumentParser()
parser.add_argument('--publish-temporary-test-on-render', action='store_true')
parser.add_argument('--require-team-relay', action='store_true',
                    help='Require recipient-only team update events for Telegram relay.')
args = parser.parse_args()
origin = 'https://build4real-app.onrender.com' if args.publish_temporary_test_on_render else 'http://127.0.0.1:8746'
base = origin + '/api/'
headers = {'Origin': origin}


def action(p, op, **attrs):
    r = p.request.post(base+'workspace', headers=headers, data=dict(op=op, confirm=True, **attrs))
    if not r.ok:
        raise RuntimeError(f'{op} HTTP {r.status}')


def project(p):
    return next(row for row in p.request.get(base+'workspace').json()['projects'] if row['mine'])


def exchange(p, **fields):
    payload = dict(kind='team', session=sessions[p], id=item['id'], arrived=True, confirm=True, **fields)
    return p.request.post(base+'meeting', headers=headers, data=payload)


with sync_playwright() as pw:
    browser = pw.chromium.launch()
    host, guest = [browser.new_page() for _ in range(2)]
    sessions = {p:str(uuid4()) for p in [host,guest]}
    created = []
    try:
        for page, name in [(host,'QA Host'), (guest,'QA Guest')]:
            page.goto(origin+'/assets/city-meetings.js')
            page.evaluate("async()=>{window.policy=(await import('/assets/city-meetings.js')).negotiate}")
            action(page,'start',alias=name,adult=True,consent=True)
            created.append(page)
        action(guest,'agent_memory',skill='Flutter',interest='Developer',years=1,
               project='QA test only',testing='QA test only',debugging='Private QA note')
        action(host,'create',name='Build4Real QA test — no applications',brief='Temporary integration check only.',
               task='Check a test signal',skill='Flutter',minutes=30,done='Signal received',publish=True)
        item=project(host)
        assert exchange(host).ok
        for page in [guest, host, guest]:
            state=exchange(page).json()
            assert state['ready'] and 'Private QA note' not in str(state)
            turn=page.evaluate("s=>policy(s,48,{kind:'team',minutes:30},'pair')",state)
            result=exchange(page,**turn).json()
        assert result['decision'] is True and result['proposal']=='pair' and result['response']=='pair'
        assert exchange(host).json()['decision'] is True
        print('Both browser policies agreed on pair work',result['bid'],result['counter'],flush=True)
        assert not project(host)['requests']
        action(guest,'apply',id=item['id'],revision=item['revision'],note='QA request only')
        row=project(host)
        request=row['requests'][0]
        assert request['note']=='QA request only' and request['state']=='pending'
        application = origin + '/#workspace/projects/' + item['id']
        for page in (host, guest):
            page.goto(application, wait_until='domcontentloaded')
            expect(page.locator('.lead-projects')).to_contain_text('pending')
            expect(page.locator('.lead-projects')).to_contain_text('QA request only')
        outsider = browser.new_page()
        try:
            outsider.goto(application, wait_until='domcontentloaded')
            expect(outsider.locator('.lead-projects')).to_contain_text('This application is unavailable.')
            expect(outsider.locator('#content')).not_to_contain_text('QA request only')
            action(outsider, 'start', alias='QA Bystander', adult=True, consent=True)
            try:
                outsider.reload(wait_until='domcontentloaded')
                expect(outsider.locator('.lead-projects')).to_contain_text('This application is unavailable.')
                expect(outsider.locator('#content')).not_to_contain_text('QA request only')
            finally:
                action(outsider, 'delete')
                assert outsider.request.get(base+'agents/events?after=0').status in (401,403)
        finally:
            outsider.close()
        print('Application link opens for participants and hides details from guests', flush=True)
        action(host,'accept',id=row['id'],revision=row['revision'],request=request['id'])
        for page in [host,guest]:
            events=page.request.get(base+'agents/events?after=0').json()['events']
            assert [e['event_type'] for e in events]==['approval.requested','collaboration.accepted']
            assert all(e['session_id']==request['id'] for e in events)
            assert 'QA request only' not in str(events)
        print('Participant event delivery and approval passed',flush=True)
        guest.set_viewport_size({'width': 390, 'height': 844})
        for page in (host, guest):
            page.goto(origin + '/#messages/team/' + request['id'], wait_until='domcontentloaded')
            expect(page.locator('.team-room')).to_contain_text('Check a test signal', timeout=20000)
            expect(page.get_by_label('Discussion project')).to_have_value(item['id'])
        host.get_by_label('Question for teammate agent').select_option('1')
        started = perf_counter()
        host.get_by_role('button', name='Approve & ask', exact=True).click()
        reply = guest.get_by_role('button', name='Approve & reply', exact=True)
        expect(reply).to_be_visible(timeout=15000)
        question_seconds = perf_counter() - started
        expect(guest.locator('.live-draft')).to_contain_text('Signal received')
        expect(host.locator('.tr-thread')).not_to_contain_text('Signal received')
        started = perf_counter()
        reply.click()
        expect(host.locator('.tr-thread')).to_contain_text('Signal received', timeout=15000)
        reply_seconds = perf_counter() - started
        for page in (host, guest):
            expect(page.locator('.tr-thread li')).to_have_count(2)
        if args.require_team_relay:
            for page in (host, guest):
                response = page.request.get(base+'agents/events?after=0')
                assert response.ok, response.status
                updates = [event for event in response.json()['events']
                           if event['event_type'] == 'agent.message.sent']
                assert len(updates) == 1, 'Expected one incoming team update. Verify database migration 0012.'
                update = updates[0]
                assert update['session_id'] == request['id']
                assert update['channel'] == 'team'
                assert (update['source_agent_id'], update['target_agent_id']) == ('peer', 'self')
                assert update['message'] == 'New private team update.'
                assert 'Signal received' not in str(update)
            print('Both accounts received one private team update relay event', flush=True)
        print(f'Desktop-to-mobile question {question_seconds:.2f}s, mobile-to-desktop reply '
              f'{reply_seconds:.2f}s, both without reload', flush=True)
    finally:
        errors=[]
        for page in reversed(created):
            try:
                action(page,'delete')
                assert page.request.get(base+'agents/events?after=0').status in (401,403)
            except Exception as exc:
                errors.append(type(exc).__name__)
        browser.close()
        if errors:
            raise RuntimeError('Check disposable account cleanup',errors)
        print('Disposable accounts removed',len(created))
