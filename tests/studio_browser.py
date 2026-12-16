"""Round trip the standalone editor and V3 stories in offline Chrome."""

import base64
import json
import os
from pathlib import Path
from tempfile import TemporaryDirectory

from playwright.sync_api import sync_playwright, expect

ROOT = Path(__file__).resolve().parents[1]
DIST = ROOT / "dist"
EDITOR = Path(os.getenv("STUDIO", DIST / "FlowStory-Studio.html"))
V3 = Path(os.getenv("V3", DIST / "demo-voiced.html"))
NEWS = Path(os.getenv("NEWS", DIST / "news-dashboard-voiced.html"))

with sync_playwright() as w, TemporaryDirectory() as tmp:
    browser = w.chromium.launch(executable_path="/usr/bin/google-chrome")
    p = browser.new_page(offline=True, viewport=dict(width=1366, height=768))
    p.set_default_timeout(4000)
    errors = []
    p.on("pageerror", lambda e: errors.append(str(e)))
    p.goto(EDITOR.as_uri())

    def click(name):
        p.get_by_role("button", name=name, exact=True).click()

    def load(path):
        click("打开")
        with p.expect_file_chooser() as fc:
            p.locator(".options button").first.click()
        fc.value.set_files(path)
        p.locator("dialog").wait_for(state="hidden")

    def export(index, filename):
        click("导出")
        with p.expect_download() as e:
            p.locator(".options button").nth(index).click()
        path = Path(tmp) / filename
        e.value.save_as(path)
        return path

    def read(path):
        page = browser.new_page(offline=True)
        page.on("pageerror", lambda e: errors.append(str(e)))
        page.goto(path.as_uri())
        page.locator(".fs-overview").wait_for()
        if page.locator(".walk").count():
            page.get_by_role("button", name="首页概览", exact=True).click(timeout=4000)
        page.locator(".fs-primary-cta").wait_for(timeout=4000)
        bundle = json.loads(page.locator("#flowstory-data").text_content())
        page.close()
        return bundle

    expect(p.locator(".shot")).to_have_count(6)
    load(NEWS)
    p.locator(".shot").nth(4).click()
    p.get_by_label("动作类型").select_option("merge")
    p.get_by_label("环节标题").fill("合并报道")
    expect(p.locator(".lesson-beat").nth(1)).to_contain_text("合并报道")
    click("撤销")
    click("重做")
    expect(p.get_by_label("环节标题")).to_have_value("合并报道")
    click("从头播放")
    p.wait_for_function("Number(document.querySelector('.transport input').value)>10")
    click("暂停")
    click("镜头")
    p.get_by_label("旁白与字幕").fill("这次更新会合并同一条报道。")
    expect(p.locator(".warning")).to_be_visible()
    click("项目")
    p.get_by_label("首页标题").fill("编辑器验证")
    click("完整预览")
    expect(p.frame_locator("iframe").locator("h1")).to_have_text("编辑器验证")
    click("关闭")
    expect(p.locator(".draft")).to_have_text("已存本地")
    p.reload()
    expect(p.locator(".shot[aria-pressed=true]")).to_contain_text("去重")
    story = export(0, "roundtrip.html")
    data = read(story)
    assert len(data["audioMap"]) == 5
    assert (
        data["spec"]["acts"][0]["steps"][4]["animation"]["beats"][1]["action"]
        == "merge"
    )
    assert json.loads(export(2, "story.json").read_text()) == data["spec"]
    assert not read(export(1, "silent.html"))["audioMap"]
    load(story)
    p.locator(".shot").nth(4).click()
    click("镜头")
    audio = next(iter(data["audioMap"].values())).split(",")[1]
    p.locator('input[accept*="mp3"]').set_input_files(
        dict(name="example.mp3", mimeType="audio/mpeg", buffer=base64.b64decode(audio))
    )
    expect(p.locator(".fields p")).to_contain_text("已配音")
    assert len(read(export(0, "audio.html"))["audioMap"]) == 6
    load(V3)
    expect(p.locator(".shot")).to_have_count(10)
    p.locator(".shot").nth(5).click()
    click("上移")
    click("复制镜头")
    expect(p.locator(".shot")).to_have_count(12)
    click("删除镜头")
    assert len(read(export(0, "flow.html"))["audioMap"]) == 10
    load(ROOT / "examples/news-dashboard.json")
    click("新增镜头")
    expect(p.locator(".shot")).to_have_count(7)
    click("打开")
    p.locator(".options button").nth(1).click()
    expect(p.locator(".shot")).to_have_count(1)
    click("项目")
    click("自定义首页概览")
    p.get_by_label("首页标题").fill("新作")
    assert read(export(0, "new.html"))["spec"]["overview"]["headline"] == "新作"
    p.set_viewport_size(dict(width=390, height=844))
    load(NEWS)
    p.locator(".shot").nth(4).click()
    expect(p.locator(".shot[aria-pressed=true]")).to_be_in_viewport()
    assert p.locator(".studio").evaluate("el=>el.scrollWidth<=el.clientWidth")
    assert not errors, errors
    browser.close()
    print("Studio offline editor round trip passed")
