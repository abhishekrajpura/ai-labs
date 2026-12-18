/* Rent roll onboarding agent: pure engine (no DOM). Works in browser and Node. */
(function (root) {
  'use strict';

  // ---------- canonical schema ----------
  const FIELDS = [
    { key: 'property', label: 'Property', type: 'text', syn: ['property', 'building', 'bldg', 'prop', 'site', 'complex', 'property name', 'property code', 'building name', 'immeuble', 'propriete', 'batiment'] },
    { key: 'unit', label: 'Unit', type: 'unit', required: true, syn: ['unit', 'apt', 'apartment', 'suite', 'ste', 'unit no', 'unit number', 'apt no', 'unit id', 'door', 'logement', 'appartement', 'app', 'no logement'] },
    { key: 'tenant', label: 'Tenant', type: 'name', syn: ['tenant', 'tenants', 'resident', 'residents', 'occupant', 'occupants', 'lessee', 'name', 'tenant name', 'resident name', 'primary tenant', 'leaseholder', 'locataire', 'locataires', 'nom'] },
    { key: 'email', label: 'Email', type: 'email', syn: ['email', 'e mail', 'email address', 'contact email', 'courriel', 'adresse courriel'] },
    { key: 'phone', label: 'Phone', type: 'phone', syn: ['phone', 'tel', 'telephone', 'mobile', 'cell', 'phone number', 'contact', 'contact number', 'cellulaire'] },
    { key: 'status', label: 'Status', type: 'status', syn: ['status', 'unit status', 'occupancy', 'occ status', 'lease status', 'state', 'statut', 'etat', 'occupation'] },
    { key: 'lease_start', label: 'Lease start', type: 'date', syn: ['lease start', 'start', 'start date', 'lease from', 'from', 'move in', 'move in date', 'commencement', 'lease begin', 'begin date', 'debut du bail', 'debut', 'date debut', 'date d entree'] },
    { key: 'lease_end', label: 'Lease end', type: 'date', syn: ['lease end', 'end', 'end date', 'lease to', 'to', 'expiry', 'expiration', 'lease expiry', 'term end', 'expires', 'fin du bail', 'fin', 'date fin', 'echeance'] },
    { key: 'rent', label: 'Monthly rent', type: 'money', syn: ['rent', 'monthly rent', 'actual rent', 'current rent', 'rent amount', 'charged rent', 'lease rent', 'contract rent', 'monthly charge', 'base rent', 'loyer', 'loyer mensuel', 'loyer actuel'] },
    { key: 'market_rent', label: 'Market rent', type: 'money', syn: ['market rent', 'mkt rent', 'asking rent', 'market', 'list rent', 'loyer du marche'] },
    { key: 'deposit', label: 'Deposit held', type: 'money', syn: ['deposit', 'security deposit', 'lmr', 'last month rent', 'last months rent', 'rent deposit', 'lmr deposit', 'deposit held', 'security held', 'damage deposit', 'depot', 'depot de garantie'] },
    { key: 'balance', label: 'Balance owing', type: 'money', syn: ['balance', 'arrears', 'amount owing', 'outstanding', 'ar balance', 'past due', 'owing', 'balance due', 'solde', 'arrerages', 'montant du'] },
    { key: 'bedrooms', label: 'Bedrooms', type: 'beds', syn: ['beds', 'bedrooms', 'br', 'bed', 'bdrm', 'unit type', 'type', 'floorplan', 'floor plan', 'chambres', 'nb chambres', 'type de logement'] },
    { key: 'sqft', label: 'Sq ft', type: 'int', syn: ['sqft', 'sq ft', 'square feet', 'sf', 'area', 'size', 'superficie', 'pi2', 'pieds carres'] },
  ];
  const F = Object.fromEntries(FIELDS.map(f => [f.key, f]));

  const PROVINCES = {
    ON: { name: 'Ontario', cite: 'Residential Tenancies Act, s. 106', maxDeposit: 1, note: 'A rent deposit can be at most one month\u2019s rent.' },
    BC: { name: 'British Columbia', cite: 'Residential Tenancy Act, s. 19', maxDeposit: 0.5, note: 'A security deposit can be at most half a month\u2019s rent.' },
    QC: { name: 'Quebec', cite: 'Civil Code of Qu\u00e9bec, art. 1904', maxDeposit: 0, note: 'A landlord can\u2019t require a deposit beyond the first month\u2019s rent.' },
  };

  // ---------- small helpers ----------
  const deaccent = s => String(s).normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  const normHeader = s => deaccent(s).toLowerCase().replace(/[#]/g, ' no ').replace(/['\u2019]/g, '').replace(/[^a-z0-9]+/g, ' ').replace(/\b(no|nbr|num)\b/g, 'no').trim();
  const blank = v => v == null || String(v).trim() === '' || /^(-|n\/a|na|null|none|\u2014)$/i.test(String(v).trim());
  const round2 = n => Math.round(n * 100) / 100;
  const median = a => { if (!a.length) return null; const s = [...a].sort((x, y) => x - y), m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };
  const money = n => n == null ? '' : (n < 0 ? '-$' : '$') + Math.abs(n).toLocaleString('en-CA', { minimumFractionDigits: 0, maximumFractionDigits: 2 });

  function lev(a, b) {
    if (a === b) return 0;
    const m = a.length, n = b.length; if (!m) return n; if (!n) return m;
    let p = Array.from({ length: n + 1 }, (_, i) => i);
    for (let i = 1; i <= m; i++) {
      const c = [i];
      for (let j = 1; j <= n; j++) c[j] = Math.min(p[j] + 1, c[j - 1] + 1, p[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      p = c;
    }
    return p[n];
  }
  function headerSim(h, syn) {
    if (!h) return 0;
    if (h === syn) return 1;
    const ht = h.split(' '), st = syn.split(' ');
    const inter = st.filter(t => ht.includes(t)).length;
    const jac = inter / new Set([...ht, ...st]).size;
    let s = jac * 0.9;
    if (inter === st.length && st.length > 0) s = Math.max(s, 0.72 + 0.18 * (st.length / ht.length));
    const d = lev(h, syn), lr = 1 - d / Math.max(h.length, syn.length);
    if (Math.min(h.length, syn.length) >= 4) s = Math.max(s, lr * 0.92);
    return Math.min(1, s);
  }

  // ---------- CSV ----------
  function sniffDelimiter(text) {
    const lines = text.split(/\r?\n/).slice(0, 25).filter(Boolean);
    let best = ',', bs = -1;
    for (const d of [',', ';', '\t', '|']) {
      const counts = lines.map(l => l.split(d).length - 1).filter(c => c > 0);
      const s = counts.length ? counts.length * median(counts) : 0;
      if (s > bs) { bs = s; best = d; }
    }
    return best;
  }
  function parseCSV(text, delim) {
    text = text.replace(/^\uFEFF/, '');
    delim = delim || sniffDelimiter(text);
    const rows = []; let row = [], cell = '', q = false;
    for (let i = 0; i < text.length; i++) {
      const ch = text[i];
      if (q) {
        if (ch === '"') { if (text[i + 1] === '"') { cell += '"'; i++; } else q = false; }
        else cell += ch;
      } else if (ch === '"' && cell === '') q = true;
      else if (ch === delim) { row.push(cell); cell = ''; }
      else if (ch === '\n' || ch === '\r') { if (ch === '\r' && text[i + 1] === '\n') i++; row.push(cell); rows.push(row); row = []; cell = ''; }
      else cell += ch;
    }
    if (cell !== '' || row.length) { row.push(cell); rows.push(row); }
    return { rows: rows.map(r => r.map(c => c.trim())), delim };
  }

  // ---------- value parsers ----------
  const MONTHS = { jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6, jul: 7, aug: 8, sep: 9, sept: 9, oct: 10, nov: 11, dec: 12, janv: 1, fev: 2, fevr: 2, mars: 3, avr: 4, mai: 5, juin: 6, juil: 7, aout: 8, oct_: 10, nov_: 11, dec_: 12 };
  function mkDate(y, m, d) {
    if (y < 100) y += y < 70 ? 2000 : 1900;
    if (m < 1 || m > 12 || d < 1 || d > 31) return null;
    const dt = new Date(Date.UTC(y, m - 1, d));
    if (dt.getUTCMonth() !== m - 1) return null;
    if (y < 1950 || y > 2100) return null;
    return `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
  }
  // order: 'MDY' | 'DMY'
  function parseDate(v, order) {
    if (blank(v)) return null;
    let s = deaccent(String(v)).trim().toLowerCase().replace(/\s+00:00(:00)?$/, '').replace(/t00:00:00.*$/, '');
    let m;
    if (/^\d{5}(\.\d+)?$/.test(s)) { const n = +s; if (n > 20000 && n < 80000) { const dt = new Date(Date.UTC(1899, 11, 30) + Math.floor(n) * 864e5); return mkDate(dt.getUTCFullYear(), dt.getUTCMonth() + 1, dt.getUTCDate()); } return null; }
    if ((m = s.match(/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})$/))) return mkDate(+m[1], +m[2], +m[3]);
    if ((m = s.match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{2,4})$/))) {
      const a = +m[1], b = +m[2], y = +m[3];
      if (a > 12) return mkDate(y, b, a);
      if (b > 12) return mkDate(y, a, b);
      return order === 'DMY' ? mkDate(y, b, a) : mkDate(y, a, b);
    }
    if ((m = s.match(/^(\d{1,2})[\s-]+([a-z]{3,9})\.?[\s-,]+(\d{2,4})$/))) { const mo = MONTHS[m[2]] || MONTHS[m[2].slice(0, 3)]; return mo ? mkDate(+m[3], mo, +m[1]) : null; }
    if ((m = s.match(/^([a-z]{3,9})\.?\s+(\d{1,2})(st|nd|rd|th)?,?\s+(\d{2,4})$/))) { const mo = MONTHS[m[1]] || MONTHS[m[1].slice(0, 3)]; return mo ? mkDate(+m[4], mo, +m[2]) : null; }
    if ((m = s.match(/^(?:le\s+)?(\d{1,2})(?:er)?\s+([a-z]{3,9})\.?\s+(\d{4})$/))) { const mo = MONTHS[m[2]] || MONTHS[m[2].slice(0, 4)] || MONTHS[m[2].slice(0, 3)]; return mo ? mkDate(+m[3], mo, +m[1]) : null; }
    return null;
  }
  // returns {order, ambiguous}
  function detectDateOrder(values) {
    let mdy = 0, dmy = 0, slash = 0;
    for (const v of values) {
      const m = String(v || '').trim().match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{2,4})$/);
      if (!m) continue; slash++;
      if (+m[1] > 12) dmy++; else if (+m[2] > 12) mdy++;
    }
    if (dmy && !mdy) return { order: 'DMY', ambiguous: false, slash, evidence: dmy };
    if (mdy && !dmy) return { order: 'MDY', ambiguous: false, slash, evidence: mdy };
    if (mdy && dmy) return { order: 'MDY', ambiguous: true, mixed: true, slash };
    return { order: 'MDY', ambiguous: slash > 0, slash };
  }
  function parseMoney(v) {
    if (blank(v)) return null;
    let s = String(v).trim().replace(/\u00a0/g, ' ');
    let neg = false;
    if (/^\(.*\)$/.test(s)) { neg = true; s = s.slice(1, -1); }
    if (/-$/.test(s)) { neg = true; s = s.slice(0, -1); }
    s = s.replace(/\b(cad|usd|ca)\b/gi, '').replace(/[$\s]/g, '').replace(/^\+/, '');
    if (s.startsWith('-')) { neg = !neg; s = s.slice(1); }
    if (/^\d{1,3}(\.\d{3})*,\d{1,2}$/.test(s)) s = s.replace(/\./g, '').replace(',', '.');
    else if (/^\d+,\d{1,2}$/.test(s)) s = s.replace(',', '.');
    else s = s.replace(/,/g, '');
    if (!/^\d+(\.\d+)?$/.test(s)) return null;
    const n = round2(parseFloat(s));
    return neg ? -n : n;
  }
  function parseInt2(v) {
    if (blank(v)) return null;
    const s = String(v).replace(/[,\s]/g, '').replace(/(sq\.?ft|sf|pi2|ft2)$/i, '');
    return /^\d+(\.0+)?$/.test(s) ? Math.round(+s) : null;
  }
  function parseBeds(v) {
    if (blank(v)) return null;
    const s = deaccent(String(v)).toLowerCase().trim();
    if (/^(bach|bachelor|studio|stdo|0\s*br|jr|junior)/.test(s)) return 0;
    let m = s.match(/^(\d)\s*1\/2/); if (m) return Math.max(0, +m[1] - 2); // QC style "4 1/2" = 2 bedrooms
    m = s.match(/^(\d)\s*(\+|\s*plus)?\s*(den|d)?\s*(br|bd|bdr|bdrm|bed|beds|bedroom|bedrooms|ch|chambres?|cc)?\b/);
    if (m) return +m[1];
    m = s.match(/(\d)\s*(br|bed|bdrm|ch)/); if (m) return +m[1];
    return null;
  }
  const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[a-z]{2,}$/i;
  function parsePhone(v) {
    if (blank(v)) return null;
    let d = String(v).replace(/\D/g, '');
    if (d.length === 11 && d[0] === '1') d = d.slice(1);
    if (d.length !== 10) return { ok: false, raw: String(v) };
    return { ok: true, val: `(${d.slice(0, 3)}) ${d.slice(3, 6)}-${d.slice(6)}` };
  }
  const STATUS = [
    ['Occupied', /^(occ|occupied|o|leased|current|active|rented|in place|occupe|occupee|loue|mtm|month to month|month-to-month|m2m)$/],
    ['Notice given', /^(ntv|notice|notice given|on notice|vacating|n|avis|avis de depart|depart|notice to vacate)$/],
    ['Vacant', /^(vac|vacant|v|empty|available|avail|unrented|libre|disponible|vacant unrented)$/],
    ['Offline', /^(down|offline|model|admin|renovation|reno|renov|renovations|hors service|en renovation|non louable)$/],
  ];
  function parseStatus(v) {
    if (blank(v)) return null;
    const s = deaccent(String(v)).toLowerCase().trim().replace(/[._]/g, ' ').replace(/\s+/g, ' ');
    for (const [label, re] of STATUS) if (re.test(s)) return { val: label, mtm: /mtm|month|m2m/.test(s) };
    return null;
  }
  function normUnit(v) {
    if (blank(v)) return null;
    let s = String(v).trim().replace(/^(unit|apt|apartment|suite|ste|app|appartement|logement|no|#)\.?\s*/i, '').replace(/^#\s*/, '').replace(/\s+/g, ' ').toUpperCase();
    s = s.replace(/^0+(?=\d)/, '');
    return s || null;
  }
  const SMALL = new Set(['de', 'du', 'van', 'von', 'der', 'la', 'le', 'da', 'di', 'bin', 'al']);
  function tc(w) {
    return w.split(/([-'\u2019])/).map(p => {
      if (!p || /[-'\u2019]/.test(p)) return p;
      const l = p.toLowerCase();
      if (SMALL.has(l)) return l;
      if (/^mc[a-z]{2,}/.test(l)) return 'Mc' + l[2].toUpperCase() + l.slice(3);
      return l[0].toUpperCase() + l.slice(1);
    }).join('');
  }
  function normName(v) {
    if (blank(v)) return null;
    let s = String(v).trim().replace(/\s+/g, ' ');
    const parts = s.split(/\s*(?:&|\/|;| and | et )\s*/i).filter(Boolean);
    const fixed = parts.map(p => {
      const m = p.match(/^([^,]+),\s*([^,]+)$/);
      if (m) p = `${m[2]} ${m[1]}`;
      const allCaps = p === p.toUpperCase() && /[A-Z]/.test(p), allLow = p === p.toLowerCase();
      return (allCaps || allLow) ? p.split(' ').map(tc).join(' ') : p;
    });
    // "Smith, John & Jane" style: second part a lone first name -> share surname
    if (fixed.length === 2 && !fixed[1].includes(' ') && fixed[0].includes(' ')) {
      const sur = fixed[0].split(' ').slice(-1)[0];
      return `${fixed[0].split(' ').slice(0, -1).join(' ')} & ${fixed[1]} ${sur}`;
    }
    return fixed.join(' & ');
  }
  const looksLikeName = v => /^[\p{L} .,'\u2019&/-]+$/u.test(String(v)) && /\p{L}{2,}/u.test(String(v));

  // ---------- table detection ----------
  const HEADER_WORDS = new Set(FIELDS.flatMap(f => f.syn.flatMap(s => s.split(' '))));
  function headerScore(row) {
    const cells = row.filter(c => !blank(c));
    if (cells.length < 3) return 0;
    let words = 0, numeric = 0;
    for (const c of cells) {
      if (/^[\d$(),.\s/-]+$/.test(c)) numeric++;
      if (normHeader(c).split(' ').some(w => HEADER_WORDS.has(w))) words++;
    }
    return words * 2 + cells.length - numeric * 3;
  }
  const TOTAL_RE = /^(grand\s+)?(sub)?total(s)?\b|^summary\b|^totaux?\b|^sous-total/i;

  function detectTable(rows) {
    const log = [];
    let hi = 0, best = -1;
    for (let i = 0; i < Math.min(rows.length, 20); i++) { const s = headerScore(rows[i]); if (s > best) { best = s; hi = i; } }
    const preamble = rows.slice(0, hi).map(r => r.filter(c => !blank(c)).join(' ')).filter(Boolean);
    let header = rows[hi].map((h, i) => blank(h) ? `Column ${i + 1}` : h);
    // drop fully empty trailing columns
    const body0 = rows.slice(hi + 1);
    let width = header.length;
    while (width > 1 && blank(rows[hi][width - 1]) && body0.every(r => blank(r[width - 1]))) width--;
    header = header.slice(0, width);
    const hn = header.map(normHeader).join('|');
    const data = [], dropped = { blank: 0, repeat: 0, total: [] };
    body0.forEach((r, k) => {
      const row = header.map((_, j) => r[j] ?? '');
      const lineNo = hi + 2 + k; // 1-based line in file
      if (row.every(blank)) { dropped.blank++; return; }
      if (row.map(normHeader).join('|') === hn) { dropped.repeat++; return; }
      const first = row.find(c => !blank(c)) || '';
      if (TOTAL_RE.test(String(first).trim())) { dropped.total.push(lineNo); return; }
      data.push({ line: lineNo, cells: row });
    });
    if (preamble.length) log.push(`Skipped ${preamble.length} title line${preamble.length > 1 ? 's' : ''} above the table: \u201c${preamble.join(' \u00b7 ').slice(0, 90)}\u201d.`);
    log.push(`Found the header on line ${hi + 1}: ${header.length} columns.`);
    if (dropped.blank) log.push(`Dropped ${dropped.blank} blank row${dropped.blank > 1 ? 's' : ''}.`);
    if (dropped.repeat) log.push(`Dropped ${dropped.repeat} repeated header row${dropped.repeat > 1 ? 's' : ''} (page breaks in the export).`);
    if (dropped.total.length) log.push(`Left out the totals row on line ${dropped.total.join(', ')} so it isn\u2019t loaded as a unit.`);
    // as-of date in preamble
    let asOf = null;
    for (const p of preamble) { const m = p.match(/(?:as of|as at|au|en date du)\s*:?\s*([\w ,./-]+\d{2,4})/i); if (m) { asOf = parseDate(m[1].trim(), 'MDY'); if (asOf) break; } }
    return { header, data, preamble, dropped, asOf, headerLine: hi + 1, log };
  }

  // ---------- profiling ----------
  function profileColumn(name, values) {
    const vals = values.filter(v => !blank(v));
    const n = vals.length || 1;
    const share = fn => vals.filter(fn).length / n;
    const order = detectDateOrder(vals);
    const nums = vals.map(parseMoney).filter(x => x != null);
    const uniq = new Set(vals.map(v => String(v).toLowerCase())).size;
    const p = {
      name, norm: normHeader(name), filled: vals.length, total: values.length,
      unique: uniq, uniqueShare: uniq / n,
      date: share(v => parseDate(v, order.order) != null), dateOrder: order,
      money: share(v => parseMoney(v) != null && /\d/.test(v)),
      moneySym: share(v => /[$]|cad|\d,\d{3}|\.\d{2}\b/i.test(v)),
      int: share(v => parseInt2(v) != null),
      beds: share(v => parseBeds(v) != null),
      email: share(v => EMAIL_RE.test(String(v).trim())),
      phone: share(v => { const p = parsePhone(v); return p && p.ok; }),
      phoneish: share(v => String(v).replace(/\D/g, '').length >= 7 && !/@/.test(v)),
      status: share(v => parseStatus(v) != null),
      nameShare: share(v => looksLikeName(v) && /\s|,/.test(String(v).trim())),
      unit: share(v => String(v).trim().length <= 12 && /\d/.test(v) && !/[$@]/.test(v) && parseDate(v, 'MDY') == null),
      median: median(nums), min: nums.length ? Math.min(...nums) : null, max: nums.length ? Math.max(...nums) : null,
      sample: vals.slice(0, 4),
    };
    p.kind = p.email > .7 ? 'email' : p.date > .7 ? 'date' : p.status > .7 ? 'status' : p.phone > .6 ? 'phone' : p.money > .8 ? (p.moneySym > .3 ? 'money' : 'number') : p.nameShare > .6 && p.uniqueShare > .5 ? 'names' : 'text';
    return p;
  }

  // value-fit score of a profiled column for a field, with reason
  function valueFit(p, f) {
    const pct = x => Math.round(x * 100) + '%';
    switch (f.type) {
      case 'date': return [p.date, `${pct(p.date)} of values read as dates`];
      case 'money': {
        if (p.money < .5 || p.kind === 'date' || p.kind === 'phone') return [p.money * .3, `${pct(p.money)} of values read as amounts`];
        let s = p.money, why = `${pct(p.money)} read as amounts`;
        const md = p.median;
        if (f.key === 'rent' || f.key === 'market_rent') { if (md >= 400 && md <= 12000) { s += .1; why += `, typical ${money(md)}`; } else s *= .5; }
        if (f.key === 'balance') { if (md != null && md < 400) { s += .1; why += ', mostly small or zero'; } else s *= .7; }
        if (f.key === 'deposit') { if (md != null && md >= 200 && md <= 12000) s += .05; }
        if (p.moneySym > .3) s += .05;
        return [Math.min(1, s), why];
      }
      case 'int': { const ok = p.int > .7 && p.median >= 250 && p.median <= 6000; return [ok ? p.int : p.int * .3, ok ? `whole numbers around ${Math.round(p.median)}` : `${pct(p.int)} whole numbers`]; }
      case 'beds': { const ok = p.beds > .7 && p.kind !== 'money'; return [ok ? p.beds : p.beds * .3, `${pct(p.beds)} read as bedroom counts`]; }
      case 'email': return [p.email, `${pct(p.email)} are email addresses`];
      case 'phone': return [Math.max(p.phone, p.phoneish * .85), `${pct(p.phone)} are 10-digit phone numbers`];
      case 'status': return [p.status, `${pct(p.status)} are known status codes`];
      case 'name': return [p.nameShare * (p.uniqueShare > .6 ? 1 : .6), `${pct(p.nameShare)} look like people\u2019s names`];
      case 'unit': return [p.unit * (p.uniqueShare > .8 ? 1 : .55), `short IDs, ${pct(p.uniqueShare)} unique`];
      case 'text': return [p.kind === 'text' && p.uniqueShare < .3 ? .75 : .2, `it holds ${p.unique} distinct value${p.unique > 1 ? 's' : ''}`];
    }
    return [0, ''];
  }

  function suggestMapping(profiles) {
    const cands = [];
    profiles.forEach((p, ci) => {
      FIELDS.forEach(f => {
        let hs = 0, hsyn = '';
        for (const s of f.syn) { const x = headerSim(p.norm, s); if (x > hs) { hs = x; hsyn = s; } }
        const [vs, vwhy] = valueFit(p, f);
        let score = hs >= .5 ? .55 * hs + .45 * vs : Math.min(.58, .25 * hs + .75 * vs * .8);
        if (hs >= .95 && vs < .3) score = Math.min(score, .6);
        const why = [];
        if (hs >= .5) why.push(hs >= .95 ? `header \u201c${p.name}\u201d is a known name for ${f.label.toLowerCase()}` : `header \u201c${p.name}\u201d resembles \u201c${hsyn}\u201d`);
        else why.push(`header doesn\u2019t say; judged on the values`);
        why.push(vwhy);
        cands.push({ ci, field: f.key, score, hs, vs, why });
      });
    });
    cands.sort((a, b) => b.score - a.score);
    const map = new Array(profiles.length).fill(null), used = new Set(), detail = new Array(profiles.length).fill(null);
    for (const c of cands) {
      if (c.score < .38 || map[c.ci] || used.has(c.field)) continue;
      map[c.ci] = c.field; used.add(c.field); detail[c.ci] = c;
    }
    // runner-up per column (for "why not")
    profiles.forEach((p, ci) => {
      const alt = cands.find(c => c.ci === ci && c.field !== map[ci]);
      if (detail[ci]) detail[ci].alt = alt; else detail[ci] = { ci, field: null, score: 0, alt, why: [`no field scored above the bar; best guess ${alt ? F[alt.field].label : 'none'} at ${alt ? Math.round(alt.score * 100) : 0}%`] };
    });
    return { map, detail };
  }

  // ---------- the run ----------
  function run(input, opts = {}) {
    const t0 = Date.now();
    const parsed = typeof input === 'string' ? parseCSV(input) : { rows: input, delim: null };
    const steps = {};
    const table = detectTable(parsed.rows);
    steps.read = { log: [parsed.delim ? `Read the file: ${parsed.rows.length} lines, ${({ ',': 'comma', ';': 'semicolon', '\t': 'tab', '|': 'pipe' })[parsed.delim]} separated.` : `Read the sheet: ${parsed.rows.length} rows.`, ...table.log] };

    const cols = table.header.map((h, j) => table.data.map(r => r.cells[j]));
    const profiles = table.header.map((h, j) => profileColumn(h, cols[j]));
    steps.profile = { profiles, log: profiles.map(p => `\u201c${p.name}\u201d: ${p.filled}/${p.total} filled, reads as ${p.kind}${p.kind === 'date' ? ` (${p.dateOrder.order === 'DMY' ? 'day first' : 'month first'}${p.dateOrder.ambiguous ? ', order unclear' : ''})` : ''}${p.median != null && /money|number/.test(p.kind) ? `, median ${money(p.median)}` : ''}.`) };

    // one date order for the whole file: an unambiguous column settles the ambiguous ones
    const dateCols = profiles.filter(p => p.kind === 'date');
    const settled = dateCols.find(p => !p.dateOrder.ambiguous && p.dateOrder.slash);
    const sug = suggestMapping(profiles);
    const map = opts.mapping ? opts.mapping.slice() : sug.map;
    const detail = sug.detail;
    const isFrench = profiles.filter(p => /[a-z]/.test(p.norm) && FIELDS.some(f => f.syn.slice(-4).some(s => headerSim(p.norm, s) > .9))).length >= 3;
    const province = opts.province || (isFrench ? 'QC' : 'ON');
    const mapped = map.filter(Boolean).length;
    steps.map = { map, detail, isFrench, log: [`Mapped ${mapped} of ${profiles.length} columns to the standard rent roll format.`, ...(isFrench ? ['Headers are in French; matched them against French terms and set the province rules to Quebec.'] : []), ...profiles.map((p, i) => map[i] ? `\u201c${p.name}\u201d \u2192 ${F[map[i]].label} (${Math.round((detail[i]?.field === map[i] ? detail[i].score : 1) * 100)}%).` : `\u201c${p.name}\u201d kept aside as an extra column.`)] };

    const col = k => map.indexOf(k);
    const fileOrder = settled ? settled.dateOrder.order : (isFrench ? 'DMY' : 'MDY');
    const orderFor = k => { const j = col(k); if (j < 0) return fileOrder; const d = profiles[j].dateOrder; return opts.dateOrder?.[k] || (d.ambiguous ? fileOrder : d.order); };
    // how each date column is read, and which column settled it when its own values don't
    const dateOrders = profiles.map((p, j) => {
      if (p.kind !== 'date') return null;
      const d = p.dateOrder, chosen = opts.dateOrder?.[map[j]];
      const settledBy = d.ambiguous && !d.mixed && settled ? settled.name : null;
      return { header: p.name, order: chosen || (d.ambiguous ? fileOrder : d.order), unclear: !chosen && d.ambiguous && !settledBy, settledBy };
    });
    let asOf = opts.asOf || null;
    if (!asOf) for (const p of table.preamble) { const m = p.match(/(?:as of|as at|au|en date du)\s*:?\s*([\w ,./-]+\d{2,4})/i); if (m) { asOf = parseDate(m[1].trim(), fileOrder); if (asOf) break; } }

    // normalise
    let fixes = 0; const fixLog = {}; const bump = (k, n = 1) => { fixes += n; fixLog[k] = (fixLog[k] || 0) + n; };
    const out = table.data.map((r, idx) => {
      const raw = {}, o = { _line: r.line, _row: idx + 1, _issues: [], _extra: {} };
      FIELDS.forEach(f => { const j = col(f.key); raw[f.key] = j >= 0 ? r.cells[j] : ''; const ov = opts.overrides?.[`${r.line}:${f.key}`]; if (ov != null) { raw[f.key] = ov; o._edited = (o._edited || []).concat(f.key); } });
      map.forEach((k, j) => { if (!k) o._extra[table.header[j]] = r.cells[j]; });
      const issue = (sev, field, msg, rule, fix) => o._issues.push({ sev, field, msg, rule, fix: fix ?? null });
      o.property = blank(raw.property) ? null : String(raw.property).trim();
      o.unit = normUnit(raw.unit); if (o.unit && o.unit !== String(raw.unit).trim()) bump('Unit numbers cleaned');
      o.tenant = normName(raw.tenant); if (o.tenant && o.tenant !== String(raw.tenant).trim()) bump('Names put in first-last order and proper case');
      if (!blank(raw.email)) { const e = String(raw.email).trim().toLowerCase(); if (EMAIL_RE.test(e)) { o.email = e; if (e !== String(raw.email).trim()) bump('Emails lower-cased'); } else { o.email = null; issue('warn', 'email', `Email \u201c${raw.email}\u201d isn\u2019t a valid address`, 'email'); } } else o.email = null;
      if (!blank(raw.phone)) { const p = parsePhone(raw.phone); if (p.ok) { o.phone = p.val; if (p.val !== String(raw.phone).trim()) bump('Phone numbers formatted'); } else { o.phone = null; issue('warn', 'phone', `Phone \u201c${raw.phone}\u201d doesn\u2019t have 10 digits`, 'phone'); } } else o.phone = null;
      for (const k of ['lease_start', 'lease_end']) {
        if (blank(raw[k])) { o[k] = null; continue; }
        if (k === 'lease_end' && /month|mtm|m2m|mois/i.test(raw[k])) { o[k] = null; o._mtmText = true; bump('“Month to month” moved out of the date column'); continue; }
        o[k] = parseDate(raw[k], orderFor(k));
        if (!o[k]) issue('warn', k, `${F[k].label} \u201c${raw[k]}\u201d isn\u2019t a real date`, 'date');
        else if (o[k] !== String(raw[k]).trim()) bump('Dates converted to YYYY-MM-DD');
      }
      for (const k of ['rent', 'market_rent', 'deposit', 'balance']) {
        if (blank(raw[k])) { o[k] = null; continue; }
        o[k] = parseMoney(raw[k]);
        if (o[k] == null) { const guess = parseMoney(String(raw[k]).replace(/[oO]/g, '0').replace(/[lI]/g, '1')); issue(k === 'rent' ? 'error' : 'warn', k, `${F[k].label} \u201c${raw[k]}\u201d isn\u2019t an amount${guess != null ? `; looks like a typo for ${money(guess)}` : ''}`, 'money', guess != null ? String(guess) : null); }
        else if (String(o[k]) !== String(raw[k]).trim()) bump('Amounts stripped of $, commas and text');
      }
      o.bedrooms = parseBeds(raw.bedrooms); if (!blank(raw.bedrooms) && o.bedrooms == null) issue('info', 'bedrooms', `Couldn\u2019t read bedrooms from \u201c${raw.bedrooms}\u201d`, 'beds'); else if (o.bedrooms != null && String(o.bedrooms) !== String(raw.bedrooms).trim()) bump('Unit types turned into bedroom counts');
      o.sqft = parseInt2(raw.sqft);
      const st = parseStatus(raw.status);
      o.mtm = !!(st && st.mtm) || !!o._mtmText;
      if (st) { o.status = st.val; if (st.val !== String(raw.status).trim()) bump('Status codes standardised'); }
      else if (!blank(raw.status)) { o.status = null; issue('warn', 'status', `Status \u201c${raw.status}\u201d isn\u2019t a known code`, 'status'); }
      else if (col('status') < 0 || blank(raw.status)) {
        o.status = o.tenant ? 'Occupied' : 'Vacant'; o._inferredStatus = true; bump('Status filled in from tenant name');
      }
      return o;
    });
    steps.clean = { fixes, fixLog, log: Object.entries(fixLog).map(([k, n]) => `${k}: ${n}.`) };
    if (!fixes) steps.clean.log.push('Nothing needed fixing.');

    // validate
    const prov = PROVINCES[province];
    const today = asOf || opts.today || null;
    const occ = o => o.status === 'Occupied' || o.status === 'Notice given';
    const keyOf = o => `${o.property || ''}|${o.unit || ''}`;
    const groups = {};
    out.forEach(o => { if (o.unit) (groups[keyOf(o)] = groups[keyOf(o)] || []).push(o); });
    const rentsByBeds = {};
    out.forEach(o => { if (o.rent > 0 && occ(o)) { const b = o.bedrooms ?? 'all'; (rentsByBeds[b] = rentsByBeds[b] || []).push(o.rent); } });
    const allRents = out.filter(o => o.rent > 0).map(o => o.rent);
    out.forEach(o => {
      const issue = (sev, field, msg, rule, fix) => o._issues.push({ sev, field, msg, rule, fix: fix ?? null });
      if (!o.unit) issue('error', 'unit', 'No unit number, so this row can\u2019t be loaded', 'unit-missing');
      const g = o.unit ? groups[keyOf(o)] : [];
      if (g.length > 1) {
        const act = g.filter(occ);
        if (act.length > 1 && act.includes(o)) issue('error', 'unit', `Unit ${o.unit} has ${act.length} active leases (lines ${act.map(x => x._line).join(', ')})`, 'dup');
        else if (g.indexOf(o) > 0) issue('warn', 'unit', `Unit ${o.unit} appears ${g.length} times (lines ${g.map(x => x._line).join(', ')})`, 'dup');
      }
      if (o.lease_start && o.lease_end && o.lease_end < o.lease_start) issue('error', 'lease_end', `Lease ends (${o.lease_end}) before it starts (${o.lease_start})`, 'dates');
      if (occ(o) && !o.tenant) issue('error', 'tenant', `Marked ${o.status.toLowerCase()} but no tenant is named`, 'occ-no-tenant');
      if (o.status === 'Vacant' && o.tenant) issue('warn', 'status', `Marked vacant but ${o.tenant} is listed as tenant`, 'vac-tenant');
      if (o.status === 'Vacant' && o.balance > 0) issue('info', 'balance', `Vacant unit still carries a ${money(o.balance)} balance (former tenant?)`, 'vac-balance');
      if (occ(o) && (o.rent == null || o.rent === 0) && !o._issues.some(i => i.field === 'rent')) issue('warn', 'rent', 'Occupied but no rent is charged', 'no-rent');
      if (o.rent < 0) issue('error', 'rent', `Monthly rent is negative (${money(o.rent)})`, 'negative', String(-o.rent));
      for (const k of ['deposit', 'market_rent']) if (o[k] < 0) issue('warn', k, `${F[k].label} is negative (${money(o[k])})`, 'negative', String(-o[k]));
      if (o.rent > 0) {
        const ref = median(rentsByBeds[o.bedrooms ?? 'all'] || []) || median(allRents);
        if (ref && (o.rent > ref * 1.9 || o.rent < ref * 0.45)) {
          const g = [o.rent / 10, o.rent * 10, o.rent / 100].find(x => x > ref * .6 && x < ref * 1.6);
          issue(g ? 'error' : 'warn', 'rent', `Rent ${money(o.rent)} is far from the ${o.bedrooms != null ? o.bedrooms + '-bedroom' : 'building'} median of ${money(ref)}${g ? `; likely a typo for ${money(round2(g))}` : ''}`, 'outlier', g ? String(round2(g)) : null);
        }
      }
      if (o.deposit > 0 && o.rent > 0) {
        if (prov.maxDeposit === 0) issue('warn', 'deposit', `${money(o.deposit)} deposit held. ${prov.note} (${prov.cite})`, 'deposit');
        else if (o.deposit > o.rent * prov.maxDeposit + 0.5) issue('warn', 'deposit', `Deposit ${money(o.deposit)} is above ${prov.maxDeposit === 1 ? 'one month\u2019s' : 'half a month\u2019s'} rent of ${money(o.rent)}. ${prov.note} (${prov.cite})`, 'deposit');
      }
      if (o.rent > 0 && o.balance > o.rent) issue('warn', 'balance', `Owes ${money(o.balance)}, more than a month\u2019s rent`, 'arrears');
      if (o.balance < 0) issue('info', 'balance', `Credit of ${money(-o.balance)} on account`, 'credit');
      o._expired = !!(today && occ(o) && ((o.lease_end && o.lease_end < today) || o.mtm));
      if (today && o.status === 'Occupied' && o.lease_start && o.lease_start > today) issue('warn', 'lease_start', `Lease starts ${o.lease_start}, after the ${today} report date, but the unit is marked occupied`, 'future');
      if (o.sqft != null && (o.sqft < 200 || o.sqft > 6000)) issue('warn', 'sqft', `${o.sqft} sq ft looks wrong for an apartment`, 'sqft');
      o._sev = o._issues.some(i => i.sev === 'error') ? 'error' : o._issues.some(i => i.sev === 'warn') ? 'warn' : 'ok';
    });
    const counts = { rows: out.length, ready: out.filter(o => o._sev === 'ok').length, review: out.filter(o => o._sev === 'warn').length, blocked: out.filter(o => o._sev === 'error').length };
    const issues = out.flatMap(o => o._issues.map(i => ({ ...i, line: o._line, unit: o.unit, row: o._row })));
    const byRule = {}; issues.forEach(i => { byRule[i.rule] = (byRule[i.rule] || 0) + 1; });
    const expired = out.filter(o => o._expired).length;
    const insights = [];
    if (expired) insights.push(`${expired} of ${out.filter(occ).length} occupied units are past their lease end and now run month to month. In ${PROVINCES[province].name} the tenancy simply continues, so this isn\u2019t an error, but it\u2019s the renewal list.`);
    const arrears = out.filter(o => o.balance > 0).reduce((s, o) => s + o.balance, 0);
    if (arrears) insights.push(`${money(round2(arrears))} owed across ${out.filter(o => o.balance > 0).length} units.`);
    const vac = out.filter(o => o.status === 'Vacant').length;
    if (out.length) insights.push(`${vac} vacant of ${out.length} (${Math.round(100 * vac / out.length)}% vacancy).`);
    const gap = out.filter(o => o.rent > 0 && o.market_rent > o.rent && occ(o));
    if (gap.length) insights.push(`Rent sits ${money(round2(gap.reduce((s, o) => s + o.market_rent - o.rent, 0)))} a month below market across ${gap.length} occupied units.`);
    steps.check = { issues, byRule, insights, log: [`Checked ${out.length} rows against ${PROVINCES[province].name} rules${today ? `, as of ${today}` : ''}.`, `${counts.blocked} row${counts.blocked === 1 ? '' : 's'} blocked, ${counts.review} to review, ${counts.ready} ready.`] };

    // questions for a person
    const questions = [];
    ['lease_start', 'lease_end'].forEach(k => {
      const j = col(k); if (j < 0) return;
      const d = profiles[j].dateOrder;
      if (d.ambiguous && settled && !d.mixed) { steps.clean.log.push(`Read \u201c${profiles[j].name}\u201d ${fileOrder === 'DMY' ? 'day first' : 'month first'}, the same as \u201c${settled.name}\u201d, whose dates settle it.`); return; }
      if (d.ambiguous && !opts.dateOrder?.[k]) questions.push({ id: 'date-' + k, kind: 'date', field: k, text: d.mixed ? `\u201c${profiles[j].name}\u201d mixes day-first and month-first dates. I read them month first; check the rows I flagged.` : `Every date in \u201c${profiles[j].name}\u201d could be read either way (like 03/04). I read them ${fileOrder === 'DMY' ? 'day first, as Quebec systems usually do' : 'month first, as most Canadian systems do'}.`, options: ['MDY', 'DMY'] });
    });
    profiles.forEach((p, j) => {
      const d = detail[j]; if (!map[j] || !d || d.field !== map[j]) return;
      if (d.score < .62) questions.push({ id: 'map-' + j, kind: 'map', col: j, text: `I mapped \u201c${p.name}\u201d to ${F[map[j]].label} with ${Math.round(d.score * 100)}% confidence because ${d.why[d.why.length - 1]}. Is that right?` });
    });
    if (col('rent') >= 0 && col('market_rent') >= 0) questions.push({ id: 'rent-pick', kind: 'map', col: col('rent'), text: `There are two rent columns. I used \u201c${table.header[col('rent')]}\u201d as the rent the tenant pays and \u201c${table.header[col('market_rent')]}\u201d as market rent.` });
    profiles.forEach((p, j) => { if (!map[j] && p.filled) questions.push({ id: 'extra-' + j, kind: 'extra', col: j, text: `\u201c${p.name}\u201d doesn\u2019t match any standard field. I kept it as an extra column in the export.` }); });
    if (!asOf) questions.push({ id: 'asof', kind: 'info', text: 'The file doesn\u2019t say what date it\u2019s as of, so I checked expiring leases against today.' });
    if (out.some(o => o._inferredStatus)) questions.push({ id: 'status-inferred', kind: 'info', text: `There\u2019s no status column, so I set each unit to occupied when a tenant is named and vacant when not.` });
    const missingReq = FIELDS.filter(f => f.required && col(f.key) < 0);
    missingReq.forEach(f => questions.unshift({ id: 'req-' + f.key, kind: 'map', text: `I couldn\u2019t find a ${f.label.toLowerCase()} column. Pick one below or the rows can\u2019t load.` }));

    // export
    const usedFields = FIELDS.filter(f => col(f.key) >= 0 || (f.key === 'status'));
    const extras = table.header.filter((h, j) => !map[j]);
    // Excel runs text that starts with = + - or @ as a formula. A leading apostrophe keeps it as text; plain numbers and phone numbers are safe.
    const runnable = s => /^\s*[=+\-@\uFF1D\uFF0B\uFF0D\uFF20]/.test(s) && !/^\s*[+-]?[\d\s.,()$%-]*$/.test(s);
    const csvCell = v => { if (v == null) return ''; const s = runnable(String(v)) ? `'${v}` : String(v); return /[",\n;]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
    const head = [...usedFields.map(f => f.key), ...(out.some(o => o.mtm) ? ['month_to_month'] : []), ...extras.map(h => 'extra_' + normHeader(h).replace(/ /g, '_')), 'load_status', 'notes'];
    const toCsv = list => [head.join(',')].concat(list.map(o => [...usedFields.map(f => o[f.key]), ...(out.some(x => x.mtm) ? [o.mtm ? 'yes' : ''] : []), ...extras.map(h => o._extra[h]), ({ ok: 'ready', warn: 'review', error: 'blocked' })[o._sev], o._issues.map(i => i.msg).join(' | ')].map(csvCell).join(','))).join('\n');
    const template = { name: opts.templateName || 'rent-roll-mapping', province, header_line: table.headerLine, date_order: Object.fromEntries(['lease_start', 'lease_end'].filter(k => col(k) >= 0).map(k => [k, orderFor(k)])), columns: Object.fromEntries(table.header.map((h, j) => [h, map[j] || null])) };
    steps.export = { log: [`Wrote ${counts.ready + counts.review} rows in the standard format: ${counts.ready} ready to load, ${counts.review} with notes.${counts.blocked ? ` Kept ${counts.blocked} held-back row${counts.blocked === 1 ? '' : 's'} out, in a separate file.` : ''}`, 'Saved the column mapping as a template so the next export from this client loads in one step.'] };

    const score = out.length ? Math.round(100 * (counts.ready + .6 * counts.review) / out.length) : 0;
    return { insights, table, profiles, dateOrders, map, detail, suggested: sug.map, rows: out, counts, issues, questions, province, asOf, steps, csv: toCsv(out.filter(o => o._sev !== 'error')), heldCsv: toCsv(out.filter(o => o._sev === 'error')), template, score, fields: FIELDS, ms: Date.now() - t0 };
  }

  const api = { FIELDS, PROVINCES, parseCSV, parseDate, parseMoney, parseBeds, parsePhone, parseStatus, normName, normUnit, detectTable, profileColumn, suggestMapping, run, headerSim, normHeader };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.Onboard = api;
})(typeof self !== 'undefined' ? self : this);
