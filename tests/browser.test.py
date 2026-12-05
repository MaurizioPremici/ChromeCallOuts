"""Exercise the unpacked extension in an isolated CI Chromium profile.

Run with: xvfb-run -a python tests/browser.test.py
This verifies the extension page, not Chrome's native side panel on macOS.
"""

import json
from pathlib import Path
import sys
import tempfile
import traceback

from playwright.sync_api import expect, sync_playwright


ROOT = Path(__file__).resolve().parents[1]
RESULTS = ROOT / "test-results"
KEY = "obsidianStyleNotes.v1"


def main():
    RESULTS.mkdir(exist_ok=True)
    passed, errors = [], []
    page = context = None
    with tempfile.TemporaryDirectory(prefix="callouts-ci-") as profile, sync_playwright() as pw:
        try:
            context = pw.chromium.launch_persistent_context(
                profile, channel="chromium", headless=False,
                args=[f"--disable-extensions-except={ROOT}", f"--load-extension={ROOT}"],
                viewport={"width": 360, "height": 760},
            )
            worker = (context.service_workers or [None])[0]
            if worker is None:
                worker = context.wait_for_event("serviceworker", timeout=15000)
            extension_id = worker.url.split("/")[2]
            page = context.new_page()
            page.set_default_timeout(8000)
            page.on("pageerror", lambda error: errors.append(str(error)))
            page.on("dialog", lambda dialog: dialog.accept())
            page.goto(f"chrome-extension://{extension_id}/panel.html")

            def saved():
                expect(page.locator("#add")).to_be_enabled()
                expect(page.locator("#status")).to_have_text("Salvato automaticamente")

            def mark(name):
                passed.append(name)
                print(f"PASS: {name}", flush=True)

            def card(identifier):
                return page.locator(f'.callout[data-id="{identifier}"]')

            def storage():
                return page.evaluate("async key => (await chrome.storage.local.get(key))[key]", KEY)

            def order(expected):
                page.wait_for_function(
                    "expected => JSON.stringify([...document.querySelectorAll('.callout')].map(e => e.dataset.id)) === JSON.stringify(expected)",
                    arg=list(expected),
                )

            def reload():
                saved()
                page.reload()
                saved()

            def seed(legacy=False):
                saved()
                colors = ["#ffffff", "#ff00ff", "#00ffff", "#000000", "#ffff00"]
                prefs = {"accent": "#36cbd0", "ink": "#f3f4f6", "font": "System", "bold": False}
                cards = [{**prefs, "id": key, "title": f"Callout {key.upper()}", "text": f"Nota {key}",
                          "accent": colors[i], "collapsed": True} for i, key in enumerate("abcde")]
                if legacy:
                    cards[0]["blocks"] = [{"id": "code", "type": "code", "language": "python", "text": "print('legacy')"},
                                          {"id": "tasks", "type": "checklist", "items": [{"id": "task", "text": "Da conservare", "done": True}]}]
                fixture = {"version": 1 if legacy else 2, "rev": 1, "defaults": prefs, "cards": cards}
                page.evaluate("""async ({key, value}) => {
                    await chrome.storage.local.clear(); localStorage.clear();
                    localStorage.setItem(key, JSON.stringify(value));
                    await chrome.storage.local.set({[key]: value});
                }""", {"key": KEY, "value": fixture})
                page.reload()
                saved()
                order("abcde")

            def set_color(locator, value):
                # Exercise the actual color input event; the OS color chooser is outside this test.
                locator.evaluate("(el, value) => { el.value = value; el.dispatchEvent(new Event('input', {bubbles: true})); }", value)
                saved()

            def drag(source, target, bottom=False):
                target_box = card(target).bounding_box()
                assert target_box is not None
                card(source).locator(".drag-handle").drag_to(
                    card(target), target_position={"x": 100, "y": target_box["height"] - 3 if bottom else 3},
                )
                saved()

            seed(legacy=True)
            migrated = card("a").locator(".text").input_value()
            assert "```python\nprint('legacy')\n```" in migrated and "- [x] Da conservare" in migrated
            data = storage()
            assert data["version"] == 2 and all("blocks" not in item for item in data["cards"])
            reload()
            assert card("a").locator(".text").input_value() == migrated
            assert storage()["cards"][0]["text"] == migrated
            mark("Legacy content migrates once and persists in version 2 storage")

            for identifier, rgb, interior in [("a", "rgb(255, 255, 255)", [54, 54, 60]),
                                               ("b", "rgb(255, 0, 255)", [54, 16, 60]),
                                               ("c", "rgb(0, 255, 255)", [16, 54, 60])]:
                expect(card(identifier).locator(".callout-head")).to_have_css("background-color", rgb)
                expect(card(identifier)).to_have_css("border-top-color", rgb)
                actual = card(identifier).evaluate("""el => {
                    const canvas = document.createElement('canvas'); canvas.width = canvas.height = 1;
                    const ctx = canvas.getContext('2d'); ctx.fillStyle = getComputedStyle(el).backgroundColor;
                    ctx.fillRect(0, 0, 1, 1); return [...ctx.getImageData(0, 0, 1, 1).data].slice(0, 3);
                }""")
                assert all(abs(a - b) <= 1 for a, b in zip(actual, interior)), (actual, interior)
            expect(page.locator(".add-code,.add-checklist,.blocks,#code-languages")).to_have_count(0)
            expect(page.locator(".more svg")).to_have_count(5)
            mark("Exact white, magenta and cyan headers; original interior tint; simplified controls")

            seed()
            card("a").locator(".more").click()
            set_color(card("a").locator(".title-ink"), "#123456")
            reload()
            expect(card("a").locator(".title")).to_have_css("color", "rgb(18, 52, 86)")
            card("a").locator(".more").click()
            set_color(card("a").locator(".accent"), "#000000")
            expect(card("a").locator(".title")).to_have_css("color", "rgb(18, 52, 86)")
            expect(card("a").locator(".more")).to_have_css("color", "rgb(255, 255, 255)")
            card("a").locator(".title-auto").click()
            saved()
            assert storage()["cards"][0]["titleInk"] is None
            expect(card("a").locator(".title-auto")).to_be_disabled()
            reload()
            expect(card("a").locator(".title")).to_have_css("color", "rgb(255, 255, 255)")
            mark("Custom title color survives reload and bar changes; Auto restores contrast")

            seed()
            drag("e", "c")
            order("abecd")
            reload()
            order("abecd")
            mark("Native drag moves fifth callout to third and persists its order")
            seed()
            drag("a", "e", bottom=True)
            order("bcdea")
            mark("Native drag moves first callout to last")

            seed()
            for key, expected in [("Home", "cabde"), ("End", "abdec"), ("ArrowUp", "abdce"), ("ArrowDown", "abdec")]:
                card("c").locator(".drag-handle").press(key)
                order(expected)
            expect(page.locator("#reorder-status")).to_contain_text("posizione 5 di 5")
            mark("Keyboard Home, End and arrows reorder callouts with an announcement")

            seed()
            source = card("a").locator(".drag-handle").bounding_box()
            target = card("c").bounding_box()
            page.mouse.move(source["x"] + source["width"] / 2, source["y"] + source["height"] / 2)
            page.mouse.down()
            page.mouse.move(target["x"] + 100, target["y"] + 3, steps=12)
            page.mouse.move(target["x"] + 101, target["y"] + 4)
            page.wait_for_function("document.body.classList.contains('reordering')")
            page.keyboard.press("Escape")
            page.mouse.up()
            order("abcde")
            page.wait_for_function("!document.body.classList.contains('reordering')")
            expect(page.locator(".dragging,.drop-before,.drop-after")).to_have_count(0)
            mark("Cancelling a native drag leaves order intact and removes drag markers")

            seed()
            card("a").locator(".toggle").click()
            card("a").locator(".text").fill("Testo modificato\nSeconda riga")
            card("a").locator(".title").fill("Titolo modificato")
            card("a").locator(".toggle").click()
            drag("e", "c")
            reload()
            order("abecd")
            expect(card("a").locator(".text")).to_have_value("Testo modificato\nSeconda riga")
            expect(card("a").locator(".title")).to_have_value("Titolo modificato")
            expect(card("a").locator(".toggle")).to_have_attribute("aria-expanded", "false")
            mark("Text, title, collapsed state and order survive reload together")

            seed()
            card("c").locator(".more").click()
            for button, expected in [(".up", "acbde"), (".down", "abcde")]:
                card("c").locator(button).click()
                order(expected)
                expect(card("c").locator(".options")).to_be_visible()
                expect(card("c").locator(".more")).to_have_attribute("aria-expanded", "true")
            mark("Option arrows reorder correctly and keep the settings open")

            page.locator("#settings").click()
            page.set_viewport_size({"width": 220, "height": 760})
            page.wait_for_function("document.documentElement.scrollWidth <= document.documentElement.clientWidth")
            mark("220px panel has no horizontal overflow with settings open")
            assert not errors, errors
            page.set_viewport_size({"width": 360, "height": 760})
            seed()
            card("a").locator(".toggle").click()
            saved()
            page.screenshot(path=str(RESULTS / "panel-360.png"), full_page=True)
            (RESULTS / "browser-results.json").write_text(json.dumps({
                "passed": passed, "page_errors": errors,
                "limitations": ["Native macOS Chrome side panel and OS color chooser are not exercised."],
            }, indent=2) + "\n")
        except Exception:
            (RESULTS / "failure.txt").write_text(traceback.format_exc())
            if page is not None:
                try:
                    page.screenshot(path=str(RESULTS / "failure.png"), full_page=True, timeout=5000)
                except Exception:
                    pass
            raise
        finally:
            if context is not None:
                context.close()


if __name__ == "__main__":
    try:
        main()
    except Exception:
        traceback.print_exc()
        sys.exit(1)
