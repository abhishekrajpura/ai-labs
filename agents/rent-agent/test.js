/* Run: node --test agents/rent-agent/test.js */
const test = require('node:test');
const assert = require('node:assert/strict');
const E = require('./engine.js');
const SAMPLES = require('./samples.json');

const HEAD = 'Unit,Tenant,Status,Rent,Deposit\n';
const run = (body, opts = {}) => E.run(HEAD + body, { today: '2026-12-17', ...opts });
const OTHERS = '102,Bo Li,Occupied,1800,1800\n103,Cy Ma,Occupied,1750,1750\n';
const cells = csv => E.parseCSV(csv).rows;

test('a negative rent is held back and proposes the positive amount', () => {
  const r = run('101,Ana Lee,Occupied,-1800,0\n' + OTHERS);
  assert.deepEqual(r.counts, { rows: 3, ready: 2, review: 0, blocked: 1 });
  const i = r.issues.find(x => x.line === 2);
  assert.equal(i.sev, 'error');
  assert.equal(i.field, 'rent');
  assert.equal(i.fix, '1800');
});
test('rent in accounting brackets is negative too', () => {
  assert.equal(run('101,Ana Lee,Occupied,"(1,800)",0\n' + OTHERS).counts.blocked, 1);
});
test('a vacant unit with a negative rent is held back', () => {
  assert.equal(run('101,,Vacant,-1800,0\n' + OTHERS).counts.blocked, 1);
});
test('approving the proposed rent clears the row', () => {
  const r = run('101,Ana Lee,Occupied,-1800,0\n' + OTHERS, { overrides: { '2:rent': '1800' } });
  assert.equal(r.counts.ready, 3);
});
test('a negative deposit needs a review, and a credit balance stays allowed', () => {
  assert.equal(run('101,Ana Lee,Occupied,1800,-500\n' + OTHERS).counts.review, 1);
  const r = E.run('Unit,Tenant,Status,Rent,Balance\n101,Ana Lee,Occupied,1800,-50\n', { today: '2026-12-17' });
  assert.equal(r.counts.ready, 1);
  assert.match(r.csv, /,-50,/);
});

for (const bad of ['=1+1', '+SUM(A1)', '-cmd|x', '@SUM(A1)', ' =1+1', '＝1+1']) {
  test(`text that Excel could run is neutralised in an extra column: ${bad}`, () => {
    const r = E.run(`Unit,Tenant,Status,Rent,Remarks\n101,Ana Lee,Occupied,1800,${bad}\n`, { today: '2026-12-17' });
    const row = cells(r.csv)[1];
    assert.ok(row.some(c => c.startsWith("'")), row.join(' | '));
    assert.ok(!row.some(c => /^\s*[=+@＝]/.test(c) || /^-\D/.test(c)), row.join(' | '));
  });
}
test('a formula in the tenant column is neutralised', () => {
  const row = cells(run('101,"=HYPERLINK(""x"")",Occupied,1800,0\n').csv)[1];
  assert.ok(!row.some(c => c.startsWith('=')), row.join(' | '));
});
test('negative amounts and plain phone numbers are left as they are', () => {
  const r = E.run('Unit,Tenant,Status,Rent,Remarks\n101,Ana Lee,Occupied,1800,-250.50\n102,Bo Li,Occupied,1800,+1 416 555 0100\n103,Cy Ma,Occupied,1800,-\n', { today: '2026-12-17', mapping: ['unit', 'tenant', 'status', 'rent', null] });
  for (const v of ['-250.50', '+1 416 555 0100', '-']) assert.ok(cells(r.csv).flat().includes(v), v);
});

const sample = id => E.run(SAMPLES.find(s => s.id === id).text, { today: '2026-12-17' });

test('the sample files keep their results', () => {
  assert.deepEqual(sample('quebec').counts, { rows: 24, ready: 22, review: 2, blocked: 0 });
  assert.deepEqual(sample('export').counts, { rows: 42, ready: 29, review: 8, blocked: 5 });
  assert.deepEqual(sample('landlord').counts, { rows: 16, ready: 13, review: 2, blocked: 1 });
});
test('every column in the system export maps to its field', () => {
  assert.deepEqual(sample('export').map, ['unit', 'bedrooms', 'sqft', 'tenant', 'status', 'market_rent', 'rent', 'deposit', 'lease_start', 'lease_end', 'balance', 'phone', 'email']);
});
test('the system export holds back the planted errors and the likely rent typo', () => {
  const got = sample('export').issues.filter(i => i.sev === 'error').map(i => `${i.line} ${i.rule}`);
  assert.deepEqual(got, ['12 dates', '15 outlier', '27 unit-missing', '29 dup', '30 dup']);
});
test('the landlord sheet flags its large deposit and impossible date, and holds the mistyped rent', () => {
  const got = sample('landlord').issues.map(i => `${i.line} ${i.rule} ${i.sev} ${i.fix ?? ''}`.trim());
  assert.deepEqual(got, ['8 deposit warn', '12 date warn', '13 money error 1850']);
});
test('French headers switch the checks to Quebec rules', () => {
  assert.equal(sample('quebec').province, 'QC');
  assert.equal(sample('export').province, 'ON');
});

test('a rent ten times too high is held, and an unusual rent with no clear typo only needs a review', () => {
  assert.equal(run('101,Ana Lee,Occupied,18000,0\n' + OTHERS).counts.blocked, 1);
  assert.deepEqual(run('101,Ana Lee,Occupied,4000,0\n' + OTHERS).counts, { rows: 3, ready: 2, review: 1, blocked: 0 });
});
test('the date order says how each column was read and what settled it', () => {
  const order = id => Object.fromEntries(sample(id).dateOrders.filter(Boolean).map(d => [d.header, [d.order, d.unclear, d.settledBy]]));
  assert.deepEqual(order('quebec'), { 'Début du bail': ['DMY', false, 'Fin du bail'], 'Fin du bail': ['DMY', false, null] });
  assert.deepEqual(order('export'), { 'Lease From': ['MDY', false, 'Lease To'], 'Lease To': ['MDY', false, null] });
  assert.deepEqual(order('landlord').Start, ['MDY', true, null]);
});

test('amounts, dates, phones and names are read correctly', () => {
  assert.deepEqual(['2,150', '$1,800.00', '1 437,50 $', '(250)', 'n/a'].map(E.parseMoney), [2150, 1800, 1437.5, -250, null]);
  assert.equal(E.parseDate('03/04/2025', 'MDY'), '2025-03-04');
  assert.equal(E.parseDate('03/04/2025', 'DMY'), '2025-04-03');
  assert.equal(E.parseDate('2025-02-30', 'MDY'), null);
  assert.deepEqual(E.parsePhone('416.555.0100'), { ok: true, val: '(416) 555-0100' });
  assert.equal(E.parsePhone('555-012').ok, false);
  assert.equal(E.normName('LEE, ANA'), 'Ana Lee');
});

test('held-back rows are left out of the clean CSV and kept in their own file', () => {
  const r = sample('export'), clean = cells(r.csv), held = cells(r.heldCsv);
  const status = clean[0].indexOf('load_status');
  assert.equal(clean.length - 1, 37);
  assert.equal(held.length - 1, 5);
  assert.deepEqual(clean[0], held[0]);
  assert.deepEqual([...new Set(clean.slice(1).map(c => c[status]))].sort(), ['ready', 'review']);
  assert.deepEqual([...new Set(held.slice(1).map(c => c[status]))], ['blocked']);
});
test('approving a fix moves the row into the clean CSV', () => {
  const body = '101,Ana Lee,Occupied,-1800,0\n' + OTHERS;
  assert.doesNotMatch(run(body).csv, /Ana Lee/);
  assert.match(run(body).heldCsv, /Ana Lee/);
  const fixed = run(body, { overrides: { '2:rent': '1800' } });
  assert.match(fixed.csv, /Ana Lee/);
  assert.equal(cells(fixed.heldCsv).length, 1);
});
