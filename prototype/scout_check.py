from playwright.sync_api import sync_playwright,expect
with sync_playwright() as pw:
    b=pw.chromium.launch(channel='chrome')
    p=b.new_page(viewport={'width':1366,'height':950})
    errors=[]
    p.on('pageerror',lambda e:errors.append(str(e)))
    p.goto('http://127.0.0.1:8746/')
    expect(p.locator('#map-state')).to_contain_text('Project hubs',timeout=18000)
    p.locator('#try-scout').click()
    expect(p.locator('#planner')).to_have_value('scout')
    expect(p.locator('#ai-disclosure')).to_be_visible()
    p.locator('#city-query').press('Enter')
    expect(p.locator('#role-evidence')).to_contain_text('Astra checked 5 listings',timeout=32000)
    expect(p.locator('#roles article')).to_have_count(1)
    expect(p.locator('#roles')).to_contain_text('Software Trainee')
    expect(p.locator('#roles a')).to_have_attribute('href','https://www.sandspacetechnologies.com/careers')
    p.screenshot(path='research/scout.png')
    assert not errors,errors
    b.close()
print('PASS live Astra role search and source')
