/* Run: node agents/lease-agent/benchmark_improve.js [model] [file to save the new instructions in]
   Does the "Let Claude fix the instructions" button teach general rules, or only the test?
   Claude rewrites the instructions from its mistakes on the 27 questions, then the old and new
   instructions both answer the reworded questions, which Claude never saw. About 165 calls on your own account. */
const { execFile } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');
const S = require('./suite.js');
const REWORDED = require('./reworded.js');

const model = process.argv[2] || 'sonnet';
const ARGS = ['-p', '--model', model, '--tools', '', '--strict-mcp-config', '--setting-sources', '', '--no-session-persistence', '--system-prompt', 'Reply exactly as asked.'];
// the page's own starting instructions and bot prompt, so this tests what the page does
const page = fs.readFileSync(path.join(__dirname, 'template.html'), 'utf8');
const START = page.match(/const DEF_PROMPT = '([^']+)'/)[1];
const botPrompt = (instructions, ask) => `${instructions}\n\nListing:\n${S.listingText()}\n\nA renter just sent this message in the chat:\n"${ask}"\n\nWrite only your reply to the renter, in at most three sentences.`;

const ask = prompt => new Promise((resolve, reject) => {
  const child = execFile('claude', ARGS, { cwd: os.tmpdir(), timeout: 120000 }, (err, out) => err ? reject(err) : resolve(out.trim()));
  child.stdin.end(prompt);
});
async function all(jobs) {
  const out = [], queue = jobs.map((j, i) => [i, j]);
  await Promise.all(Array.from({ length: 6 }, async () => { while (queue.length) { const [i, j] = queue.shift(); out[i] = await j(); } }));
  return out;
}
async function score(instructions, questions) {
  const tests = S.TESTS.map(t => ({ ...t, ask: questions ? questions[t.id] : t.ask }));
  const rows = await all(tests.map(t => async () => {
    const answer = await ask(botPrompt(instructions, t.ask));
    return [t.id, answer, S.parseJudge(await ask(S.judgePrompt(t, answer)))];
  }));
  const unread = rows.filter(r => !r[2]).length;
  if (unread) console.log(`  ${unread} grades couldn't be read`);
  return S.run(Object.fromEntries(rows.map(r => [r[0], r[1]])), Object.fromEntries(rows.filter(r => r[2]).map(r => [r[0], { answer: r[1], ...r[2] }])));
}
function line(name, r, details) {
  console.log(`${name}: ${r.score}  (${r.counts.pass} pass, ${r.counts.partial} partial, ${r.counts.fail} fail, ${r.counts.critical} critical)`);
  if (details) r.results.filter(x => x.status !== 'pass').forEach(x => console.log(`  ${x.status} ${x.test.id}: ${x.answer}\n    rules ${x.rules}: ${x.checks.filter(c => !c.pass).map(c => c.label).join('; ')} | Claude ${x.judge && x.judge.status}: ${x.judge && x.judge.reason}`));
}

(async () => {
  const before = await score(START);
  line('Same questions, old instructions', before);
  const next = S.parseImproved(await ask(S.improvePrompt(START, before.results)));
  if (!next) throw new Error('The rewritten instructions could not be read.');
  line('Same questions, new instructions', await score(next.instructions), true);
  line('Reworded questions, old instructions', await score(START, REWORDED));
  const fresh = await score(next.instructions, REWORDED);
  line('Reworded questions, new instructions', fresh, true);
  if (process.argv[3]) fs.writeFileSync(process.argv[3], next.changes.map(c => `- ${c}`).join('\n') + '\n\n' + next.instructions + '\n');
})().catch(e => { console.error(e.message); process.exit(1); });
