"""Local end-to-end passkey lifecycle. Use disposable virtual authenticators only."""
from uuid import uuid4
from playwright.sync_api import sync_playwright,expect
from screening_ui_check import BASE,ORIGIN,HOME,api,button
from accessibility_check import AXE,RUN,OUT
from devdb import base, port
import os,subprocess
def sql(statement):
 env=dict(os.environ,PGPASSWORD=(base/'local-password').read_text().strip())
 return subprocess.check_output(['psql','-X','-qAt','-v','ON_ERROR_STOP=1','-h','127.0.0.1','-p',port,
  '-U','b4r_local','-d','postgres','-c',statement],env=env,text=True).strip()


def status(page):
    result=page.request.get(BASE+'auth/status')
    assert result.ok
    return result.json()


def auth(page,action,expected=200,**body):
    result=page.request.post(BASE+'auth/'+action,headers=ORIGIN,data=body)
    assert result.status==expected,(action,result.status)
    return result.json()


def modal(page):
    button(page,'Account and security').click()
    panel=page.locator('#account-panel')
    expect(panel.locator('.ac-intro')).to_be_visible()
    return panel


def validate_layout(page,name):
    for width,height in [(320,568),(360,740),(390,844),(430,932),(768,1024),(844,390),(1366,768)]:
        page.set_viewport_size(dict(width=width,height=height))
        assert page.evaluate("""()=> {
          const d=document.querySelector('#account-panel')
          return d.clientWidth>=d.scrollWidth-1&&document.documentElement.scrollWidth<=innerWidth+1&&
            [...d.querySelectorAll('button,input,summary')].every(el=>!el.getClientRects().length||el.clientHeight>=36)
        }"""),(width,name)
        if width in (390,1366):
            page.locator('#account-panel').evaluate('d=>d.scrollTop=0')
            page.screenshot(path=OUT/f'account-{name}-{width}.png')
            page.evaluate(AXE.read_text(encoding='utf8')+'\n;void 0')
            failures=page.evaluate(RUN)['violations']
            assert not failures,failures


def ceremony(page,control,issuer=None):
    """Copy only a synthetic credential between isolated Chrome CDP targets."""
    with page.expect_popup() as opened:
        button(page,control).click()
    popup=opened.value
    popup.set_default_timeout(12000)
    assert popup.url=='http://localhost:8746/passkey'
    cdp=popup.context.new_cdp_session(popup)
    cdp.send('WebAuthn.enable')
    device=cdp.send('WebAuthn.addVirtualAuthenticator',{'options':{
        'protocol':'ctap2','transport':'internal','hasResidentKey':True,
        'hasUserVerification':True,'isUserVerified':True,'automaticPresenceSimulation':True}})
    issued=[]
    if issuer:
        cdp.send('WebAuthn.addCredential',{**device,'credential':issuer})
    def remember(event):
        issued.append(event['credential'])
    cdp.on('WebAuthn.credentialAdded',remember)
    cdp.on('WebAuthn.credentialAsserted',remember)
    with page.expect_response(lambda r:r.url==BASE+'auth/finish',timeout=15000) as done:
        button(popup,'Continue').click()
    assert done.value.ok,done.value.status
    assert issued,'Missing virtual passkey event'
    return issued[-1]


def run(browser):
    alias='Auth'+uuid4().hex
    owner,other,outsider=[browser.new_page(reduced_motion='reduce',viewport={'width':1366,'height':768}) for _ in range(3)]
    errors=[]
    for page in (owner,other,outsider):
        page.set_default_timeout(15000)
        page.on('pageerror',lambda e:errors.append(str(e)))
        page.on('dialog',lambda d:d.accept())
    try:
        api(owner,'start',alias=alias,adult=True,consent=True)
        api(owner,'profile',skills='Private Rust skill',availability='Sunday',sharing=False)
        api(owner,'workspace_view',view='projects',revision=0)
        before=status(owner)
        assert not before['protected'] and before['signedIn']
        bootstrap=owner.context.cookies()
        owner.goto(HOME+'/#workspace')
        expect(owner.locator('#inbox-sync')).to_have_text('Live inbox')
        assert 'b4r_session' not in owner.evaluate('document.cookie')
        panel=modal(owner)
        await_label=panel.locator('#ac-name')
        await_label.fill('Work laptop')
        await_label.press('Tab')
        validate_layout(owner,'setup')
        key=ceremony(owner,'Create passkey')
        expect(panel.locator('[role=status]')).to_contain_text('Passkey added')
        current=status(owner)
        assert current['session']!=before['session'] and current['protected']
        assert current['expires']==before['expires'] and len(current['keys'])==1
        outsider.context.add_cookies(bootstrap)
        assert status(outsider)=={'signedIn':False}
        auth(outsider,'finish',401,credential={})
        print('PASS registration, session rotation, old cookie rejection and single-use state',flush=True)
        button(owner,'Sign out').click()
        expect(owner.locator('#account-panel')).to_be_hidden()
        assert not status(owner)['signedIn']
        modal(owner)
        key=ceremony(owner,'Sign in with a passkey',key)
        expect(owner.locator('#inbox-sync')).to_have_text('Live inbox')
        assert owner.request.get(BASE+'workspace').json()['profile']['skills']=='Private Rust skill'
        expect(owner.locator('#view-picker')).to_have_text('Projects')
        expect(owner.locator('.lead-projects')).to_be_visible()
        print('PASS sign out, discoverable sign-in and private profile recovery',flush=True)
        other.goto(HOME+'/#workspace')
        modal(other)
        key=ceremony(other,'Sign in with a passkey',key)
        expect(other.locator('#inbox-sync')).to_have_text('Live inbox')
        modal(other)
        expect(other.locator('#account-panel')).to_contain_text('Work laptop')
        other_id=status(other)['session']
        button(owner,'Dark workspace').click()
        panel=modal(owner)
        validate_layout(owner,'sessions')
        assert len(status(owner)['sessions'])==2
        api(outsider,'start',alias=alias+'B',adult=True,consent=True)
        auth(outsider,'manage',409,confirm=True,op='end_session',id=other_id)
        auth(owner,'manage',409,confirm=True,op='remove_key',id=current['keys'][0]['id'])
        auth(owner,'manage',400,confirm=False,op='end_session',id=other_id)
        assert len(status(owner)['sessions'])==2
        api(outsider,'delete')
        button(owner,'End').click()
        expect(panel.locator('[role=status]')).to_contain_text('Session list updated')
        expect(other.locator('#account-panel')).to_be_hidden()
        assert status(other)=={'signedIn':False}
        assert 'Work laptop' not in other.locator('body').inner_text()
        print('PASS device controls, cross-account isolation, active key protection, session revocation and private panel reset',flush=True)
        uid=status(owner)['session']
        sql(f"UPDATE account_sessions SET issued=now()-interval '6 minutes' WHERE id='{uid}' AND owner_id IN (SELECT id FROM people WHERE alias='{alias}')")
        auth(owner,'begin',428,op='register',confirm=True,label='Too soon')
        assert owner.request.post(BASE+'workspace',headers=ORIGIN,data={'op':'delete','confirm':True}).status==428
        button(owner,'Close account').click()
        panel=modal(owner)
        key=ceremony(owner,'Verify again',key)
        expect(panel.locator('[role=status]')).to_contain_text('Passkey verified')
        assert status(owner)['session']!=uid
        panel.locator('summary').click()
        panel.locator('#ac-name').fill('Second device')
        ceremony(owner,'Add passkey')
        expect(panel.locator('[role=status]')).to_contain_text('Passkey added')
        assert len(status(owner)['keys'])==2
        button(owner,'Remove').click()
        expect(panel.locator('[role=status]')).to_contain_text('Passkey removed')
        assert len(status(owner)['keys'])==1
        api(owner,'delete')
        assert status(owner)=={'signedIn':False}
        assert not errors,errors
        print('PASS recent verification gate, secondary key, removal, deletion and 14 responsive modal checks with four axe audits')
    finally:
        sql(f"DELETE FROM people WHERE alias IN ('{alias}','{alias}B')")
        for page in (owner,other,outsider):
            page.close()


if __name__=='__main__':
    with sync_playwright() as pw:
        browser=pw.chromium.launch(channel='chrome')
        run(browser)
        browser.close()
