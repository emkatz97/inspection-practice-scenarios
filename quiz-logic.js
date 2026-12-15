(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root) root.QuizLogic = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';
  function shuffle(items, random = Math.random) {
    const a = items.slice();
    for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
    return a;
  }
  function fresh(data) { return {statuses:Object.fromEntries(data.map(x => [x.id, 'unanswered'])), order:data.map(x => x.id), position:0, shuffled:false, mode:'all', reviewAnswered:[]}; }
  function merge(saved, data) {
    const state = fresh(data);
    if (!saved || typeof saved !== 'object') return state;
    for (const x of data) if (['unanswered','got-it','missed'].includes(saved.statuses?.[x.id])) state.statuses[x.id] = saved.statuses[x.id];
    const ids = new Set(data.map(x => x.id));
    const savedOrder = Array.isArray(saved.order) ? saved.order.filter((id, i, a) => ids.has(id) && a.indexOf(id) === i) : [];
    state.mode = saved.mode === 'missed' ? 'missed' : 'all';
    state.order = state.mode === 'missed' ? savedOrder : [...savedOrder, ...data.map(x => x.id).filter(id => !savedOrder.includes(id))];
    if (state.mode === 'missed') state.order = state.order.filter(id => state.statuses[id] === 'missed' || (Array.isArray(saved.reviewAnswered) && saved.reviewAnswered.includes(id)));
    state.position = Math.max(0, Math.min(Number.isInteger(saved.position) ? saved.position : 0, state.order.length - 1));
    state.shuffled = saved.shuffled === true;
    state.reviewAnswered = state.mode === 'missed' && Array.isArray(saved.reviewAnswered) ? saved.reviewAnswered.filter(id => state.order.includes(id)) : [];
    return state;
  }
  function score(state) { return Object.values(state.statuses).filter(x => x === 'got-it').length; }
  function missed(state) { return Object.keys(state.statuses).filter(id => state.statuses[id] === 'missed'); }
  function restart(data) { return fresh(data); }
  function review(state) { const ids = missed(state); return {...state, order:ids, position:0, mode:'missed', reviewAnswered:[]}; }
  function answer(state, id, correct) { return {...state, statuses:{...state.statuses, [id]:correct?'got-it':'missed'}, reviewAnswered:state.mode==='missed'?[...new Set([...(state.reviewAnswered||[]),id])]:state.reviewAnswered}; }
  function shuffleRun(state, random) {
    const order = state.mode === 'missed' ? Object.keys(state.statuses) : state.order;
    return {...state, order:shuffle(order, random), position:0, shuffled:true, mode:'all', reviewAnswered:[]};
  }
  return {shuffle, fresh, merge, score, missed, restart, review, answer, shuffleRun};
});
