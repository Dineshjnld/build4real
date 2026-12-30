"""Exercise the account Inbox with isolated workspace responses."""
from datetime import datetime, timedelta, timezone
from playwright.sync_api import expect, sync_playwright
import check_wwaw


check_wwaw.DIST = check_wwaw.ROOT / 'prototype'
with check_wwaw.preview() as base, sync_playwright() as pw:
    browser = pw.chromium.launch()
    page = browser.new_page(viewport={'width': 390, 'height': 844})
    expiry = (datetime.now(timezone.utc) + timedelta(hours=1)).isoformat()
    sessions = [f'00000000-0000-4000-8000-00000000000{i}' for i in range(2)]
    projects = [
        dict(id=str(i), name=f'Project {i}', stage='active', owner='Host', mine=True,
             revision=1, task='Check layout', done='No overflow', updates=[],
             requests=[dict(id=sessions[i], state='accepted', alias='Guest')]) for i in range(2)
    ]
    board = dict(profile=dict(alias='Host', expires=expiry), projects=projects, builders=[])

    def respond(route):
        if route.request.url == base + 'api/workspace':
            route.fulfill(json=board)
        elif route.request.url.startswith(base) and '/api/' not in route.request.url:
            route.continue_()
        else:
            route.abort()

    page.route('**/*', respond)
    page.goto(base + '#messages/team/' + sessions[1], wait_until='domcontentloaded')
    picker = page.get_by_label('Discussion project')
    expect(picker).to_have_value('1', timeout=12000)
    entry = page.get_by_label('New team update')
    entry.fill('Unsent draft')
    projects[1]['updates'].append(dict(alias='Guest', note='Incoming reply'))
    page.wait_for_timeout(5500)
    expect(entry).to_have_value('Unsent draft')
    entry.fill('')
    expect(page.locator('.tr-thread')).to_contain_text('Incoming reply', timeout=11000)
    expect(picker).to_have_value('1')
    page.get_by_role('button', name='Pause updates').click()
    projects[1]['updates'].append(dict(alias='Guest', note='Second reply'))
    page.wait_for_timeout(5500)
    expect(page.locator('.tr-thread')).not_to_contain_text('Second reply')
    page.get_by_role('button', name='Resume updates').click()
    expect(page.locator('.tr-thread')).to_contain_text('Second reply', timeout=11000)
    expect(picker).to_have_value('1')
    print('Inbox refresh, project selection, draft protection and pause/resume passed')
    browser.close()
