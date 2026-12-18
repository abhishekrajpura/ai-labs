const fs=require('fs');
const t=fs.readFileSync('template.html','utf8');
const eng=fs.readFileSync('engine.js','utf8');
const s=JSON.stringify(require('./samples.json')).replace(/</g,'\\u003c');
if(/<\/script/i.test(eng)) throw new Error('script tag in engine');
const out=t.replace('/*ENGINE*/',()=>eng).replace('/*SAMPLES*/',()=>s).replace('/*THEME*/',()=>fs.readFileSync('../../shared/theme.css','utf8')).replace('/*BRIDGE*/',()=>fs.readFileSync('../../shared/claude-bridge.js','utf8')).replace('/*FOCUS*/',()=>fs.readFileSync('../../shared/keep-focus.js','utf8'));
fs.writeFileSync('index.html',out);console.log('ok',out.length);
