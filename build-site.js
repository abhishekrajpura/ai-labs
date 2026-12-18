// Writes the three pages for the website: node build-site.js <website folder>
// On the website there is no Claude, so the links stay on the site and the note says the page runs without an AI model.
const fs = require('fs'), path = require('path');
const site = process.argv[2];
if (!site || !fs.existsSync(path.join(site, 'public'))) throw new Error('Add the website folder, the one that holds "public".');
const HOME = 'https://abhishek1011.lovable.app';
const PAGES = { 'lease-agent': 'leasing-agent-test', 'rent-agent': 'rent-roll-agent', 'document-agent': 'condo-document-agent' };
const NOTE = 'On this website the page runs without an AI model: fixed steps and rules, in your browser.';
const out = path.join(site, 'public', 'labs');
fs.mkdirSync(out, { recursive: true });
for (const [folder, name] of Object.entries(PAGES)) {
  let t = fs.readFileSync(path.join(__dirname, 'agents', folder, 'index.html'), 'utf8');
  t = t.split(`href="${HOME}/labs/`).join('href="/labs/').split(`href="${HOME}/#lab"`).join('href="/#lab"').split(`href="${HOME}"`).join('href="/#lab"');
  t = t.replace(/return 'Claude isn’t connected on this copy of the page\.[^']*'/, () => `return '${NOTE}'`);
  t = t.replace('<i></i>Runs on Claude<', '<i></i>Runs in your browser<').replace('<i></i>Synthetic data only<', '<i></i>Made-up samples<');
  const title = t.match(/<title>(.*?)<\/title>/)[1], about = t.match(/name="description" content="(.*?)"/)[1], url = `${HOME}/labs/${name}.html`;
  t = t.replace(/<title>.*?<\/title>/, `<title>${title} · AI Agent PropTech Labs</title>\n<link rel="canonical" href="${url}">\n<meta property="og:title" content="${title} · AI Agent PropTech Labs">\n<meta property="og:description" content="${about}">\n<meta property="og:url" content="${url}">\n<meta property="og:image" content="${HOME}/og-image.jpg">`);
  if (t.includes('claude.ai/artifact') || /<a [^>]*href="https:\/\/abhishek1011/.test(t) || !t.includes(NOTE)) throw new Error(`${folder}: a link or note wasn't changed for the website.`);
  fs.writeFileSync(path.join(out, `${name}.html`), t);
  console.log(`public/labs/${name}.html`, t.length);
}
