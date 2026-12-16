"""Run after npm run build:studio. Exercise both interfaces in offline Chrome."""
import json
import os
import re
from pathlib import Path
from tempfile import TemporaryDirectory

from playwright.sync_api import sync_playwright, expect

ROOT = Path(__file__).resolve().parents[1]
CJK = re.compile(r"[\u4e00-\u9fff]+")


def check_english(page):
    # Include hidden SVG labels, menu options, tooltips and accessibility names.
    text = page.locator("#root").evaluate("""root => [
        root.textContent, document.title,
        ...Array.from(root.querySelectorAll('*'), e =>
            ['title','aria-label','placeholder'].map(k=>e.getAttribute(k)).join(' '))
    ].join('\\n')""")
    assert not CJK.search(text.replace('中文', '')), CJK.findall(text)


def check(browser, tmp):
    page = browser.new_page(offline=True, viewport=dict(width=1366, height=768))
    errors = []
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.set_default_timeout(4000)
    page.goto((ROOT / "dist/FlowStory-Studio.html").as_uri() + '?lang=en')

    def button(name):
        return page.get_by_role("button", name=name, exact=True)

    def panels():
        for tab in page.locator(".inspector nav button").all():
            tab.click()
            check_english(page)

    button("Director").wait_for()
    panels()
    button("Director").click()
    button("Edit stage JSON").click()
    stage = page.locator("[data-stage-draft]")
    stage.fill('{')
    button('Apply stage').click()
    expect(page.get_by_role('alert')).to_contain_text('Invalid JSON')
    button('Cancel').click()
    button('Open').click()
    check_english(page)
    page.locator('.options button').nth(1).click()
    panels()
    button("Layers and keys").click()
    button("Add layer").click()
    expect(page.get_by_label("Layer name", exact=True)).to_have_value("Asset 1")
    check_english(page)
    button("Project").click()
    title = page.get_by_label('Project name', exact=True)
    title.fill("Keep this draft")
    button('中文').click()
    expect(page.get_by_label("项目名称")).to_have_value("Keep this draft")
    button("EN").click()
    expect(title).to_have_value("Keep this draft")
    title.fill('')
    expect(page.locator('.issue')).to_be_visible()
    check_english(page)
    title.fill("Keep this draft")
    button("Export").click()
    check_english(page)
    button("Close").click()

    # Use neutral English content so any untranslated built-in string stands out.
    story = json.loads(CJK.sub('Example', (ROOT / "examples/flowstory-self.json").read_text()))
    story['project']['lang'] = 'en'
    path = tmp / 'lessons.json'
    path.write_text(json.dumps(story))
    button('Open').click()
    with page.expect_file_chooser() as choice:
        page.locator('.options button').first.click()
    choice.value.set_files(path)
    page.locator('dialog').wait_for(state='hidden')
    button("Export").click()
    with page.expect_download() as download:
        page.locator('.options button').first.click()
    html = tmp / 'lessons.html'
    download.value.save_as(html)
    page.goto(html.as_uri())
    page.locator('.walk-tabs button').nth(1).click()
    check_english(page)
    page.locator('.fs-lang').click()
    expect(button('首页概览')).to_be_visible()
    page.locator('.fs-lang').click()
    scenes = [None, 'translate', 'validate', 'narrate', 'pack', None, 'sync', 'timing', 'trace']
    for i, scene in enumerate(scenes):
        page.locator('.fs-scene-cta').click()
        page.locator('.lesson-library section section button').nth(i).click()
        page.locator('.fs-play-btn').click()
        for at in [200, 500, 810]:
            page.locator('#fs-scrub').evaluate("""(el, at)=>{
                Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(el,at);
                el.dispatchEvent(new Event('input',{bubbles:true}))}""", at)
            if scene == 'pack':
                expect(page.locator('.factory-drawing')).to_be_visible()
            elif scene:
                expect(page.locator(f'[data-lesson="{scene}"]')).to_be_visible()
            check_english(page)
        page.locator('.fs-lang').click()
        expect(page.locator('.fs-home-link')).to_have_text('首页概览')
        page.locator('.fs-lang').click()
        page.locator('.fs-home-link').click()
    assert not errors, errors


with sync_playwright() as w, TemporaryDirectory() as tmp:
    browser = w.chromium.launch(executable_path=os.getenv("CHROME_BIN", "/usr/bin/google-chrome"))
    try:
        check(browser, Path(tmp))
        print("Offline bilingual Studio and lesson checks passed")
    finally:
        browser.close()
