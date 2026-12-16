"""Exercise station drilldowns in a voiced, illustrated project (default dist/orca.html)."""
from pathlib import Path
import sys
from playwright.sync_api import sync_playwright, expect


def check(browser, file, width):
    page = browser.new_page(viewport=dict(width=width, height=844), offline=True)
    page.set_default_timeout(4000)
    errors = []
    page.on("pageerror", lambda error: errors.append(str(error)))
    page.add_init_script("""window.clips=[];const A=Audio;
        window.Audio=function(...args){const a=new A(...args);clips.push(a);return a}""")
    page.goto(Path(file).resolve().as_uri())
    spec = page.evaluate("JSON.parse(document.querySelector('#flowstory-data').textContent).spec")
    if spec.get('guide'):
        page.get_by_role('button', name='首页概览').click()
    page.locator('.fs-primary-cta').click()
    page.locator('.fs-play-btn').click()
    seen = set()
    for index, act in enumerate(spec['acts']):
        page.locator('.fs-act-tab').nth(index).click()
        for i, station in enumerate(act['stations']):
            page.locator('.fs-stop').nth(i).click()
            page.locator('.watch-lesson').click()
            page.wait_for_function("clips.at(-1)?.currentTime>0.1 && !clips.at(-1).paused")
            page.locator('.fs-play-btn').click()
            page.locator('#fs-scrub').evaluate("""el=>{
                Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(el,'555');
                el.dispatchEvent(new Event('input',{bubbles:true}))}""")
            expect(page.locator('.mechanism-route strong')).to_have_text(station['metaphorTitle'])
            visual = page.locator('.mechanism').get_attribute('data-visual')
            seen.add(visual)
            expect(page.locator('.lesson-beat')).to_have_count(3)
            page.locator('.lesson-beat').last.click()
            expect(page.locator('#fs-scrub')).to_have_value('890')
            page.get_by_role('button', name='返回全景').click()
    assert not errors, errors
    assert seen == {('custom' if s['animation'].get('stage') else s['animation']['visual']) for a in spec['acts'] for s in a['steps'] if s.get('animation')}
    print(file, width, len(seen), 'visuals OK', flush=True)
    page.close()


with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path='/usr/bin/google-chrome')
    try:
        for path in sys.argv[1:] or ['dist/orca.html']:
            for width in [1366, 390]:
                check(browser, path, width)
    finally:
        browser.close()
