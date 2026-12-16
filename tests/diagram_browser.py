"""Browser verification and screenshots for the semantic diagram view."""

from pathlib import Path
from tempfile import gettempdir

from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[1]
SCRATCH = Path(gettempdir()) / "flowstory-diagrams"


def verify_diagram(browser, html_name: str, expected_kinds: set[str], shot_name: str):
    page = browser.new_page(viewport={"width": 1366, "height": 800}, offline=True)
    page.set_default_timeout(5000)
    errors: list[str] = []
    page.on("pageerror", lambda err: errors.append(str(err)))

    page.goto((ROOT / "dist" / html_name).as_uri())
    page.get_by_role("button", name="首页概览", exact=True).click()
    page.locator(".fs-primary-cta").click()
    page.locator(".fs-play-btn").click()

    diagram_btn = page.get_by_role("button", name="流程图")
    diagram_btn.click()
    page.wait_for_selector(".fs-stage.fs-diagram")
    page.wait_for_timeout(750)

    kinds = set(
        page.locator(".fs-diag-node").evaluate_all(
            "els => els.map(el => el.getAttribute('data-node-kind'))"
        )
    )
    assert expected_kinds.issubset(kinds), f"{html_name}: got {kinds}, expected {expected_kinds}"
    assert page.locator(".fs-diag-legend").is_visible()

    SCRATCH.mkdir(parents=True, exist_ok=True)
    page.screenshot(path=str(SCRATCH / shot_name))

    if html_name == "news-dashboard.html":
        page.set_viewport_size({"width": 390, "height": 844})
        page.wait_for_function("""() => {
            const nodes = [...document.querySelectorAll('.fs-diag-node')];
            return nodes.at(-1).offsetTop > nodes[0].offsetTop + 400;
        }""")
        page.get_by_label("跳到第 2 步").click()
        page.locator(".fs-diag-node.is-active").wait_for()
        assert page.locator(".lesson, .director").count() == 0
        page.get_by_label("跳到第 1 步").click()

    scene_btn = page.get_by_role("button", name="场景")
    scene_btn.click()
    page.wait_for_selector(".fs-stage:is(.fs-scene,.fs-portrait) .fs-stop")
    assert page.locator(".fs-stop").count() >= 5

    assert not errors, errors
    page.close()
    print(f"{html_name} diagram ok: kinds={sorted(kinds)}", flush=True)


if __name__ == "__main__":
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path="/usr/bin/google-chrome")
        try:
            verify_diagram(
                browser,
                "flowstory-self-diagram.html",
                {"start", "process", "decision", "end"},
                "diagram-flowstory-self.png",
            )
            verify_diagram(
                browser,
                "news-dashboard.html",
                {"start", "decision", "process", "storage", "end"},
                "diagram-news-dashboard.png",
            )
        finally:
            browser.close()
