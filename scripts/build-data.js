'use strict';
const fs = require('node:fs');
const path = require('node:path');
const root = path.join(__dirname, '..');
const source = fs.readFileSync(path.join(root, 'scenarios.md'), 'utf8');
const heading = /^## Scenario (\d+) — (.+)$/gm;
const matches = [...source.matchAll(heading)];
const sections = ['Setup', 'What you observe', "Interviewer's question", 'Strong answer outline', 'Common weak answers', 'Follow-up grilling questions'];
if (matches.length !== 10) throw new Error(`Expected 10 scenarios; found ${matches.length}`);
function sectionMap(body, id) {
  const lines = body.split(/\r?\n/), out = {};
  let current = null;
  for (const line of lines) {
    const h = line.match(/^### (.+)$/);
    if (h) { current = h[1]; if (sections.includes(current)) out[current] = []; continue; }
    if (current && sections.includes(current)) out[current].push(line);
  }
  for (const name of sections) {
    if (!out[name]) throw new Error(`Scenario ${id} missing required section: ${name}`);
    out[name] = out[name].join('\n').trim();
    if (!out[name]) throw new Error(`Scenario ${id} has empty section: ${name}`);
  }
  return out;
}
function removeLeadIn(text) {
  if (/^\s*I\s+(?:would|will)\s+not\s+/i.test(text)) return text.replace(/^\s*I\s+(?:would|will)\s+not\s+/i, 'Do not ').replace(/^./, x => x.toUpperCase());
  const stripped = text.replace(/^\s*(?:I\s+(?:would|will|should|can|could|might|must|need to)|I['’](?:d|ll|m))\s+/i, '');
  return stripped ? stripped[0].toLocaleUpperCase() + stripped.slice(1) : stripped;
}
// Opening-only rewrites of source weak answers to balance action-led choices.
// Keys are normalized source text (lead-in removed and trailing period omitted).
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
function phraseCandidates(text) {
  return [...text.matchAll(/,|;|\s+(?:and|but|or|then|so)\s+/gi)].map(x => text.slice(0,x.index).replace(/[\s,;:.]+$/,'').trim())
    .filter(x => x.length >= 18 && !/(?:\b(?:and|or|but|to|of|the|with|for|in|on|a|an|at|by|from|under)|[,;])$/i.test(x));
}
function correctChoice(strong, id, weak) {
  const firstSentence = strong.match(/^.*?\.(?=\s+[A-Z]|$)/s)?.[0];
  if (!firstSentence) throw new Error(`Scenario ${id} strong answer has no first sentence`);
  const action = removeLeadIn(firstSentence.replace(/\.$/, '').trim());
  const candidates = phraseCandidates(action);
  const weakLengths = weak.map(x => removeLeadIn(x.text).replace(/\.$/, '').length).sort((a,b) => a-b);
  const limit = Math.floor(1.3 * weakLengths[1]);
  const suitable = candidates.filter(x => x.length <= limit).sort((a,b) => b.length-a.length);
  if (suitable.length) return suitable[0];
  let wordCut = action.slice(0, limit).replace(/\s+\S*$/, '').trim();
  while (/(?:\b(?:and|or|but|to|of|the|with|for|in|on|a|an|at|by|from|under|over|my|our|its|identified|affected|assigned)|[,;])$/i.test(wordCut)) {
    wordCut = wordCut.replace(/\s+\S+$/, '').trim();
  }
  return wordCut || candidates.sort((a,b) => a.length-b.length)[0] || action;
}
const data = matches.map((m, i) => {
  const start = m.index + m[0].length;
  const end = i + 1 < matches.length ? matches[i + 1].index : source.indexOf('## Standards named', start);
  const id = Number(m[1]);
  if (id !== i + 1) throw new Error(`Unexpected scenario number ${id}`);
  const s = sectionMap(source.slice(start, end), id);
  const strong = s['Strong answer outline'];
  const weak = [...s['Common weak answers'].matchAll(/^- “(.+?)” Weak because (.+)$/gm)].map(x => ({text:x[1], reason:x[2]}));
  if (weak.length !== 3) throw new Error(`Scenario ${id} must have exactly three quoted weak answers; found ${weak.length}`);
  const sentence = correctChoice(strong, id, weak);
  const followups = [...s['Follow-up grilling questions'].matchAll(/^\d+\. (.+)$/gm)].map(x => x[1]);
  if (followups.length !== 2) throw new Error(`Scenario ${id} must have exactly two follow-up questions`);
  const choices = [{text: sentence, correct:true}, ...weak.map(x => {
    const normalized = removeLeadIn(x.text).replace(/\.$/, '');
    return {text:weakOpeningRewrites.get(normalized) || normalized, correct:false};
  })];
  return {id:`scenario-${id}`, number:id, title:m[2], setup:s.Setup, observations:s['What you observe'], question:s["Interviewer's question"], strong, weak, followups, choices};
});
const output = `/* Generated by scripts/build-data.js from scenarios.md. */\n(function (root) {\n  root.QUIZ_DATA = ${JSON.stringify(data, null, 2)};\n})(typeof window !== 'undefined' ? window : globalThis);\n`;
fs.writeFileSync(path.join(root, 'data', 'scenarios-data.js'), output);
console.log(`Generated data/scenarios-data.js from ${data.length} scenarios.`);
