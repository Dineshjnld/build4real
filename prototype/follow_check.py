from playwright.sync_api import sync_playwright,expect
with sync_playwright() as pw:
    b=pw.chromium.launch(channel='chrome',args=['--enable-webgl'])
    for w,h in [(1280,800),(390,844)]:
        p=b.new_page(viewport=dict(width=w,height=h))
        errors=[]
        p.on('pageerror',lambda e:errors.append(str(e)))
        p.on('console',lambda m:print(ascii(m.text[:110])) if m.type=='error' else None)
        p.goto('http://127.0.0.1:8746/#world',wait_until='domcontentloaded')
        expect(p.locator('.models-ready')).to_be_visible(timeout=90000)
        follow=p.locator('#follow-agent')
        follow.click()
        expect(follow).to_have_attribute('aria-pressed','true')
        p.wait_for_timeout(3400)
        p.screenshot(path=f'research/follow-{w}.png')
        p.locator('#tour-pause').click()
        actor=p.locator('.city-bot').first
        before=actor.get_attribute('data-anchor')
        p.wait_for_timeout(500)
        assert actor.get_attribute('data-anchor')==before
        p.locator('#tour-pause').click()
        p.mouse.move(w*.65,h*.52)
        p.mouse.down()
        p.mouse.move(w*.4,h*.5,steps=8)
        p.mouse.up()
        expect(follow).to_have_attribute('aria-pressed','false',timeout=12000)
        assert not errors,errors
        print('PASS follow, pause, resume and drag',w,flush=True)
        p.close()
    b.close()
