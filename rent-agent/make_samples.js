// Generates three synthetic messy rent rolls. All people, phones (555) and buildings are made up.
let seed = 20261217;
const rnd = () => { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
const pick = a => a[Math.floor(rnd() * a.length)];
const FIRST = ['Priya', 'Daniel', 'Mei', 'Marco', 'Fatima', 'Liam', 'Aisha', 'Jonathan', 'Sofia', 'Ravi', 'Emily', 'Kwame', 'Hannah', 'Tariq', 'Olivia', 'Mateo', 'Grace', 'Arjun', 'Chloe', 'Omar', 'Noah', 'Leila', 'Ethan', 'Zara', 'Lucas', 'Amara', 'Samuel', 'Nadia', 'Kenji', 'Isabel'];
const LAST = ['Sharma', 'Okafor', 'Chen', 'Rossi', 'Haddad', "O'Connor", 'Mohamed', 'Park', 'Alvarez', 'Patel', 'Tremblay', 'Mensah', 'Goldberg', 'Siddiqui', 'Nguyen', 'Silva', 'Kowalski', 'Singh', 'Gagnon', 'Ibrahim', 'MacLeod', 'Fernandes', 'Kim', 'Dubois', 'Wong', 'Adeyemi', 'Roy', 'Costa', 'Lee', 'Novak'];
const usedNames = new Set();
function person() { let f, l; do { f = pick(FIRST); l = pick(LAST); } while (usedNames.has(f) || usedNames.has(l)); usedNames.add(f); usedNames.add(l); if (usedNames.size > 54) usedNames.clear(); return [f, l]; }
const phone = () => `416-555-0${String(100 + Math.floor(rnd() * 899)).slice(0, 3)}`;
const pad = n => String(n).padStart(2, '0');
const mdy = (y, m, d) => `${pad(m)}/${pad(d)}/${y}`;
const dmy = (y, m, d) => `${pad(d)}/${pad(m)}/${y}`;
const q = s => (/[",]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s);

// ---------- A: export from a property system (preamble, page-break header, totals) ----------
function sampleA() {
  const head = ['Unit', 'Unit Type', 'Sq Ft', 'Resident', 'Status', 'Market Rent', 'Actual Rent', 'Deposit', 'Lease From', 'Lease To', 'Balance', 'Phone', 'Email'];
  const rows = [];
  const types = [['Bachelor', 430, 1495], ['1 Bed', 610, 1890], ['1 Bed + Den', 700, 2050], ['2 Bed', 860, 2480], ['3 Bed', 1080, 2950]];
  let n = 0;
  for (const fl of [2, 3, 4, 5, 6, 7]) for (const u of [1, 2, 3, 4, 5, 6, 7]) {
    n++;
    const [tn, sq, mk] = types[(u + fl) % 5];
    const unit = `${fl}0${u}`;
    let status = rnd() < 0.1 ? 'Vacant' : rnd() < 0.08 ? 'Notice' : 'Occupied';
    const [f, l] = person();
    const startY = 2019 + Math.floor(rnd() * 7), startM = 1 + Math.floor(rnd() * 12);
    const actual = Math.round((mk - 60 - rnd() * 420 * (2026 - startY) / 4) / 5) * 5;
    let r = {
      Unit: unit, 'Unit Type': tn, 'Sq Ft': String(sq + Math.round(rnd() * 40)), Resident: status === 'Vacant' ? '' : `${l}, ${f}`, Status: status,
      'Market Rent': mk.toFixed(2), 'Actual Rent': status === 'Vacant' ? '0.00' : actual.toFixed(2), Deposit: status === 'Vacant' ? '0.00' : (actual - (rnd() < .5 ? 0 : 40)).toFixed(2),
      'Lease From': status === 'Vacant' ? '' : mdy(startY, startM, 1), 'Lease To': status === 'Vacant' ? '' : mdy(startY + 1, startM, 1) ,
      Balance: rnd() < 0.15 ? (Math.round(rnd() * 900)).toFixed(2) : '0.00', Phone: status === 'Vacant' ? '' : phone(), Email: status === 'Vacant' ? '' : `${f.toLowerCase()}.${l.toLowerCase().replace(/'/g, '')}@example.com`,
    };
    rows.push(r);
  }
  // injected problems
  rows[3].Deposit = (parseFloat(rows[3]['Actual Rent']) * 2).toFixed(2); // deposit > 1 month (ON)
  rows[6]['Lease To'] = mdy(2024, 2, 28); rows[6]['Lease From'] = mdy(2025, 3, 1); rows[6].Status = 'Occupied'; if (!rows[6].Resident) rows[6].Resident = 'Lee, Grace'; // end before start
  rows[9]['Actual Rent'] = '21500.00'; rows[9].Status = 'Occupied'; if (!rows[9].Resident) rows[9].Resident = 'Novak, Ethan'; // typo outlier
  rows[12].Status = 'Vacant'; rows[12].Resident = 'Wong, Leila'; // vacant with tenant
  rows[15].Email = 'tariq.siddiqui@example'; // bad email
  rows[18].Phone = '416-555-012'; // short phone
  rows[21].Unit = ''; // missing unit
  rows[24] = { ...rows[24], Unit: rows[23].Unit, Status: 'Occupied', Resident: rows[24].Resident || 'Kim, Samuel' }; // duplicate unit
  rows[23].Status = 'Occupied'; if (!rows[23].Resident) rows[23].Resident = 'Roy, Amara';
  rows[27].Balance = '4,180.00'; rows[27]['Actual Rent'] = '2,090.00'; rows[27].Status = 'Occupied'; if (!rows[27].Resident) rows[27].Resident = 'Costa, Mateo'; // arrears
  rows[30].Balance = '(125.00)'; // credit
  rows[33]['Actual Rent'] = ''; rows[33].Status = 'Occupied'; if (!rows[33].Resident) rows[33].Resident = 'Dubois, Chloe';
  rows[36]['Lease From'] = mdy(2027, 2, 1); rows[36]['Lease To'] = mdy(2028, 1, 31); rows[36].Status = 'Occupied'; if (!rows[36].Resident) rows[36].Resident = 'Adeyemi, Noah'; // future start
  rows[39].Resident = rows[39].Resident ? rows[39].Resident.toUpperCase() : 'PATEL, ARJUN';
  const total = rows.reduce((s, r) => s + (parseFloat(String(r['Actual Rent']).replace(/,/g, '')) || 0), 0);
  const lines = ['Rent Roll,,,,,,,,,,,,', 'Humber Ridge Towers (sample data),,,,,,,,,,,,', 'As of 12/01/2026,,,,,,,,,,,,', ',,,,,,,,,,,,', head.join(',')];
  rows.forEach((r, i) => { if (i === 24 || i === 25) { /* nothing */ } if (i === 28) lines.push(head.join(',')); lines.push(head.map(h => q(r[h] ?? '')).join(',')); });
  lines.push(',,,,,,,,,,,,');
  lines.push(`Total,,,,,,${total.toFixed(2)},,,,,,`);
  return lines.join('\n');
}

// ---------- B: a landlord's own spreadsheet (no status, mixed formats) ----------
function sampleB() {
  const head = ['Bldg', 'Apt #', 'Tenant(s)', 'Start', 'End', 'Rent $', 'LMR', 'Contact', 'Notes'];
  const out = [head.join(',')];
  const fmts = [(y, m) => `${['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][m - 1]} 1 ${y}`, (y, m) => `${y}-${pad(m)}-01`, (y, m) => `${m}/1/${String(y).slice(2)}`, (y, m) => `1-${['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][m - 1]}-${y}`];
  const rentFmt = [r => `$${r.toLocaleString('en-CA')}`, r => `${r}.00`, r => `${r.toLocaleString('en-CA')} CAD`, r => `${r}`];
  const notes = ['', '', '', 'pays e-transfer', 'parking spot 4', 'cat', '', 'renewed', 'asked about laundry', ''];
  let i = 0;
  for (const b of ['12 Elm St', '14 Elm St']) for (let u = 1; u <= 8; u++) {
    i++;
    const vacant = (i === 5 || i === 13);
    const [f, l] = person();
    const y = 2020 + Math.floor(rnd() * 6), m = 1 + Math.floor(rnd() * 12);
    const rent = 1550 + Math.round(rnd() * 900 / 25) * 25;
    let name = vacant ? '' : pick([`${l.toUpperCase()}, ${f.toUpperCase()}`, `${f} ${l}`, `${l}, ${f}`, `${f.toLowerCase()} ${l.toLowerCase()}`]);
    if (i === 3) name = `${l}, ${f} & ${FIRST.find(x => x !== f && !usedNames.has(x))}`;
    const apt = pick([`Apt ${u}`, `#${u}`, `${u}`, `Unit ${u}`]);
    const row = [b, apt, name, vacant ? '' : pick(fmts)(y, m), vacant ? '' : (rnd() < .5 ? 'month to month' : pick(fmts)(y + 1, m)), vacant ? '' : pick(rentFmt)(rent), vacant ? '' : pick(rentFmt)(rent), vacant ? '' : pick([`416 555 0${100 + i * 7}`, `(647) 555-0${100 + i * 9}`, `+1 437.555.0${110 + i}`]), notes[i % 10]];
    if (i === 7) row[6] = pick(rentFmt)(rent + 600); // LMR above rent
    if (i === 10) row[4] = '31/02/2026'; // impossible date
    if (i === 11) { row[5] = '1,85O'; } // letter O typo
    out.push(row.map(q).join(','));
    if (i === 8) out.push(',,,,,,,,');
  }
  out.push(',,,,,,,,'); out.push(',,TOTAL,,,"$31,475",,,');
  return out.join('\n');
}

// ---------- C: French export from a Quebec system (semicolons, day-first dates, 1 234,00 $) ----------
function sampleC() {
  const head = ['Immeuble', 'Logement', 'Locataire', 'Type de logement', 'Loyer mensuel', 'D\u00e9but du bail', 'Fin du bail', 'Statut', 'Arr\u00e9rages', 'D\u00e9p\u00f4t', 'Courriel'];
  const out = ['Rapport des baux;;;;;;;;;;', 'Au 01/12/2026;;;;;;;;;;', head.join(';')];
  const types = ['3 1/2', '4 1/2', '5 1/2', '2 1/2'];
  const st = ['Occup\u00e9', 'Occup\u00e9', 'Occup\u00e9', 'Occup\u00e9', 'Avis de d\u00e9part', 'Vacant', 'R\u00e9novation'];
  const fr = n => n.toLocaleString('fr-CA', { minimumFractionDigits: 2 }).replace(/\u202f/g, ' ') + ' $';
  for (let i = 1; i <= 24; i++) {
    const s = i === 9 ? 'Vacant' : i === 17 ? 'R\u00e9novation' : i === 21 ? 'Avis de d\u00e9part' : 'Occup\u00e9';
    const [f, l] = person();
    const t = types[i % 4];
    const rent = { '2 1/2': 1050, '3 1/2': 1325, '4 1/2': 1640, '5 1/2': 1985 }[t] + Math.round(rnd() * 8) * 15;
    const y = 2019 + Math.floor(rnd() * 7);
    const occ = s !== 'Vacant' && s !== 'R\u00e9novation';
    const row = ['Les Jardins Rosemont', `${100 + Math.ceil(i / 6) * 100 + ((i - 1) % 6) + 1}`, occ ? `${f} ${l}` : '', t, fr(occ ? rent : 0), occ ? dmy(y, 7, 1) : '', occ ? dmy(y + 1, 6, 30) : '', s, fr(i === 4 ? 2800 : i === 13 ? 640 : 0), fr(i === 6 ? rent : 0), occ ? `${f.toLowerCase()}.${l.toLowerCase().replace(/'/g, '')}@example.com` : ''];
    out.push(row.join(';'));
  }
  return out.join('\n');
}

const A = sampleA(), B = sampleB(), C = sampleC();
require('fs').writeFileSync(__dirname + '/samples.json', JSON.stringify([
  { id: 'export', name: 'Property system export', file: 'humber-ridge-rentroll.csv', blurb: '42 units, title lines, a page-break header and a totals row', text: A },
  { id: 'landlord', name: 'Landlord\u2019s spreadsheet', file: 'elm-st-tenants.csv', blurb: 'Two small buildings, no status column, every date format going', text: B },
  { id: 'quebec', name: 'Quebec export in French', file: 'rapport-des-baux.csv', blurb: 'Semicolons, day-first dates and 1\u00a0640,00\u00a0$ amounts', text: C },
], null, 1));
console.log(A.split('\n').slice(0, 8).join('\n')); console.log('...'); console.log(B.split('\n').slice(0, 6).join('\n')); console.log('...'); console.log(C.split('\n').slice(0, 5).join('\n'));
