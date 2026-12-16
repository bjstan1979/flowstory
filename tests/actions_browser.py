"""Offline playback and seek checks for the compiled news dashboard stories."""

from pathlib import Path

from playwright.sync_api import sync_playwright


def check(browser, name):
    p = browser.new_page(
        viewport={"width": 390 if name.endswith("silent") else 1366, "height": 800},
        offline=True,
    )
    p.set_default_timeout(4500)
    errors = []
    p.on("pageerror", lambda e: errors.append(str(e)))
    p.goto((Path(__file__).resolve().parents[1] / "dist" / (name + ".html")).as_uri())
    p.locator(".fs-scene-cta").click()
    assert p.locator(".lesson-library section section button").count() == 6
    p.get_by_label("关闭选集").click()
    p.locator(".fs-primary-cta").click()
    p.locator(".fs-rate-btn").click()
    p.locator(".fs-rate-btn").click()
    for i in range(1, 7):
        p.wait_for_function(
            """i=>document.querySelector(".fs-step-counter")?.innerText.trim()===i+" / 6" && +document.querySelector("#fs-scrub").value>300""",
            arg=i,
            timeout=15000,
        )
        if i > 1:
            assert p.locator("[data-action]").count() == 3
            assert "打包厂" not in p.locator(".lesson-stage").inner_text()
    p.wait_for_function(
        'document.querySelector(".is-paused") && +document.querySelector("#fs-scrub").value===1000',
        timeout=12000,
    )
    p.get_by_label("跳到第 5 步").click()
    p.locator("#fs-scrub").evaluate(
        """el=>{Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(el,'450');el.dispatchEvent(new Event('input',{bubbles:true}))}"""
    )
    p.locator(".lesson-beat").last.click()
    assert p.locator("#fs-scrub").input_value() == "890"
    p.locator(".lesson-beat").first.click()
    assert p.locator("#fs-scrub").input_value() == "330"
    p.get_by_text("内部原理", exact=True).click()
    p.get_by_text("查看源码出处", exact=True).click()
    assert "storage.py" in p.locator(".fs-source-list").inner_text()
    assert not errors, errors
    p.close()
    print(name, "ok", flush=True)


if __name__ == "__main__":
    import sys

    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path="/usr/bin/google-chrome")
        try:
            for name in sys.argv[1:] or [
                "news-dashboard",
                "news-dashboard-silent",
                "news-auto",
            ]:
                check(browser, name)
        finally:
            browser.close()
