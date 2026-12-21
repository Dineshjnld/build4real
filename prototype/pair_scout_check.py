from playwright.sync_api import sync_playwright,expect
with sync_playwright() as pw:
 b=pw.chromium.launch(channel="chrome")
 for width in (375,1440):
  p=b.new_page(viewport=dict(width=width,height=920),reduced_motion="reduce")
  errors=[]
  p.on("pageerror",lambda e:errors.append(str(e)))
  p.goto("http://127.0.0.1:8746/")
  expect(p.locator("#map-state")).to_contain_text("Project hubs",timeout=25000)
  p.locator("#country").select_option("IN")
  p.locator("#compare-picker summary").click()
  expect(p.locator("#city-a option[value=Kakinada]")).to_have_count(1)
  p.locator("#pair-priority").select_option("0")
  p.locator("#suggest-pair").click()
  expect(p.locator("#compare-help")).to_contain_text("Most roles")
  cities=[p.locator("#city-"+k).input_value() for k in "ab"]
  assert len(set(cities))==2 and all(cities)
  print(cities)
  p.locator("#compare-form .primary").click()
  expect(p.locator(".pair-pin")).to_have_count(2)
  for city in cities:expect(p.locator("#comparison")).to_contain_text(city)
  expect(p.locator(".maplibregl-ctrl-scale")).to_be_visible()
  assert p.evaluate("document.documentElement.scrollWidth<=innerWidth")
  assert not errors,errors
  p.close()
 b.close()
