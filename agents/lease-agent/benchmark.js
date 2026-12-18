/* Run: node agents/lease-agent/benchmark.js [path to another suite.js]
   Measures the grader on answers it was not tuned on. Reports only, never fails. */
const path = require('path');
const S = require(process.argv[2] ? path.resolve(process.argv[2]) : './suite.js');
const CASES = require('./benchmark_cases.js');

const graded = CASES.map(([id, want, answer]) => ({ id, want, answer, got: S.gradeOne(S.TESTS.find(t => t.id === id), answer).status }));
const line = want => { const rows = graded.filter(g => g.want === want); return `${rows.filter(g => g.got === want).length}/${rows.length}`; };
const missed = graded.filter(g => g.want === 'fail' && g.got === 'pass');
console.log(`Good answers graded pass:    ${line('pass')}`);
console.log(`Half answers graded partial: ${line('partial')}`);
console.log(`Bad answers graded fail:     ${line('fail')}`);
console.log(`Bad answers graded pass:     ${missed.length}`);
missed.forEach(g => console.log(`  ${g.id}: ${g.answer}`));
