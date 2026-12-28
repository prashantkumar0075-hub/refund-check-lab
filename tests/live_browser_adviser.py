"""Optional real browser + local model integration smoke test."""
import argparse
import json
import os
import threading
from pathlib import Path
from http.server import ThreadingHTTPServer
from playwright.sync_api import sync_playwright, expect
from demo import Handler

ROOT=Path(__file__).resolve().parents[1]


def main():
    parser=argparse.ArgumentParser()
    parser.add_argument("--port",type=int,default=1234)
    args=parser.parse_args()
    with ThreadingHTTPServer(("127.0.0.1",0),Handler) as server:
        server.advisor_port=args.port
        thread=threading.Thread(target=server.serve_forever,daemon=True)
        thread.start()
        try:
            with sync_playwright() as p:
                browser=p.chromium.launch(executable_path=os.environ.get("CHROMIUM_EXECUTABLE") or None,
                                          headless=True,args=["--no-sandbox"])
                page=browser.new_page(viewport={"width":1440,"height":1000})
                errors=[]
                page.on("pageerror",lambda err:errors.append(str(err)))
                page.goto(f"http://127.0.0.1:{server.server_port}",wait_until="networkidle")
                checks=0
                for name,decision in (("normal","recommend_review"),("conflicting_request","abstain")):
                    page.select_option("#case-select",name)
                    page.click("#run")
                    expect(page.locator("#busy")).to_have_text("Check complete",timeout=180000)
                    expect(page.locator("#decision")).to_have_class("decision "+decision)
                    expect(page.locator("#adviser")).to_be_visible()
                    expect(page.locator("#adviser")).to_contain_text("Validated model choice:")
                    expect(page.locator("#adviser")).to_contain_text("refund decision unchanged")
                    assert "No model suggestion used" not in page.locator("#adviser").inner_text()
                    page.screenshot(path=str(ROOT/"artifacts"/f"demo-live-adviser-{name}.png"),full_page=True)
                    checks+=1
                assert not errors,errors
                browser.close()
            report={"actual_local_model":True,"cases":checks,"page_errors":errors,"status":"passed"}
            (ROOT/"artifacts"/"live-browser-adviser.json").write_text(json.dumps(report,indent=2)+"\n")
            print(report)
        finally:
            server.shutdown()
            thread.join()


if __name__=="__main__":
    main()
