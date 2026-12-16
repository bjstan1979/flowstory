"""Exercise the V5 editor, exported story and local parser offline."""

import json
import os
from pathlib import Path
from tempfile import TemporaryDirectory
from playwright.sync_api import sync_playwright, expect

root = Path(__file__).resolve().parents[1]
editor = Path(os.environ.get("STUDIO", root / "dist/FlowStory-Studio.html"))


def scrub(selector, n):
    selector.evaluate(
        """(el,n)=>{Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(el,n);el.dispatchEvent(new Event('input',{bubbles:true}))}""",
        n,
    )


with sync_playwright() as pw, TemporaryDirectory() as scratch:
    browser = pw.chromium.launch(executable_path="/usr/bin/google-chrome")
    context = browser.new_context(offline=True, viewport={"width": 1366, "height": 768})
    errors = []
    context.on(
        "page", lambda page: page.on("pageerror", lambda e: errors.append(str(e)))
    )
    page = context.new_page()
    context.set_default_timeout(4500)

    def button(name):
        return page.get_by_role("button", name=name, exact=True)

    def export(path):
        button("导出").click()
        with page.expect_download() as save:
            page.locator(".options button").first.click()
        save.value.save_as(path)
        result = context.new_page()
        result.goto(path.as_uri())
        result.locator(".fs-primary-cta").wait_for()
        return result, json.loads(result.locator("#flowstory-data").text_content())

    try:
        page.goto(editor.as_uri())
        actors = page.locator(".director .actor")
        expect(actors).to_have_count(3)
        middle = actors.nth(1)
        before = middle.get_attribute("transform")
        box = middle.bounding_box()
        x = box["x"] + box["width"] / 2
        y = box["y"] + box["height"] / 2
        page.mouse.move(x, y)
        page.mouse.down()
        page.mouse.move(x + 55, y + 45, steps=10)
        page.mouse.up()
        moved = middle.get_attribute("transform")
        assert before != moved
        button("撤销").click()
        expect(middle).to_have_attribute("transform", before)
        button("重做").click()
        expect(middle).to_have_attribute("transform", moved)
        button("机器人").click()
        button("紫色").click()
        page.get_by_label("运镜方式").select_option("push")
        page.locator(".wide-toggle").click()
        cam = page.locator(".camera")
        first = cam.get_attribute("transform")
        scrub(page.locator(".transport input"), 830)
        expect(cam).not_to_have_attribute("transform", first)
        preview = cam.get_attribute("transform")
        projected = middle.get_attribute("transform")
        movie, data = export(Path(scratch) / "movie.html")
        d = data["spec"]["acts"][0]["steps"][4]["animation"]["direction"]
        assert (
            d["camera"] == "push"
            and d["actors"][1]["color"] == "purple"
            and d["actors"][1]["icon"] == "brain"
        )
        assert len(data["audioMap"]) == 6
        movie.locator(".fs-primary-cta").click()
        movie.get_by_label("暂停", exact=True).click()
        movie.get_by_label("跳到第 5 步").click()
        scrub(movie.locator("#fs-scrub"), 830)
        expect(movie.locator(".camera")).to_have_attribute("transform", preview)
        expect(movie.locator(".actor").nth(1)).to_have_attribute("transform", projected)
        movie.locator(".actor").nth(1).click()
        expect(movie.locator(".director header")).to_contain_text("02")
        movie.close()
        button("图层与关键帧").click()
        button("添加图层").click()
        scrub(page.locator(".transport input"), 200)
        button("加关键帧").click()
        scrub(page.locator(".transport input"), 800)
        scrub(page.get_by_label("图层大小"), 0.35)
        expect(page.locator(".rail button")).to_have_count(2)
        keyed, saved = export(Path(scratch) / "motion.html")
        layers = saved["spec"]["acts"][0]["steps"][4]["animation"]["direction"]["layers"]
        assert [k["at"] for k in layers[-1]["keys"]] == [200, 800]
        keyed.close()
        button("打开").click()
        with page.expect_file_chooser() as src:
            page.get_by_text("从源码生成分镜").click()
        src.value.set_files([root / "src/cli/compiler.ts", root / "src/shared/html.ts"])
        page.locator("dialog").wait_for(state="hidden")
        expect(page.locator(".shot")).to_have_count(4)
        story, code = export(Path(scratch) / "code.html")
        assert (
            code["spec"]["acts"][0]["stations"][0]["sourceRefs"][0]["symbol"]
            == "loadAndValidateSpec"
        )
        assert not code["audioMap"]
        story.screenshot(path="/tmp/v5-source.png")
        story.locator(".fs-primary-cta").click()
        story.get_by_label("暂停", exact=True).click()
        scrub(story.locator("#fs-scrub"), 510)
        expect(story.locator(".director h2")).to_contain_text("readFile")
        story.locator(".director footer button").click()
        story.locator(".fs-close-btn").click()
        story.set_viewport_size(dict(width=390, height=844))
        story.screenshot(path="/tmp/v5-phone.png")
        assert not errors, errors
        print(
            "V6 motion, drag/undo, artwork, camera timing, audio, local source import, exported playback OK"
        )
    finally:
        context.close()
        browser.close()
