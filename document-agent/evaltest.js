const {DOCS,EVAL:E0,HELDOUT}=require('./docs.js');const Q=require('./qa.js');
const ix=Q.buildIndex(DOCS);const EVAL=process.argv[2]==='h'?HELDOUT:E0;const ev=Q.evaluate(ix,EVAL);
ev.forEach(e=>console.log(e.outcome.padEnd(8),String(e.rank).padEnd(4),e.score.toFixed(2).padStart(6),e.cov.toFixed(2),e.q,'->',e.got?e.got.doc+':'+e.got.page:'-',e.expect?'(want '+e.expect.doc+':'+e.expect.page+')':''));
const c=k=>ev.filter(e=>e.outcome===k).length;console.log({right:c('right'),wrong:c('wrong'),missed:c('missed'),refused:c('refused')});
for(const q of ['Can I have a dog?','Is Airbnb allowed?','Who pays the insurance deductible if my dishwasher leaks?','How much are condo fees going up in 2027?']){const a=Q.answer(ix,q);console.log('\n',q,a.status,(a.quotes||[]).map(x=>`[${x.doc} p${x.page}] ${x.quote} ${Q.verifyQuote(ix,x.doc,x.page,x.quote)}`).join('\n  '));}
