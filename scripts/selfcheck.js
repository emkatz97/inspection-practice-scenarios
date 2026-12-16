'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const root = path.join(__dirname, '..');
const source = fs.readFileSync(path.join(root,'scenarios.md'),'utf8');
const generated = fs.readFileSync(path.join(root,'data/scenarios-data.js'),'utf8');
const vm = require('node:vm');
const context = {globalThis:{}};
vm.runInNewContext(generated, context);
const data = context.globalThis.QUIZ_DATA;
const logic = require('../quiz-logic.js');
const sections = ['Setup','What you observe',"Interviewer's question",'Strong answer outline','Common weak answers','Follow-up grilling questions'];
function normalizeLead(text) { if(/^\s*I\s+(?:would|will)\s+not\s+/i.test(text)) return text.replace(/^\s*I\s+(?:would|will)\s+not\s+/i,'Do not ').replace(/^./,x=>x.toUpperCase()); return text.replace(/^\s*(?:I\s+(?:would|will|should|can|could|might|must|need to)|I['’](?:d|ll|m))\s+/i,'').replace(/^./,x=>x.toUpperCase()); }
const weakOpeningRewrites = new Map([
  ['The previous lot passed, so this one is probably fine', 'Treat this lot as probably fine because the previous lot passed'],
  ['The crew can roll harder until it passes', 'Let the crew roll harder until it passes'],
  ['It is close enough; the next lift will lock it in', 'Assume it is close enough; the next lift will lock it in'],
  ['The engineer can decide later, so I’ll sign the release', 'Sign the release and let the engineer decide later'],
  ['No cracks means the weld is good', 'Accept the weld because no cracks means it is good'],
  ['The grade is right, so I’d use the bars', 'Use the bars because the grade is right'],
  ['The supplier says it is a typo, so that is enough', 'Accept the supplier’s typo explanation as enough'],
  ['The result passed, so it is still usable', 'Keep using the gauge because the result passed'],
  ['Only the October 8 test matters', 'Consider only the October 8 test'],
  ['The summary says passing, so there is no issue', 'Assume there is no issue because the summary says passing'],
  ['The supplier promised to replace them, so I’d release this lot', 'Release this lot because the supplier promised to replace them']
]);
// Count opening verbs after an optional adverb. This fixed vocabulary documents the action-opening rule for this choice set.
function actionOpening(text) {
  return /^(?:(?:immediately|calmly|just)\s+)?(?:accept|add|average|assume|change|consider|delete|do|edit|grind|hold|identify|immediately|let|measure|move|open|order|place|recreate|release|rerun|sign|sort|state|stop|tell|treat|use|wait|keep)\b/i.test(text);
}
assert.equal(data.length,10,'expected 10 parsed scenarios');
for (const item of data) {
  for (const field of ['setup','observations','question','strong']) assert.ok(item[field].trim(),`${item.id} ${field} non-empty`);
  assert.equal(item.weak.length,3,`${item.id} three weak answers`);
  assert.equal(item.followups.length,2,`${item.id} two follow-ups`);
  assert.equal(item.choices.length,4,`${item.id} four choices`);
  assert.equal(item.choices.filter(x=>x.correct).length,1,`${item.id} one correct choice`);
  const terminalPunctuation=item.choices.map(x=>x.text.endsWith('.')?'.':'');
  assert.ok(terminalPunctuation.every(mark=>mark===terminalPunctuation[0]),`${item.id} choices have consistent terminal periods`);
  const correct=item.choices.find(x=>x.correct).text;
  assert.ok(normalizeLead(item.strong).startsWith(correct),`${item.id} correct choice is copied from the normalized strong answer opening`);
  assert.ok(!/^\s*I\s+(?:would|will|should|can|could|might|must)|^\s*I['’](?:d|ll|m)\b/i.test(correct),`${item.id} no first-person lead-in`);
  for(const choice of item.choices) assert.ok(!/^\s*I\s+(?:would|will|should|can|could|might|must)|^\s*I['’](?:d|ll|m)\b/i.test(choice.text),`${item.id} no choice starts with a first-person lead-in`);
  assert.ok(!/(?:\b(?:and|or|but|to|of|the|with|for|in|on|over|a|an|at|by|from|under|my|our|its|identified|affected|assigned)|[,;])$/i.test(correct),`${item.id} correct choice ends cleanly`);
  const wrongLengths=item.choices.filter(x=>!x.correct).map(x=>x.text.length).sort((a,b)=>a-b);
  assert.ok(correct.length<=1.3*wrongLengths[1],`${item.id} correct choice is at most 1.3 times median wrong-choice length`);
  for(const weak of item.weak) {
    const normalized=normalizeLead(weak.text).replace(/\.$/,'');
    assert.ok(item.choices.some(x=>!x.correct&&x.text===(weakOpeningRewrites.get(normalized)||normalized)),`${item.id} choice matches normalized source weak answer or documented opening rewrite`);
  }
}
const correctActions=data.flatMap(item=>item.choices.filter(x=>x.correct)).filter(x=>actionOpening(x.text)).length;
const wrongChoices=data.flatMap(item=>item.choices.filter(x=>!x.correct));
const wrongActions=wrongChoices.filter(x=>actionOpening(x.text)).length;
const correctPct=100*correctActions/data.length, wrongPct=100*wrongActions/wrongChoices.length;
assert.ok(Math.abs(correctPct-wrongPct)<=15,`action-opening gap at most 15 points (correct ${correctActions}/${data.length}=${correctPct.toFixed(1)}%, wrong ${wrongActions}/${wrongChoices.length}=${wrongPct.toFixed(1)}%)`);
const sourceScenarios=[...source.matchAll(/^## Scenario (\d+) — (.+)$/gm)];
for (let i=0;i<sourceScenarios.length;i++) {
  const m=sourceScenarios[i], start=m.index+m[0].length;
  const end=i+1<sourceScenarios.length?sourceScenarios[i+1].index:source.indexOf('## Standards named',start);
  const body=source.slice(start,end), item=data[i];
  assert.equal(item.number,Number(m[1])); assert.equal(item.title,m[2]);
  const parsed={};
  for(let j=0;j<sections.length;j++) {
    const marker=`### ${sections[j]}\n`, at=body.indexOf(marker);
    assert.ok(at>=0,`scenario ${m[1]} source section ${sections[j]}`);
    const from=at+marker.length, next=body.indexOf('\n### ',from);
    parsed[sections[j]]=body.slice(from,next<0?body.length:next).trim();
    assert.ok(parsed[sections[j]],`scenario ${m[1]} non-empty source section ${sections[j]}`);
  }
  assert.equal(item.setup,parsed.Setup); assert.equal(item.observations,parsed['What you observe']);
  assert.equal(item.question,parsed["Interviewer's question"]); assert.equal(item.strong,parsed['Strong answer outline']);
  const correct=item.choices.find(x=>x.correct).text;
  assert.ok(normalizeLead(parsed['Strong answer outline']).startsWith(correct),`scenario ${m[1]} correct choice is a faithful normalized leading excerpt`);
  const weak=[...parsed['Common weak answers'].matchAll(/^- “(.+?)” Weak because (.+)$/gm)];
  assert.equal(weak.length,3);
  for(const w of weak) {
    const normalized=normalizeLead(w[1]).replace(/\.$/,'');
    assert.ok(item.choices.some(x=>!x.correct&&x.text===(weakOpeningRewrites.get(normalized)||normalized)),`scenario ${m[1]} distractor matches normalized source or documented opening rewrite`);
  }
  const questions=[...parsed['Follow-up grilling questions'].matchAll(/^\d+\. (.+)$/gm)].map(x=>x[1]);
  assert.deepEqual(Array.from(item.followups),questions);
}
let state=logic.fresh(data);
assert.equal(logic.score(state),0);
state=logic.answer(state,'scenario-1',true); state=logic.answer(state,'scenario-2',false);
assert.equal(logic.score(state),1); assert.deepEqual(Array.from(logic.missed(state)),['scenario-2']);
const shuffled=logic.shuffleRun(state,()=>0.37);
assert.equal(shuffled.order.length,10); assert.equal(new Set(shuffled.order).size,10); assert.deepEqual([...shuffled.order].sort(),[...state.order].sort());
const review=logic.review(state); assert.deepEqual(Array.from(review.order),['scenario-2']); assert.equal(review.mode,'missed');
const shuffledReview=logic.shuffleRun(review,()=>0.37);
assert.equal(shuffledReview.mode,'all'); assert.equal(shuffledReview.order.length,10);
assert.deepEqual([...shuffledReview.order].sort(),[...data.map(x=>x.id)].sort());
assert.equal(shuffledReview.statuses['scenario-1'],'got-it'); assert.equal(shuffledReview.statuses['scenario-2'],'missed');
assert.equal(review.reviewAnswered.length,0); assert.equal(review.statuses['scenario-2'],'missed');
const reviewedWrong=logic.answer(review,'scenario-2',false); assert.equal(reviewedWrong.statuses['scenario-2'],'missed'); assert.deepEqual(Array.from(reviewedWrong.reviewAnswered),['scenario-2']);
const reviewReload=logic.merge(JSON.parse(JSON.stringify(reviewedWrong)),data);
assert.deepEqual(Array.from(reviewReload.reviewAnswered),['scenario-2']); assert.deepEqual(Array.from(reviewReload.order),['scenario-2']);
const reviewed=logic.answer({...review,reviewAnswered:[]},'scenario-2',true); assert.equal(reviewed.statuses['scenario-2'],'got-it');
assert.deepEqual(Array.from(logic.review(reviewed).order),[],'correctly reviewed scenario leaves the missed list');
const restarted=logic.restart(data); assert.deepEqual(Array.from(restarted.order),Array.from(data, x=>x.id)); assert.equal(logic.score(restarted),0); assert.equal(restarted.mode,'all');
const merged=logic.merge({statuses:{'scenario-1':'got-it','scenario-2':'missed','removed-id':'missed'},order:['scenario-2','scenario-2','removed-id'],position:1,shuffled:true,mode:'missed'},data);
assert.equal(merged.statuses['scenario-1'],'got-it'); assert.equal(merged.statuses['scenario-3'],'unanswered'); assert.deepEqual(Array.from(merged.order),['scenario-2']); assert.equal(merged.shuffled,true); assert.equal(merged.mode,'missed');
assert.equal(typeof context.globalThis.QUIZ_DATA,'object','generated script loads in a plain VM context');
const files=['index.html','quiz.js','quiz.css','quiz-logic.js','data/scenarios-data.js','scripts/build-data.js','scripts/selfcheck.js'];
const combined=files.map(f=>fs.readFileSync(path.join(root,f),'utf8')).join('\n');
const forbidden=[['http',':','//'].join(''),['https',':','//'].join(''),['fetch','('].join(''),['XML','Http','Request'].join(''),['import','('].join('')];
for(const text of forbidden) assert.ok(!combined.includes(text),`no forbidden network token ${text}`);
const html=fs.readFileSync(path.join(root,'index.html'),'utf8');
assert.match(html,/<meta name="viewport"/i);
assert.doesNotMatch(html,/(?:src|href)=["'](?:https?:)?\/\//i,'no external resource references');
assert.match(html,/<script defer src="data\/scenarios-data\.js"><\/script>/);
console.log('PASS: 10 scenarios, required source sections, choices and follow-ups');
console.log('PASS: score, missed list, shuffle permutation, restart, review and saved-state merge');
console.log('PASS: generated data loads as a plain script; no network tokens or external resources');
console.log(`PASS: action-verb openings balanced (correct ${correctActions}/${data.length}=${correctPct.toFixed(1)}%, wrong ${wrongActions}/${wrongChoices.length}=${wrongPct.toFixed(1)}%, gap ${Math.abs(correctPct-wrongPct).toFixed(1)} points)`);
