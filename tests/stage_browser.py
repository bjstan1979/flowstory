"""Offline custom stage checks using the checked-in director plan compiled with --audio."""
import json
import sys
from pathlib import Path
from playwright.sync_api import sync_playwright, expect

root = Path(__file__).resolve().parents[1]
story = Path(sys.argv[1]).resolve()


def check(browser):
    page = browser.new_page(offline=True, viewport=dict(width=1440, height=900))
    errors = []
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.set_default_timeout(4000)

    def click(name):
        page.get_by_role("button", name=name, exact=True).click()

    page.goto(story.as_uri())
    click("首页概览")
    page.locator(".fs-scene-cta").click()
    click("网页装配台")
    page.locator(".fs-play-btn").click()

    def seek(value):
        page.locator("#fs-scrub").evaluate("""(el,value)=>{
            Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(el,value);
            el.dispatchEvent(new Event('input',{bubbles:true}))}""",value)
        return page.locator("[data-object=web]").inner_html()

    mid = seek(555)
    assert '打包中' in mid
    assert '独立网页' in seek(890)
    assert seek(555) == mid
    page.goto((root / "dist/FlowStory-Studio.html").as_uri())
    click("打开")
    with page.expect_file_chooser() as fc:
        page.locator(".options button").first.click()
    fc.value.set_files(story)
    page.locator(".shot").nth(3).click()
    page.get_by_label('舞台对象').select_option('3')
    page.get_by_label('编辑时刻').select_option('2')
    expect(page.locator('[data-stage-time]')).to_have_attribute('data-stage-time','875')
    page.get_by_label('对象文字').fill('作品打包完毕')
    expect(page.locator('[data-object=web]')).to_contain_text('作品打包完毕')
    click('编辑舞台 JSON')
    field = page.locator('[data-stage-draft]')
    stage = json.loads(field.input_value())
    field.fill('{"objects":[]}')
    click('应用舞台')
    expect(page.get_by_role("alert")).to_be_visible()
    stage["links"][0]["via"] = [295, 40]
    field.fill(json.dumps(stage))
    click('应用舞台')
    click('撤销')
    click('重做')
    click("导出")
    with page.expect_download() as download:
        page.locator(".options button").first.click()
    exported = download.value.path().with_suffix('.html')
    download.value.save_as(exported)
    page.goto(exported.as_uri())
    data = json.loads(page.locator("#flowstory-data").text_content())
    assert data['spec']['acts'][0]['steps'][3]['animation']['stage'] == stage
    assert len(data['audioMap']) == 10
    assert not errors, errors
    print('Stage backward seek, editor, validation and voiced HTML roundtrip OK')


with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path='/usr/bin/google-chrome')
    try:
        check(browser)
    finally:
        browser.close()
