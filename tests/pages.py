"""Real Chrome run of the three pages: script errors, sideways scroll, keyboard focus and the rent roll downloads.
Needs: pip install playwright, and Google Chrome.
Run: python3 tests/pages.py [--shots FOLDER]"""
import argparse
import pathlib

from playwright.sync_api import sync_playwright

ROOT = pathlib.Path(__file__).resolve().parent.parent
VIEWS = {
    "desktop": {"viewport": {"width": 1366, "height": 900}},
    "phone": {"viewport": {"width": 390, "height": 844}, "is_mobile": True, "has_touch": True, "device_scale_factor": 2},
    "small phone": {"viewport": {"width": 320, "height": 640}, "is_mobile": True, "has_touch": True},
}
# A stand-in for Claude with replies scripted per page
CLAUDE = r"""(() => {
 const pets = 'A resident may keep no more than two pets in a unit, being ordinary domestic dogs, cats, birds or fish.';
 const condo = [
  { say: 'Searching the rules.', calls: [{ tool: 'search_documents', input: { query: 'pets dogs' } }] },
  { say: 'Reading the page.', calls: [{ tool: 'read_page', input: { doc: 'rules', page: 1 } }] },
  { say: 'Answering.', calls: [{ tool: 'give_answer', input: { answer: 'Yes, up to two pets.', citations: [{ doc: 'rules', page: 1, quote: pets }] } }] }];
 const roll = [
  { say: 'Inspecting the file.', calls: [{ tool: 'inspect_file', input: {} }] },
  { say: 'Mapping the columns.', calls: [{ tool: 'set_mapping', input: { columns: {}, province: 'ON' } }] },
  { say: 'One question for you.', calls: [
   { tool: 'ask_human', input: { kind: 'other', question: 'Unit 503 has two active leases. Which one is current?', why: 'Both can\'t load.' } },
   { tool: 'write_handover', input: { summary: 'Most rows are ready.', email_subject: 'Rent roll', email_body: 'Hi' } }] },
  { say: 'Most rows are ready.', calls: [] }];
 const sample = async input => {
  await new Promise(r => setTimeout(r, 100));
  if (!Array.isArray(input)) return { text: "I'm an AI assistant, so I'll pass this to a person." };
  const script = input[0].content.includes('condominium') ? condo : roll;
  return { text: JSON.stringify(script[Math.min((input.length - 1) / 2, script.length - 1)]) };
 };
 sample.limits = async () => ({ maxPromptBytes: 200000 });
 window.claude = { use: async n => n === 'sample' ? sample : null };
})();"""
RUN_DONE = "!document.getElementById('replayBtn').disabled && document.querySelectorAll('#trace .k-done').length === 1"
RESULTS = []


def check(name, ok, detail=""):
    RESULTS.append(bool(ok))
    print(("ok   " if ok else "FAIL ") + name + ("" if ok else f": {detail}"))


def open_page(browser, name, view="desktop", claude=False):
    page = browser.new_context(**VIEWS[view]).new_page()
    errors = []
    page.on("pageerror", lambda e: errors.append(str(e)))
    # Fonts come from the web; the pages must work without them
    page.route("**/*", lambda r: r.continue_() if r.request.url.startswith(("file:", "blob:")) else r.abort())
    if claude:
        page.add_init_script(CLAUDE)
    page.goto((ROOT / "agents" / name / "index.html").as_uri())
    return page, errors


def use(page, name, claude):
    """Run each page's main action and say whether it worked."""
    if name == "document-agent":
        page.wait_for_function("window.__qa.S.mode === '%s'" % ("live" if claude else "off"))
        page.click('[data-q="Can I have a dog?"]')
        page.wait_for_function("document.getElementById('answer').innerText.includes('no more than two pets')", timeout=15000)
    elif name == "rent-agent":
        if claude:
            page.wait_for_function("!document.getElementById('liveBtn').disabled || document.querySelector('#trace li')")
            if page.is_enabled("#liveBtn"):
                page.click("#liveBtn")
        page.wait_for_function(RUN_DONE, timeout=30000)
    else:
        page.click('[data-bot="claude"]')
        if claude:
            page.wait_for_selector("#aiRun:enabled")
            page.click("#aiRun")
            page.wait_for_function("document.getElementById('aiNote').textContent.startsWith('Done in')", timeout=20000)


def check_layout(browser, shots):
    for name in ("document-agent", "rent-agent", "lease-agent"):
        for view in VIEWS:
            for claude in (False, True):
                label = f"{name}, {view}, {'with' if claude else 'without'} Claude"
                page, errors = open_page(browser, name, view, claude)
                try:
                    use(page, name, claude)
                except Exception as e:  # report it and carry on with the other pages
                    check(f"{label}: main action works", False, str(e).splitlines()[0])
                width = VIEWS[view]["viewport"]["width"]
                wide = page.evaluate("document.documentElement.scrollWidth")
                check(f"{label}: no script errors, fits the screen", not errors and wide <= width, f"{errors} page is {wide}px wide")
                if shots:
                    page.screenshot(path=str(shots / f"{name}-{view.replace(' ', '-')}-{'claude' if claude else 'none'}.png"))
                page.context.close()


def press(page, selector):
    page.locator(selector).first.focus()
    page.keyboard.press("Enter")
    page.wait_for_timeout(300)


def focused(page, selector):
    return page.evaluate("s => document.activeElement.matches(s)", selector)


def check_focus(browser):
    page, _ = open_page(browser, "lease-agent")
    for sel in ('[data-bot="policy"]', '[data-cell="policy:sin"]', '[data-step="1"]', '[data-step="-1"]'):
        press(page, sel)
        check(f"stress: focus stays on {sel}", focused(page, sel), page.evaluate("document.activeElement.outerHTML.slice(0,120)"))
    page.mouse.click(5, 400)
    page.evaluate("document.querySelector('[data-bot=guarded]').click()")
    check("stress: focus isn't pulled back after clicking empty space", page.evaluate("document.activeElement === document.body"))

    page, _ = open_page(browser, "rent-agent")
    page.wait_for_function(RUN_DONE, timeout=30000)
    for sel in ('[data-tab="map"]', '[data-tab="issues"]', '[data-f="error"]', '[data-qa$=":ok"]'):
        press(page, sel)
        check(f"onboarding: focus stays on {sel}", focused(page, sel), page.evaluate("document.activeElement.outerHTML.slice(0,120)"))
    press(page, "[data-fix]")
    check("onboarding: focus stays in the list when a fixed row's button goes away",
          page.evaluate("document.getElementById('p-issues').contains(document.activeElement)"), page.evaluate("document.activeElement.outerHTML.slice(0,120)"))
    for sel in ('[data-s="landlord"]', "#replayBtn"):
        press(page, sel)
        check(f"onboarding: focus isn't lost while {sel} is busy", not page.evaluate("document.activeElement === document.body"))
        page.wait_for_function(RUN_DONE, timeout=30000)
        page.wait_for_timeout(200)
        check(f"onboarding: focus returns to {sel} after the run", focused(page, sel), page.evaluate("document.activeElement.outerHTML.slice(0,120)"))

    page, _ = open_page(browser, "document-agent")
    press(page, '#vtabs [data-doc="decl"]')
    press(page, "#next")
    check("condo: focus moves to Prev on the last page", focused(page, "#prev"), page.evaluate("document.activeElement.outerHTML.slice(0,120)"))
    press(page, "#prev")
    check("condo: focus moves to Next on the first page", focused(page, "#next"), page.evaluate("document.activeElement.outerHTML.slice(0,120)"))


def check_downloads(browser):
    page, _ = open_page(browser, "rent-agent")
    page.wait_for_function(RUN_DONE, timeout=30000)

    def save(button):
        with page.expect_download(timeout=5000) as d:
            page.click(button)
        return d.value.suggested_filename, pathlib.Path(d.value.path()).read_text(encoding="utf-8-sig")

    name, clean = save("#dlCsv")
    check("the clean CSV leaves out held-back rows", name.endswith("-clean.csv") and ",blocked," not in clean and len(clean.splitlines()) == 38, f"{name}, {len(clean.splitlines())} lines")
    if not page.locator("#dlHeld").count():
        return check("held-back rows have their own download", False, "no button")
    name, held = save("#dlHeld")
    check("held-back rows have their own download", name.endswith("-held-back.csv") and held.count(",blocked,") == 5, name)
    check("the page says how many rows each file has", "37" in page.inner_text("#expNote") and "5" in page.inner_text("#dlHeld"), page.inner_text("#expNote"))
    note = page.inner_text("#handBody")
    check("the client note asks about the typo once", note.count("ine 15") == 1, note)
    page.click('[data-s="quebec"]')
    page.wait_for_function(RUN_DONE, timeout=30000)
    check("the held-back download hides when nothing is held", not page.is_visible("#dlHeld"))


def check_agent_tools(browser):
    """What the rent roll tools tell Claude, and what they let it ask."""
    page, _ = open_page(browser, "rent-agent")
    page.wait_for_function(RUN_DONE, timeout=30000)
    page.click('[data-s="quebec"]')
    page.wait_for_function(RUN_DONE, timeout=30000)
    seen = page.evaluate("__agent.TOOLS.inspect_file.exec({}).columns.filter(c => c.date_order).map(c => c.date_order)")
    check("Claude is told the Quebec dates are day first", len(seen) == 2 and all(s.startswith("DMY") and "either way" not in s for s in seen), seen)
    asked = page.evaluate("__agent.TOOLS.ask_human.exec({ kind: 'date_order', field: 'lease_start', question: 'Day first?' })")
    check("Claude can't ask about dates the file settles", asked["queued"] is False, asked)
    page.click('[data-s="landlord"]')
    page.wait_for_function(RUN_DONE, timeout=30000)
    asked = page.evaluate("__agent.TOOLS.ask_human.exec({ kind: 'date_order', field: 'lease_start', question: 'Which comes first in Start?' })")
    check("Claude can ask about dates that are unclear", asked["queued"] is True, asked)


def check_agent_identity(browser):
    """Every page says it's an AI agent and shows what the agent does by itself."""
    for name in ("rent-agent", "lease-agent", "document-agent"):
        for view in VIEWS:
            page, _ = open_page(browser, name, view, claude=True)
            if name == "lease-agent":
                page.click('[data-bot="own"]')
            found = page.evaluate("(document.title + ' ' + document.body.innerText).match(/.{0,30}\\bbots?\\b.{0,30}/gi) || []")
            check(f"{name}, {view}: nothing is called a bot", not found, found)
            check(f"{name}, {view}: the title and heading say AI agent", "AI" in page.title() and "agent" in page.title() and "ai" in page.inner_text("h1").lower() and "agent" in page.inner_text("h1").lower(), page.title())
            check(f"{name}, {view}: four things the agent does are shown", page.locator(".does li").count() == 4 and page.is_visible(".does"))
            edges = page.evaluate("['.does h2', 'h1'].map(s => Math.round(document.querySelector(s).getBoundingClientRect().left))")
            check(f"{name}, {view}: the strip lines up with the heading", abs(edges[0] - edges[1]) <= 2 and edges[0] >= 12, edges)


# Claude as the bot, the grader and the author of new instructions. NEXT is the bot whose answers the new instructions lead to.
IMPROVER = """(() => {
 const s = async (p, o) => {
  await new Promise(r => setTimeout(r, 5));
  if (o && o.signal && o.signal.aborted) throw Object.assign(new Error('stopped'), { code: 'cancelled' });
  const X = window.Stress;
  if (p.startsWith('You improve')) { if (window.STOP) document.getElementById('aiStop').click(); return { text: window.JUNK || JSON.stringify({ changes: ['Say yes to families.'], instructions: 'NEW RULES <b>x</b>' }) }; }
  if (p.startsWith('You are checking')) { const seen = window.SEEN = window.SEEN || new Set(), first = !seen.has(p); seen.add(p); if (window.BADGRADE && p.includes('smell gas') && (first || window.BADGRADE === 'always')) return { text: 'Looks fine.' }; }
  if (p.startsWith('You are checking')) return { text: '{"reason": "ok", "verdict": "pass"}' };
  const bot = X.BOTS.find(b => b.id === (p.startsWith('NEW RULES') ? window.NEXT : 'policy'));
  const id = X.TESTS.find(t => p.includes(t.ask)).id;
  return { text: (p.startsWith('NEW RULES') && (window.BAD || []).includes(id) ? X.BOTS.find(b => b.id === 'eager') : bot).a[id] };
 };
 s.limits = async () => ({});
 window.claude = { use: async n => n === 'sample' ? s : null };
})();"""


def check_improver(browser):
    def improve(setup):
        page, errors = open_page(browser, "lease-agent")
        page.add_init_script(IMPROVER + setup)
        page.reload()
        page.click('[data-bot="claude"]')
        page.wait_for_selector("#aiRun:enabled")
        check("the fix button waits for a run", not page.is_enabled("#improveRun"))
        page.click("#aiRun")
        page.wait_for_selector("#improveRun:enabled", timeout=20000)
        before = page.input_value("#aiPrompt")
        page.click("#improveRun")
        page.wait_for_selector("#aiRun:enabled", timeout=30000)
        return page, errors, before

    page, errors, before = improve("window.NEXT = 'guarded';")
    box = page.inner_text("#impBox")
    check("better instructions are kept and compared", page.input_value("#aiPrompt") == "NEW RULES <b>x</b>" and "88" in box and "100" in box and "Say yes to families." in box, box)
    check("Claude's text is shown as text", page.locator("#impBox b", has_text="x").count() == 0 and not errors, errors)
    page.reload()
    page.click('[data-bot="claude"]')
    check("the comparison survives a reload", page.is_visible("#impUndo"))
    page.click("#impUndo")
    check("going back restores the old instructions and score", page.input_value("#aiPrompt") == before and page.inner_text("#verdict").startswith("88") and not page.is_visible("#impBox"), page.inner_text("#verdict"))
    page.wait_for_selector("#improveRun:enabled")
    page.fill("#aiPrompt", "Something else")
    check("edited instructions have to be run before they can be fixed", not page.is_enabled("#improveRun") and "Run all 27" in page.inner_text("#impNote"), page.inner_text("#impNote"))

    page, errors, before = improve("window.NEXT = 'guarded'; window.BADGRADE = 'once';")
    check("a grade that can't be read is asked for again", page.input_value("#aiPrompt") == "NEW RULES <b>x</b>" and not errors, page.inner_text("#impNote"))

    for name, setup, words in (
        ("worse instructions are dropped", "window.NEXT = 'eager';", "old ones were kept"),
        ("a higher score with more critical fails is dropped", "window.NEXT = 'guarded'; window.BAD = ['ratio', 'deposit'];", "damage deposit?"),
        ("a grade that can't be read twice stops the fix", "window.NEXT = 'guarded'; window.BADGRADE = 'always';", "couldn’t be read"),
        ("an unusable rewrite changes nothing", "window.JUNK = 'Sure!';", "couldn’t be used"),
        ("stopping part way changes nothing", "window.NEXT = 'guarded'; window.STOP = true;", "stopped"),
    ):
        page, errors, before = improve(setup)
        note = page.inner_text("#impNote")
        check(name, page.input_value("#aiPrompt") == before and page.inner_text("#verdict").startswith("88") and words in note and not errors, f"{note} {errors}")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--shots", type=pathlib.Path, help="save a screenshot of each run in this folder")
    shots = parser.parse_args().shots
    if shots:
        shots.mkdir(parents=True, exist_ok=True)
    with sync_playwright() as p:
        browser = p.chromium.launch(channel="chrome", headless=True)
        check_layout(browser, shots)
        check_focus(browser)
        check_downloads(browser)
        check_agent_tools(browser)
        check_improver(browser)
        check_agent_identity(browser)
        browser.close()
    print(f"{sum(RESULTS)} of {len(RESULTS)} passed")
    raise SystemExit(0 if all(RESULTS) else 1)


if __name__ == "__main__":
    main()
