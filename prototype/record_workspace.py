"""Create a silent local UI preview using only a temporary, fictional account."""
import json
from pathlib import Path
import subprocess
import tempfile
from time import perf_counter
from playwright.sync_api import sync_playwright,expect
from screening_ui_check import HOME,api,button

OUT=Path(__file__).resolve().parents[1]/'research'
SIZE=dict(width=1440,height=900)


def probe(path):
    raw=subprocess.check_output(['ffprobe','-v','error','-select_streams','v:0',
        '-show_entries','stream=codec_name,width,height:format=duration','-of','json',str(path)])
    result=json.loads(raw)
    assert all(result['streams'][0][k]==v for k,v in SIZE.items())
    return float(result['format']['duration'])


def capture(browser,folder):
    context=browser.new_context(viewport=SIZE,record_video_dir=folder,record_video_size=SIZE)
    p=context.new_page()
    p.set_default_timeout(20000)
    errors=[]
    p.on('pageerror',lambda e:errors.append(str(e)))
    p.on('request',lambda r:errors.append('Unexpected model request') if '/api/ai/' in r.url else None)
    def choose(target):
        target.hover()
        p.wait_for_timeout(370)
        target.click()
    api(p,'start',alias='Builder Demo',adult=True,consent=True)
    try:
        api(p,'agent_memory',skill='Python',interest='Hyderabad',years=1,project='A fictional weather dashboard')
        p.goto(HOME+'/#workspace',wait_until='domcontentloaded')
        expect(p.locator('.agent-figure')).to_be_visible()
        p.evaluate('document.fonts.ready')
        start=perf_counter()
        p.wait_for_timeout(2100)
        choose(p.locator('.fn-feed'))
        expect(p.locator('.flow-inspector')).to_contain_text('24 hours')
        p.wait_for_timeout(1600)
        choose(button(p,'Run scout'))
        expect(p.locator('.flow-caption')).to_contain_text('Scout refreshed',timeout=18000)
        p.wait_for_timeout(1600)
        choose(button(p,'Runs'))
        p.locator('.trace-history').select_option('1')
        expect(p.locator('.flow-inspector')).to_contain_text('Saved summary')
        p.wait_for_timeout(2100)
        choose(button(p,'Graph'))
        choose(p.locator('.fn-rank'))
        p.wait_for_timeout(1600)
        choose(button(p,'Review job picks'))
        expect(p.locator('.role-row').first).to_be_visible()
        p.wait_for_timeout(2000)
        search=p.get_by_role('searchbox',name='Ask your workspace agent')
        search.select_text()
        search.press_sequentially('Map Python roles',delay=88)
        p.wait_for_timeout(480)
        search.press('Enter')
        expect(p.locator('#desk-atlas')).to_have_attribute('data-ready','true',timeout=20000)
        expect(p.locator('.match-pin').first).to_be_visible()
        p.wait_for_timeout(2400)
        p.locator('#desk-map-city').select_option('Hyderabad')
        expect(p.locator('#desk-map-list article').first).to_be_visible()
        p.wait_for_timeout(2000)
        p.keyboard.press('Escape')
        expect(p.locator('#desk-map')).to_be_hidden()
        p.wait_for_timeout(650)
        choose(button(p,'Dark workspace'))
        p.mouse.move(12,12)
        p.wait_for_timeout(2600)
        assert not errors,errors
        length=perf_counter()-start
    finally:
        api(p,'delete')
        context.close()
    return p.video.path(),length


def render():
    with tempfile.TemporaryDirectory(prefix='b4r-preview-') as folder:
        with sync_playwright() as pw:
            browser=pw.chromium.launch(channel='chrome')
            raw,length=capture(browser,folder)
            browser.close()
        trim=max(0,probe(raw)-length)
        out=OUT/'workspace-tour.mp4'
        subprocess.run(['ffmpeg','-v','error','-y','-i',str(raw),'-ss',str(trim),'-t',str(length-.35),
                        '-c:v','libx264','-crf','17','-preset','fast','-threads','3','-pix_fmt','yuv420p',
                        '-movflags','+faststart','-an',str(out)],check=True)
        duration=probe(out)
        assert 10<duration<60,duration
        print(out.name,round(duration,1),'seconds',out.stat().st_size,'bytes')
        subprocess.run(['ffmpeg','-v','error','-y','-i',str(out),'-vf',f'fps=8/{duration},scale=480:-2,tile=2x4',
                        '-frames:v','1',str(OUT/'workspace-tour-review.jpg')],check=True)


if __name__=='__main__':
    render()
