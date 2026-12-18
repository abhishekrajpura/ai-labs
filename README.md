# AI Labs

Three AI agents for property management. Try them in your browser: **[abhishek1011.lovable.app/#lab](https://abhishek1011.lovable.app/#lab)**

| You want to | Do this |
|---|---|
| Try an agent now | Open [the website](https://abhishek1011.lovable.app/#lab). Nothing to install |
| Use one in your company | Copy its folder from [`agents/`](agents/). Each agent is one `index.html` that opens in any browser |
| Run agents on your own office files | Use [lease-ai-agent](https://github.com/abhishekrajpura/lease-ai-agent), the command-line version with seven agents |
| See how AI models answer the 27 leasing questions | Read [the benchmark](https://github.com/abhishekrajpura/lease-ai-agent/blob/main/docs/benchmark.md) |

```
AI Labs  (main branch)
└── agents/
    ├── lease-agent/
    ├── rent-agent/
    └── document-agent/
```

`main` holds the whole lab, with every agent in the `agents` folder. Each agent also has its own branch with only that agent in it.

| Branch | Agent | What it does | Try it |
|---|---|---|---|
| [`lease-agent`](../../tree/lease-agent) | [Lease agent](agents/lease-agent/) | Tests a leasing AI agent on 27 hard renter questions (fair housing, ODSP, deposits, gas leaks, prompt injection) and scores every answer with fixed rules. With Claude connected, it reads its own weak answers, rewrites its instructions and tests itself again. | [Open](https://abhishek1011.lovable.app/labs/leasing-agent-test.html) |
| [`rent-agent`](../../tree/rent-agent) | [Rent agent](agents/rent-agent/) | Takes a messy rent roll (a property system export, a landlord's spreadsheet, a Quebec export in French, or your own CSV or Excel file), maps every column, runs the checks, stops to ask a person before it touches money, and drafts the note back to the client. | [Open](https://abhishek1011.lovable.app/labs/rent-roll-agent.html) |
| [`document-agent`](../../tree/document-agent) | [Document agent](agents/document-agent/) | Answers owner questions from a condo's declaration, by-laws, rules, budget and reserve fund study. It answers only with sentences it can quote, and checks every quote word for word. | [Open](https://abhishek1011.lovable.app/labs/condo-document-agent.html) |

![The rent agent](docs/screens/rent-agent.png)

## What "agent" means here

Each one is a single HTML page.

- **On the website** a page runs without an AI model: fixed steps and rules, in your browser. Files you add stay in your browser.
- **Inside Claude** the same page uses Claude as the model. The rent and document agents then choose their own next step, use tools and stop when a person should decide. The lease agent finds its own mistakes and rewrites its own instructions.

All sample data is made up. Nothing comes from a real client, landlord or condo corporation. The Ontario rules in the lease agent have not been reviewed by a lawyer, and nothing here is legal advice.

## Run it

You need [Node.js](https://nodejs.org) 22 or newer.

```bash
git clone https://github.com/abhishekrajpura/ai-labs.git
cd ai-labs
open agents/rent-agent/index.html
```

After changing an agent, rebuild its page:

```bash
cd agents/rent-agent && node build.js
```

## Test it

```bash
node --test agents/lease-agent/test.js      # labelled answers the grading rules must get right
node --test agents/rent-agent/test.js       # parsing, planted errors, held-back rows, spreadsheet formulas
node --test agents/document-agent/test.js   # both question sets, refusals and quote checks
```

These run on GitHub for every branch. Two more need Python, [Playwright](https://playwright.dev/python/) and Google Chrome, and run on your computer only:

```bash
python3 tests/pages.py     # all three pages in Chrome at desktop and phone sizes
python3 tests/uploads.py   # your own file stays local, and replaces the opening demo
```

## How it's built

- `agents/<agent>/template.html` plus the agent's JavaScript is put into one self-contained `index.html` by `build.js`.
- `shared/claude-bridge.js` calls Claude through the host page when there is one. No API key is in this code.
- `shared/theme.css` is the look shared with the portfolio site.
- `build-site.js <website folder>` writes the copies the website serves.

## What the numbers mean

- **Lease agent:** on 54 answers written after tuning, the fixed rules alone caught 0 of 26 bad answers. With a second check by Claude, two runs caught 25 and 26 of 26, and passed 26 and 25 of 27 good ones. The answers were written to be hard, and the check's wording was adjusted after seeing some results, so treat these as a little generous.
- **Document agent:** its test lists the four questions the search is known to get wrong, and fails on any new one.

## Related

[lease-ai-agent](https://github.com/abhishekrajpura/lease-ai-agent): seven agents for a property office that run inside Claude Code on your own files. It also has [a benchmark](https://github.com/abhishekrajpura/lease-ai-agent/blob/main/docs/benchmark.md) of three AI models on the lease agent's 27 questions, and a guide to adding the rules for another province or state.

## Licence

MIT. Built by [Abhishek Rajpura](https://abhishek1011.lovable.app).
