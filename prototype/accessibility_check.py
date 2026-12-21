"""Run axe-core on an isolated browser with no saved user or model credentials."""
from pathlib import Path
import os
import json
from playwright.sync_api import sync_playwright, expect
from layout_matrix_check import HOME,OUT,SCREENS

AXE=Path(os.environ.get('B4R_AXE', Path(os.environ.get('LOCALAPPDATA','.'))/'Build4Real/layout-audit/node_modules/axe-core/axe.min.js'))
RUN="""async () => {
 const {violations,incomplete}=await window.axe.run(document,{
   runOnly:{type:'tag',values:['wcag2a','wcag2aa','wcag21a','wcag21aa','wcag22aa']},
   resultTypes:['violations','incomplete']
 })
 return {
   review:incomplete.map(i=>i.id),
   violations:violations.map(v=>({id:v.id,impact:v.impact,count:v.nodes.length,
      examples:v.nodes.slice(0,5).map(n=>({selector:n.target,issue:n.failureSummary}))}))
 }
}"""


def audit(browser):
    results={}
    page=browser.new_page(viewport=dict(width=1366,height=768),reduced_motion='reduce')
    page.goto(HOME+'#workspace')
    page.evaluate(AXE.read_text(encoding='utf8')+'\n;void 0')
    def verify(name):
        results[name]=page.evaluate(RUN)
        print(name,[(v['id'],v['count']) for v in results[name]['violations']],flush=True)
    for width,height in [(1366,768),(390,844)]:
        page.set_viewport_size(dict(width=width,height=height))
        for screen in SCREENS:
            page.evaluate('(s)=>location.hash=s',screen)
            expect(page.locator('body')).to_have_attribute('data-screen',screen)
            if screen!='discover':
                page.wait_for_selector('#content > *:visible')
            else:
                expect(page.locator('#map-state')).to_contain_text('Project hubs',timeout=18000)
            page.evaluate('document.fonts.ready')
            verify(f'{screen}-{width}')
            if screen=='workspace':
                page.locator('.agent-figure').click()
                verify(f'activity-{width}')
                page.keyboard.press('Escape')
                page.locator('#ask').click()
                expect(page.locator('#ns-input')).to_be_visible(timeout=18000)
                verify(f'ask-{width}')
                page.keyboard.press('Escape')
                page.locator('#workspace-theme').click()
                verify(f'dark-{width}')
                page.locator('#workspace-theme').click()
    page.close()
    (OUT/'layout-accessibility.json').write_text(json.dumps(results,indent=2),encoding='utf8')
    assert not any(r['violations'] for r in results.values()),'Review research/layout-accessibility.json'


if __name__=='__main__':
    if not AXE.is_file():
        raise SystemExit('Set B4R_AXE to the local axe.min.js file. See REQUIREMENTS.md.')
    with sync_playwright() as pw:
        audit(pw.chromium.launch(channel='chrome'))
