const fs=require('fs');let t=fs.readFileSync('template.html','utf8');
const base=fs.readFileSync('part_base.css','utf8');
const js=f=>{const s=fs.readFileSync(f,'utf8').replace(/</g,'\\u003c');return s;};
const d=fs.readFileSync('docs.js','utf8'),q=fs.readFileSync('qa.js','utf8');
if(/<\/script/i.test(d+q))throw new Error('script tag in js');
t=t.replace('/*BASE*/',()=>base).replace('/*DOCS*/',()=>d).replace('/*QA*/',()=>q).replace('/*THEME*/',()=>fs.readFileSync('../../shared/theme.css','utf8')).replace('/*BRIDGE*/',()=>fs.readFileSync('../../shared/claude-bridge.js','utf8')).replace('/*FOCUS*/',()=>fs.readFileSync('../../shared/keep-focus.js','utf8'));
fs.writeFileSync('index.html',t);console.log('ok',t.length);
