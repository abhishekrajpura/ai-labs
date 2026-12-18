"""Real Chrome check of people's own files. Needs: pip install playwright, Google Chrome, and a connection for the PDF reader.
Run: python3 tests/uploads.py"""
import pathlib
import tempfile

from playwright.sync_api import sync_playwright

ROOT = pathlib.Path(__file__).resolve().parent.parent
PAGE = (ROOT / "agents" / "document-agent" / "index.html").as_uri()
# A stand-in for Claude that records every prompt it is sent
CLAUDE = """window.__sent=[];const s=async p=>{window.__sent.push(JSON.stringify(p));
return{text:'{"say":"x","calls":[{"tool":"search_documents","input":{"query":"chickens"}}]}'}};
s.limits=async()=>({});window.claude={use:async n=>n==='sample'?s:null};"""
SECRET = "Jane Doe may keep two chickens on the balcony at any time."


def check(name, ok, detail=""):
    print(("ok   " if ok else "FAIL ") + name + ("" if ok else f": {detail}"))
    return ok


def main():
    results = []
    with sync_playwright() as p, tempfile.TemporaryDirectory() as tmp:
        browser = p.chromium.launch(channel="chrome", headless=True)
        maker = browser.new_page()
        maker.set_content(f"<h1>Rules</h1><p>{SECRET}</p>")
        pdf = str(pathlib.Path(tmp) / "rules.pdf")
        maker.pdf(path=pdf)

        page = browser.new_page()
        page.add_init_script(CLAUDE)
        page.goto(PAGE)
        page.wait_for_function("window.__qa.S.mode === 'live'")
        page.set_input_files("#file", pdf)
        page.wait_for_function("!document.getElementById('upNote').textContent.startsWith('Reading')", timeout=30000)
        note = page.inner_text("#upNote")
        results.append(check("a PDF loads", note.startswith("Loaded 1 file"), note))
        results.append(check("the PDF text is readable", "two chickens" in page.inner_text("#page"), page.inner_text("#page")[:200]))
        results.append(check("adding a file switches to the local search engine", page.evaluate("__qa.S.mode") == "off"))

        page.fill("#q", "Can I keep chickens?")
        page.keyboard.press("Enter")
        page.wait_for_timeout(4000)
        results.append(check("the local search answers from the PDF", "two chickens" in page.inner_text("#answer"), page.inner_text("#answer")[:200]))
        results.append(check("nothing was sent to Claude", page.evaluate("__sent.length") == 0))

        page.click("#mLive")
        mode = page.inner_text("#modeNote")
        results.append(check("choosing Claude says the file text is sent", "sent to Claude" in mode, mode))
        page.click("#backBtn")
        results.append(check("going back to the samples turns Claude back on", page.evaluate("__qa.S.mode") == "live"))
        browser.close()
    raise SystemExit(0 if all(results) else 1)


def own_file_replaces_the_opening_demo():
    """A visitor's rent roll has to win over the demo that starts by itself."""
    csv = "Unit,Tenant,Rent,Lease Start,Lease End\n101,Zed Quill,1800,2026-01-01,2026-12-31\n102,Ada Plum,1950,2026-03-01,2027-02-28\n"
    with sync_playwright() as p:
        browser = p.chromium.launch(channel="chrome")
        for wait in (300, 1500, 3500):
            page = browser.new_page()
            page.goto((ROOT / "agents" / "rent-agent" / "index.html").as_uri())
            page.wait_for_timeout(wait)
            assert page.evaluate("__agent.T.running"), "the demo should still be playing"
            assert page.locator("#file").is_enabled()
            page.set_input_files("#file", {"name": "mine.csv", "mimeType": "text/csv", "buffer": csv.encode()})
            page.wait_for_function("!__agent.T.running && __agent.S.handover", timeout=30000)
            assert page.evaluate("__agent.S.name") == "mine.csv"
            steps = page.evaluate("__agent.T.steps.map(s => s.type + ':' + (s.name || ''))")
            assert steps.count("goal:") == 1 and steps.count("tool:inspect_file") == 1 and steps.count("done:") == 1 and "err:" not in steps, steps
        browser.close()
    print("own file replaces the opening demo: ok")


if __name__ == "__main__":
    own_file_replaces_the_opening_demo()
    main()
