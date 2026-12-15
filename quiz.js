(function () {
  'use strict';
  const data = window.QUIZ_DATA;
  const Logic = window.QuizLogic;
  const key = 'inspection-practice-quiz-v1';
  let canSave = true;
  let state;
  try { state = Logic.merge(JSON.parse(localStorage.getItem(key)), data); }
  catch (_) { canSave = false; state = Logic.fresh(data); }
  const $ = id => document.getElementById(id);
  const quiz = $('quiz');
  function save() { if (!canSave) return; try { localStorage.setItem(key, JSON.stringify(state)); } catch (_) { canSave = false; } }
  function element(tag, cls, value) { const e=document.createElement(tag); if(cls)e.className=cls; if(value!==undefined)e.textContent=value; return e; }
  function paragraph(parent, label, content) { parent.append(element('p','section-label',label)); parent.append(element('p','prose',content)); }
  function current() { return data.find(x => x.id === state.order[state.position]); }
  function render() {
    const answered = Object.values(state.statuses).filter(x=>x!=='unanswered').length;
    $('score').textContent = String(Logic.score(state));
    const runAnswered = state.mode==='missed' ? (state.reviewAnswered||[]).length : answered;
    $('progress').textContent = `${runAnswered} / ${state.order.length}`;
    const progress = $('progress-fill'); progress.style.width = `${state.order.length ? (runAnswered/state.order.length)*100 : 0}%`;
    document.querySelector('[role="progressbar"]').setAttribute('aria-valuenow',String(runAnswered));
    $('previous').disabled = state.position <= 0;
    $('next').disabled = state.position >= state.order.length-1;
    $('position-label').textContent = state.order.length ? `${state.position+1} of ${state.order.length}${state.mode==='missed'?' · review':''}` : 'No scenarios';
    const item=current(); quiz.replaceChildren();
    if (!item) { quiz.append(element('div','empty','There are no missed scenarios to review. Your full history is still saved.')); $('notice').textContent=''; return; }
    const card=element('article','card');
    card.append(element('div','kicker',`Scenario ${item.number} · ${item.title}`));
    card.append(element('h2','',item.title));
    paragraph(card,'Setup',item.setup); paragraph(card,'What you observe',item.observations);
    card.append(element('p','question',item.question));
    const status=state.statuses[item.id];
    const answeredInRun=state.mode==='missed'?(state.reviewAnswered||[]).includes(item.id):status!=='unanswered';
    const choices=element('div','choices');
    const display=Logic.shuffle(item.choices, seeded(`${item.id}-${state.shuffled ? state.order.join(',') : 'base'}`));
    for (const choice of display) {
      const b=element('button','choice',choice.text); b.type='button'; b.disabled=answeredInRun;
      if(answeredInRun&&choice.correct)b.classList.add('correct-answer');
      if(answeredInRun&&choice.correct&&status==='got-it')b.classList.add('selected-correct');
      if(answeredInRun&&status==='missed'&&choice.correct===false&&state.lastChoice===item.id+choice.text)b.classList.add('selected-wrong');
      b.addEventListener('click',()=>{state=Logic.answer(state,item.id,choice.correct);state.lastChoice=choice.correct?'':item.id+choice.text;save();render();}); choices.append(b);
    }
    card.append(choices);
    const reveal=element('button','reveal','Reveal answer'); reveal.type='button'; reveal.disabled=answeredInRun;
    reveal.addEventListener('click',()=>{state=Logic.answer(state,item.id,false);state.lastChoice='';save();render();}); card.append(reveal);
    if(answeredInRun) {
      card.append(element('p',`result ${status==='got-it'?'good':'missed'}`,status==='got-it'?'Correct — marked got it.':'Missed — review the strong answer below.'));
      const exp=element('section','explanation'); exp.setAttribute('aria-label','Answer explanation');
      exp.append(element('h3','','Strong answer outline')); exp.append(element('p','prose',item.strong));
      exp.append(element('h3','','Common weak answers')); const ul=element('ul','weak-list');
      for(const w of item.weak){const li=element('li','');li.append(document.createTextNode(`“${w.text}” Weak because ${w.reason}`));ul.append(li);} exp.append(ul);
      exp.append(element('h3','','Follow-up grilling questions')); const ol=element('ol','followups'); for(const q of item.followups)ol.append(element('li','',q)); exp.append(ol); card.append(exp);
    }
    quiz.append(card); $('notice').textContent=canSave?'Progress saves on this device.':'Progress is session-only because local storage is unavailable.';
  }
  function seeded(seed){let n=2166136261;for(let i=0;i<seed.length;i++)n=Math.imul(n^seed.charCodeAt(i),16777619);return()=>{n+=0x6D2B79F5;let t=n;t=Math.imul(t^(t>>>15),t|1);t^=t+Math.imul(t^(t>>>7),t|61);return((t^(t>>>14))>>>0)/4294967296;};}
  $('previous').addEventListener('click',()=>{state.position--;save();render();});
  $('next').addEventListener('click',()=>{state.position++;save();render();});
  $('shuffle').addEventListener('click',()=>{state=Logic.shuffleRun(state);save();render();});
  $('restart').addEventListener('click',()=>{state=Logic.restart(data);save();render();});
  $('review').addEventListener('click',()=>{state=Logic.review(state);save();render();});
  render();
})();
