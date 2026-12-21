"""Run after npm run build. Keep all requests offline."""

import json
import os
from pathlib import Path

import pytest
from playwright.sync_api import expect, sync_playwright

pytestmark = pytest.mark.browser


@pytest.fixture(scope="module")
def browser():
    with sync_playwright() as pw:
        b = pw.chromium.launch(
            executable_path=os.getenv("CHROMIUM_PATH"), args=["--disable-gpu"]
        )
        yield b
        b.close()


@pytest.fixture()
def page(browser):
    p = browser.new_page(
        viewport={"width": 1440, "height": 1000}, offline=True, accept_downloads=True
    )
    errors = []
    p.on("pageerror", lambda e: errors.append(str(e)))
    p.set_default_timeout(6000)
    p.goto(Path("web/dist/index.html").resolve().as_uri())
    expect(p.locator("h1")).to_have_text("Fleet overview")
    yield p
    p.close()
    assert not errors


def btn(p, name):
    return p.get_by_role("button", name=name, exact=True)


def nav(p, name):
    p.locator("nav").get_by_role("button", name=name, exact=True).click()


def test_replay(page):
    p = page
    p.get_by_label("Model", exact=True).select_option("GRU")
    p.get_by_label("Engine", exact=True).select_option("42")
    btn(p, "Reset to first cycle").click()
    expect(p.get_by_label("Replay cycle")).to_have_value("1")
    expect(p.locator(".replayfoot")).to_contain_text("Warm-up")
    btn(p, "Play").click()
    p.wait_for_function('document.querySelector("input[type=range]").value>2')
    btn(p, "Pause").click()
    val = p.get_by_label("Replay cycle").input_value()
    p.wait_for_timeout(200)
    assert val == p.get_by_label("Replay cycle").input_value()
    assert "Benchmark RUL" not in p.locator(".replay").inner_text()
    p.get_by_label("Search engines").fill("034")
    btn(p, "ENG-034").click()
    expect(p.get_by_label("Engine", exact=True)).to_have_value("34")
    with p.expect_download() as d:
        btn(p, "Export CSV").click()
    assert len(d.value.path().read_text().splitlines()) == 101


def test_analysis(page):
    p = page
    nav(p, "Sensor analytics")
    p.locator('select[aria-label="Sensor"]').select_option("2")
    p.locator('select[aria-label="Compare engine"]').select_option("15")
    expect(p.locator(".legend").first).to_contain_text("ENG-015")
    nav(p, "RUL prediction")
    expect(p.locator(".legend").first).to_contain_text("Benchmark RUL")
    nav(p, "Anomaly detection")
    p.get_by_label("Detection method").select_option("2")
    expect(p.locator(".legend").first).to_contain_text("PCA residual")
    nav(p, "Explainable AI")
    assert p.locator(".heat tbody tr").count() == 30
    nav(p, "Research center")
    assert p.locator("table").first.locator("tbody tr").count() == 8


def test_lab(page):
    p = page
    nav(p, "Synapse Lab")
    btn(p, "Train").click()
    p.wait_for_function('document.querySelector(".logstats b") !== null')
    btn(p, "Pause").click()
    btn(p, "Save").click()
    expect(btn(p, "Load")).to_be_visible()
    btn(p, "Resume").click()
    expect(p.get_by_text("Epoch 100 / 100", exact=True)).to_be_visible(timeout=30000)
    with p.expect_download() as d:
        btn(p, "History").click()
    assert len(d.value.path().read_text().splitlines()) == 101
    btn(p, "Reset").click()
    expect(btn(p, "Train")).to_be_enabled()
    p.reload()
    nav(p, "Synapse Lab")
    btn(p, "Load").click()
    btn(p, "Remove").click()
    expect(btn(p, "Load")).to_have_count(0)


def test_planner_reports_settings(page):
    p = page
    nav(p, "Maintenance planner")
    p.get_by_label("Available slots").fill("0")
    with p.expect_download() as d:
        btn(p, "Scenario").click()
    assert all(
        r["jobs"] == 0 for r in json.loads(d.value.path().read_text())["results"]
    )
    nav(p, "Reports")
    with p.expect_download() as d:
        btn(p, "Research report · HTML").click()
    assert "16.557" in d.value.path().read_text()
    nav(p, "Settings")
    p.get_by_label("Model", exact=True).select_option("GRU")
    btn(p, "Save default").click()
    p.reload()
    expect(p.get_by_label("Model", exact=True)).to_have_value("GRU")
    btn(p, "Guide").click()
    btn(p, "Open Synapse Lab").click()
    expect(p.locator("h1")).to_have_text("Synapse Lab")


def test_mobile(page):
    p = page
    p.set_viewport_size({"width": 390, "height": 844})
    for link in p.locator("nav button").all():
        btn(p, "Menu").click()
        link.click()
        p.wait_for_timeout(125)
        assert p.evaluate("document.documentElement.scrollWidth<=innerWidth"), (
            p.locator("h1").inner_text()
        )
