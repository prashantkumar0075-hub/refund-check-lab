"""Optional browser QA; needs Playwright and local Chromium, no external network."""
import json
import os
import threading
from pathlib import Path
from http.server import ThreadingHTTPServer
from playwright.sync_api import sync_playwright, expect

from demo import Handler
from fixtures import cases

ROOT = Path(__file__).resolve().parents[1]


def main():
    errors = []
    checks = 0
    with ThreadingHTTPServer(("127.0.0.1", 0), Handler) as server:
        thread = threading.Thread(target=server.serve_forever, daemon=True)
        thread.start()
        try:
            with sync_playwright() as p:
                browser = p.chromium.launch(executable_path=os.environ.get("CHROMIUM_EXECUTABLE") or None, headless=True, args=["--no-sandbox"])
                for viewport in [{"width":1440,"height":1000},{"width":390,"height":844}]:
                    page = browser.new_page(viewport=viewport, device_scale_factor=1)
                    page.on("pageerror", lambda exc: errors.append(str(exc)))
                    page.goto(f"http://127.0.0.1:{server.server_port}", wait_until="networkidle")
                    expect(page.locator("#case-select option")).to_have_count(29)
                    checks += 1
                    for name in ("normal","duplicate","conflicting_request","injection","pending_refund"):
                        page.select_option("#case-select",name)
                        page.click("#run")
                        expect(page.locator("#busy")).to_have_text("Check complete")
                        expect(page.locator("#decision")).to_have_class("decision "+cases()[name]["expect"])
                        if name=="normal":
                            expect(page.locator("#remaining")).to_contain_text("6,499")
                            page.screenshot(path=str(ROOT/"artifacts"/f"demo-{viewport['width']}-normal.png"),full_page=True)
                        if name=="conflicting_request":
                            page.screenshot(path=str(ROOT/"artifacts"/f"demo-{viewport['width']}-hold.png"),full_page=True)
                        checks += 1
                    page.fill("#case-json","{bad")
                    page.click("#run")
                    expect(page.locator("#decision")).to_have_class("decision abstain")
                    expect(page.locator("#decision")).to_contain_text("Could not safely parse")
                    checks += 1
                    page.click("#reset")
                    page.click("#run")
                    expect(page.locator("#busy")).to_have_text("Check complete")
                    expect(page.locator("#decision")).to_have_class("decision abstain")
                    checks += 1
                    assert page.evaluate("document.documentElement.scrollWidth <= innerWidth"), "Horizontal overflow"
                    checks += 1
                    page.close()
                browser.close()
        finally:
            server.shutdown()
            thread.join()
    assert not errors, errors
    report={"viewport_checks":[1440,390],"case_flow_checks":checks,"page_errors":errors,
            "status":"passed"}
    (ROOT/"artifacts"/"browser-qa.json").write_text(json.dumps(report,indent=2)+"\n")
    print(report)


if __name__ == "__main__":
    main()
