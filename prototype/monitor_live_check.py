import requests
from playwright.sync_api import sync_playwright,expect
def command(cmd):
    r=requests.post('http://127.0.0.1:8748/feeds',data=cmd,headers={'Origin':'http://127.0.0.1:8746','Content-Type':'text/plain'},timeout=6)
    r.raise_for_status()
    return r.json()
assert not command('status')['enabled']
with sync_playwright() as pw:
    b=pw.chromium.launch(channel='chrome')
    p=b.new_page(viewport=dict(width=375,height=880))
    errors=[]
    p.on('pageerror',lambda e:errors.append(str(e)))
    try:
        p.goto('http://127.0.0.1:8746/')
        p.locator('#feed-monitor summary').click()
        expect(p.locator('#feed-badge')).to_have_text('Manual')
        p.locator('#feed-toggle').click()
        expect(p.locator('#feed-status')).to_contain_text('Next check',timeout=65000)
        state=command('status')
        print(state)
        assert state['enabled'] and set(state['results'])=={'jobs','events','employers'}
        assert all(v['state']!='failed' for v in state['results'].values())
        p.locator('#feed-toggle').click()
        expect(p.locator('#feed-badge')).to_have_text('Manual')
        assert not command('status')['enabled']
        assert p.evaluate('document.documentElement.scrollWidth<=innerWidth') and not errors,errors
    finally:
        command('disable')
        b.close()
print('PASS explicit opt-in, live refresh, status and stop')
