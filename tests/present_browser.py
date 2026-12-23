"""Breakdown, outline, presentation, speaker window, handout and Studio folder import, offline."""
import os
import re
import subprocess
from pathlib import Path
from tempfile import TemporaryDirectory

from playwright.sync_api import expect, sync_playwright

ROOT = Path(__file__).resolve().parents[1]
CJK = re.compile(r"[\u4e00-\u9fff]")


def current(page):
    return page.evaluate(
        "[...document.querySelectorAll('.fs-progress-segment')].findIndex(x=>x.classList.contains('is-current'))"
    )


def open_page(page, url):
    page.goto("about:blank")
    page.goto(url)
    page.wait_for_timeout(250)  # Shortcuts attach just after the first paint.


def check_player(context, story):
    page = context.new_page()
    errors = []
    page.on("pageerror", lambda e: errors.append(e.message))
    url = story.as_uri()

    # A shot link opens paused on that shot. An unknown one falls back to the start page.
    open_page(page, url + "#modules/see-m-src-schema")
    expect(page.locator(".fs-app.is-paused")).to_be_visible()
    assert current(page) == 1
    open_page(page, url + "#modules/missing")
    expect(page.locator(".fs-overview")).to_be_visible()

    # Structure: choosing a station names its users and dims the rest.
    page.locator(".walk-tabs button").nth(2).click()
    page.locator(".relation-node", has_text="schema").click()
    expect(page.locator(".atlas-detail .trail[data-kind=up] li").first).to_be_visible()
    assert page.locator(".relation-node[data-tone=up]").count() >= 3
    assert page.locator(".relation-node[data-tone=rest]").count() >= 1
    page.locator(".atlas-view button").nth(1).click()
    expect(page.locator(".atlas-grid article").first).to_be_visible()

    # Search by source file, then open the first result with the keyboard.
    page.keyboard.press("/")
    page.keyboard.type("explainer.ts")
    expect(page.locator(".fs-outline-list button").first).to_be_visible()
    page.keyboard.press("Escape")
    page.keyboard.press("Escape")
    expect(page.locator(".fs-outline")).to_have_count(0)
    page.keyboard.press("/")
    page.keyboard.type("explainer.ts")
    page.keyboard.press("Enter")
    expect(page.locator(".fs-app")).to_be_visible()
    open_page(page, url + "#modules/missing")

    # Presenting waits after each shot, and a clicker plays the next one.
    page.keyboard.press("f")
    expect(page.locator(".is-presenting")).to_be_visible()
    page.locator(".fs-app.is-paused").wait_for(timeout=25000)
    assert current(page) == 0
    page.keyboard.press("PageDown")
    expect(page.locator(".fs-app:not(.is-paused)")).to_be_visible()
    assert current(page) == 1
    page.keyboard.press("b")
    expect(page.locator(".fs-blackout")).to_be_visible()
    page.keyboard.press("b")

    # The speaker window drives the audience window, and closes cleanly.
    with context.expect_page() as popup:
        page.keyboard.press("s")
    speaker = popup.value
    # The browser drops full screen for a new window, but the presentation carries on.
    page.wait_for_timeout(500)
    expect(page.locator(".is-presenting")).to_be_visible()
    expect(speaker.locator(".speaker-script")).to_have_text(page.locator(".fs-subtitle-text").inner_text())
    expect(speaker.locator(".speaker-notes")).not_to_be_empty()
    speaker.locator(".speaker-advance").click()
    page.wait_for_function(
        "document.querySelectorAll('.fs-progress-segment')[2].classList.contains('is-current')"
    )
    speaker.keyboard.press("ArrowLeft")
    page.wait_for_function(
        "document.querySelectorAll('.fs-progress-segment')[1].classList.contains('is-current')"
    )
    speaker.close()
    # Only "wait for me" stays pressed.
    expect(page.locator(".fs-present-bar button[aria-pressed=true]")).to_have_count(1, timeout=4000)
    page.keyboard.press("Escape")
    expect(page.locator(".is-presenting")).to_have_count(0)

    # The handout exists only while printing and leaves the player as it was.
    page.evaluate("window.print = () => { window.printed = true }")
    page.locator(".fs-more button").first.click()
    page.locator(".fs-more-list button").nth(1).click()
    page.wait_for_function("window.printed")
    assert page.locator(".fs-handout .handout-part").count() > 10
    page.emulate_media(media="print")
    expect(page.locator(".fs-topbar")).to_be_hidden()
    page.emulate_media(media="screen")
    page.evaluate("window.dispatchEvent(new Event('afterprint'))")
    expect(page.locator(".fs-handout")).to_have_count(0)

    # Copying a link reports success only when the clipboard accepts it.
    page.evaluate("navigator.clipboard.writeText = async (v) => { window.copied = v }")
    page.locator(".fs-more button").first.click()
    page.locator(".fs-more-list button").nth(2).click()
    expect(page.locator(".fs-toast")).to_be_visible()
    assert page.evaluate("window.copied").endswith("#modules/see-m-src-schema")

    # A blocked pop-up is explained instead of failing silently.
    page.evaluate("window.open = () => null")
    page.keyboard.press("s")
    expect(page.locator(".fs-toast")).to_contain_text("弹出窗口")

    # Phone: nothing may push the page sideways.
    page.set_viewport_size({"width": 390, "height": 844})
    for target in ["", "#modules/map"]:
        open_page(page, url + target)
        assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")
    assert not errors, errors
    page.close()


def check_english(context, story):
    page = context.new_page()
    open_page(page, story.as_uri())
    for i in range(3):
        page.locator(".walk-tabs button").nth(i).click()
        assert not CJK.search(page.locator("#root").inner_text())
    page.keyboard.press("f")
    page.keyboard.press("o")
    expect(page.locator(".fs-outline")).to_be_visible()
    assert not CJK.search(page.locator("#root").inner_text())
    with context.expect_page() as popup:
        page.locator(".fs-present-bar button").nth(1).click()
    expect(popup.value.locator(".speaker")).to_be_visible()
    assert not CJK.search(popup.value.locator("body").inner_text())
    page.close()


def check_studio(context, tmp):
    page = context.new_page()
    errors = []
    page.on("pageerror", lambda e: errors.append(e.message))
    page.goto((ROOT / "dist/FlowStory-Studio.html").as_uri() + "?lang=zh")
    page.get_by_role("button", name="打开", exact=True).click()
    with page.expect_file_chooser() as choice:
        page.get_by_role("button", name="拆解整个项目").click()
    choice.value.set_files(str(ROOT / "src"))
    expect(page.locator(".toast")).to_contain_text("已拆解为", timeout=20000)
    expect(page.locator(".shot-list section")).to_have_count(5)

    page.get_by_role("button", name="镜头", exact=True).click()
    page.get_by_label("讲者备注").fill("先停两秒再讲")
    page.get_by_role("button", name="导出", exact=True).click()
    with page.expect_download() as report:
        page.get_by_role("button", name="拆解报告 Markdown").click()
    text = Path(report.value.path()).read_text()
    assert "模块关系" in text and "explainer.ts" in text
    page.get_by_role("button", name="导出", exact=True).click()
    with page.expect_download() as download:
        page.locator(".options button").first.click()
    html = tmp / "studio.html"
    download.value.save_as(html)
    assert "先停两秒再讲" in html.read_text()
    assert not errors, errors
    page.close()


with sync_playwright() as w, TemporaryDirectory() as folder:
    tmp = Path(folder)
    for lang in ["zh", "en"]:
        subprocess.run(
            ["node", "dist/cli.js", "analyze", ".", "-o", str(tmp / f"{lang}.html"), "--lang", lang],
            cwd=ROOT, check=True, stdout=subprocess.DEVNULL,
        )
    browser = w.chromium.launch(executable_path=os.getenv("CHROME_BIN", "/usr/bin/google-chrome"))
    try:
        context = browser.new_context(viewport={"width": 1440, "height": 900}, offline=True)
        check_player(context, tmp / "zh.html")
        check_english(context, tmp / "en.html")
        check_studio(context, tmp)
        print("Breakdown, presentation, speaker, handout and Studio folder checks passed")
    finally:
        browser.close()
