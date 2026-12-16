"""Run python tests/lessons_browser.py against the offline demo builds."""

from pathlib import Path

from playwright.sync_api import sync_playwright


def verify(page, name):
    errors = []
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.set_default_timeout(4000)
    page.goto(
        (Path(__file__).resolve().parents[1] / "dist" / f"demo-{name}.html").as_uri()
    )

    def click(label):
        page.get_by_role("button", name=label, exact=True).click()

    def seek(v):
        page.locator("#fs-scrub").evaluate(
            """(el,v)=>{
          Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(el,v);
          el.dispatchEvent(new Event('input',{bubbles:true}))
        }""",
            v,
        )

    page.get_by_role("button", name="首页概览", exact=True).click()
    page.locator(".ov-journey button").first.click()
    click("观看相关动画")
    page.locator("[data-lesson=translate]").wait_for()
    click("首页概览")
    for title in [
        "源码翻译",
        "剧本安检",
        "配音缓存",
        "声画同步",
        "字幕计时",
        "源码透视",
    ]:
        page.locator(".fs-scene-cta").click()
        assert page.locator(".lesson-library section section button").count() == 9
        click(title)
        page.wait_for_function('document.querySelector("#fs-scrub").value>12')
        click("暂停")
        seek(420)
        beats = page.locator(".lesson-beat")
        beats.nth(2).click()
        assert page.locator("#fs-scrub").input_value() == "860"
        beats.first.click()
        assert page.locator("#fs-scrub").input_value() == "290"
        if title == "源码透视":
            click("打开技术透视")
            assert "ActTabs.tsx" in page.locator(".lesson-stage").inner_text()
            click("关闭技术透视")
        if title == "声画同步" and name == "voiced":
            page.get_by_text("旁白波形", exact=True).wait_for()
        click("内部原理")
        click("查看源码出处")
        assert page.locator(".fs-source-list").is_visible()
        click("关闭站点详情")
        seek(980)
        click("播放")
        page.wait_for_function(
            'document.querySelector(".is-paused") && +document.querySelector("#fs-scrub").value===1000'
        )
        click("重播样片")
        page.wait_for_function('document.querySelector("#fs-scrub").value<150')
        click("首页概览")
    page.locator(".fs-scene-cta").click()
    click("通道切换")
    click("暂停")
    seek(520)
    assert "静音" in page.locator(".route-hint").inner_text()
    assert not errors, errors
    print(name, "lesson checks passed")


if __name__ == "__main__":
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path="/usr/bin/google-chrome")
        try:
            for name, w in [("voiced", 1366), ("silent", 390)]:
                page = browser.new_page(
                    viewport={"width": w, "height": 800}, offline=True
                )
                verify(page, name)
                page.close()
        finally:
            browser.close()
