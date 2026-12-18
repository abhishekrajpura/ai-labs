const E=require('./engine.js'); const S=require('./samples.json');
for (const s of S){ const r=E.run(s.text,{today:'2026-12-17'});
 console.log('\n=====',s.name, r.ms+'ms','prov',r.province,'asOf',r.asOf,'score',r.score, r.counts);
 for (const k of ['read','profile','map','clean','check','export']) console.log(k.toUpperCase(), r.steps[k].log.join('\n   '));
 console.log('QUESTIONS'); r.questions.forEach(q=>console.log(' -',q.text));
 console.log('ISSUES'); r.issues.forEach(i=>console.log(` ${i.sev} L${i.line} u${i.unit}: ${i.msg}`));
 console.log(r.csv.split('\n').slice(0,4).join('\n'));
}
