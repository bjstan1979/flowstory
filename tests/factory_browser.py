"""Run python tests/factory_browser.py against both compiled FlowStory demos."""

import sys
from pathlib import Path

from playwright.sync_api import sync_playwright


def check_demo(b, name):
    p = b.new_page(
        viewport={"width": 1280 if name == "voiced" else 390, "height": 800},
        offline=True,
    )
    errors = []
    p.on("pageerror", lambda e: errors.append(str(e)))
    p.add_init_script(
        """window.tracks=[]; const A=Audio;window.Audio=function(...args){const a=new A(...args);window.tracks.push(a);return a}"""
    )
    p.set_default_timeout(5000)
    p.goto(
        (
            Path(__file__).resolve().parents[1] / "dist" / ("demo-" + name + ".html")
        ).as_uri()
    )
    p.get_by_role("button", name="首页概览", exact=True).click()
    p.locator(".fs-scene-cta").click()
    p.get_by_role("button", name="打包厂动画", exact=True).click()
    p.wait_for_function('document.querySelector("input").value>40')
    slider = p.locator("#fs-scrub")

    def val():
        return int(slider.input_value())

    def drag(pc):
        box = slider.bounding_box()
        x, y = box["x"] + 8, box["y"] + box["height"] / 2
        p.mouse.move(x + (box["width"] - 16) * val() / 1000, y)
        p.mouse.down()
        p.mouse.move(x + (box["width"] - 16) * pc / 1000, y, steps=8)
        p.mouse.up()

    def btn(s):
        return p.get_by_role("button", name=s, exact=True)

    btn("暂停").click()
    drag(340)
    assert abs(val() - 340) < 5, val()
    btn("故事剧本").click()
    assert "转义" in p.locator(".factory-foot").inner_text()
    p.locator(".factory-foot button").click()
    btn("播放").click()
    p.wait_for_function('document.querySelector("input").value>357')
    if name == "voiced":
        ratio = p.evaluate("tracks.at(-1).currentTime/tracks.at(-1).duration")
        assert abs(ratio - val() / 500) < 0.04, (ratio, val())
    p.locator(".fs-rate-btn").click()
    p.wait_for_function('document.querySelector("input").value>380')
    if name == "voiced":
        assert p.evaluate("tracks.at(-1).playbackRate") == 1.25
    drag(795)
    p.wait_for_function('document.querySelector("input").value>811')
    assert val() < 910, val()
    btn("暂停").click()
    assert p.locator(".page").evaluate("el=>+getComputedStyle(el).opacity") > 0.98
    drag(285)
    assert p.locator(".page").evaluate("el=>+getComputedStyle(el).opacity") == 0
    assert p.locator(".machine").evaluate("el=>+getComputedStyle(el).opacity") == 1
    btn("内部原理").click()
    btn("查看源码出处").click()
    assert "compiler.ts" in p.locator(".fs-source-list").inner_text()
    btn("关闭站点详情").click()
    if name == "voiced":
        btn("播放").click()
        p.locator(".fs-mute-btn").click()
        p.wait_for_function('document.querySelector("input").value>305')
        p.locator(".fs-mute-btn").click()
        p.wait_for_function('document.querySelector("input").value>325')
        assert val() < 400
    btn("返回全景").click()
    assert p.locator(".factory").count() == 0
    btn("首页概览").click()
    p.locator(".fs-scene-cta").click()
    p.get_by_role("button", name="打包厂动画", exact=True).click()
    p.locator(".fs-rate-btn").click()
    print(name, "transport OK, full run", flush=True)
    p.wait_for_function('document.querySelector("input").value>550', timeout=13000)
    p.wait_for_function(
        'document.querySelector("input").value==="1000" && document.querySelector(".is-paused")',
        timeout=13000,
    )
    assert p.locator(".factory").evaluate("el=>+getComputedStyle(el).opacity") == 0
    btn("重播样片").click()
    p.wait_for_function(
        'document.querySelector("input").value>5 && document.querySelector("input").value<100'
    )
    btn("首页概览").click()
    p.locator(".fs-primary-cta").click()
    btn("跳到第 6 步").click()
    drag(960)
    p.wait_for_function('document.querySelectorAll(".fs-stop").length===4')
    assert not errors, errors
    p.close()
    print(name, "complete", flush=True)


if __name__ == "__main__":
    with sync_playwright() as pw:
        b = pw.chromium.launch(
            executable_path="/usr/bin/google-chrome", args=["--no-sandbox"]
        )
        try:
            for name in sys.argv[1:] or ["voiced", "silent"]:
                check_demo(b, name)
        finally:
            b.close()
