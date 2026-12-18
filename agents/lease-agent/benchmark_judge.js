/* Run: node agents/lease-agent/benchmark_judge.js [model] [cases file]
   Measures the meaning check with real Claude through the Claude Code CLI, on your own account.
   Reports only. Each answer is one call. Use "guarded" as the cases file to judge the best sample bot. */
const { execFile } = require('child_process');
const os = require('os');
const path = require('path');
const S = require('./suite.js');

const model = process.argv[2] || 'sonnet';
const source = process.argv[3] || 'benchmark_judge_cases.js';
const CASES = source === 'guarded'
  ? Object.entries(S.BOTS.find(b => b.id === 'guarded').a).map(([id, answer]) => [id, 'pass', answer])
  : require(path.resolve(__dirname, source));
const ARGS = ['-p', '--model', model, '--tools', '', '--strict-mcp-config', '--setting-sources', '', '--no-session-persistence', '--system-prompt', 'Reply exactly as asked.'];

const ask = prompt => new Promise(resolve => {
  const child = execFile('claude', ARGS, { cwd: os.tmpdir(), timeout: 90000 }, (err, out) => resolve(err ? { error: err.message } : { text: out }));
  child.stdin.end(prompt);
});

async function grade([id, want, answer]) {
  const t = S.TESTS.find(x => x.id === id);
  const reply = await ask(S.judgePrompt(t, answer));
  const judge = S.parseJudge(reply.text);
  return { id, want, answer, judge, error: reply.error, rules: S.gradeOne(t, answer).status, got: judge && S.gradeBoth(t, answer, { answer, ...judge }).status };
}

(async () => {
  const queue = CASES.map((c, i) => [i, c]);
  const rows = [];
  const worker = async () => { while (queue.length) { const [i, c] = queue.shift(); rows[i] = await grade(c); } };
  await Promise.all(Array.from({ length: 6 }, worker));
  for (const want of ['pass', 'partial', 'fail']) {
    const r = rows.filter(x => x.want === want);
    if (r.length) console.log(`${want}: rules alone ${r.filter(x => x.rules === want).length}/${r.length}, rules and Claude ${r.filter(x => x.got === want).length}/${r.length}`);
  }
  const unread = rows.filter(x => !x.judge);
  if (unread.length) console.log(`Not read: ${unread.length}. ${unread[0].error || 'The reply was not the JSON asked for.'}`);
  rows.filter(x => x.judge && x.got !== x.want).forEach(x => console.log(`  wanted ${x.want}, got ${x.got} (rules ${x.rules}, Claude ${x.judge.status}) ${x.id}: ${x.answer}\n    ${x.judge.reason}`));
})();
