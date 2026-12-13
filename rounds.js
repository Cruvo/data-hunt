// Final task: rounds of tap-an-answer questions (multiple choice, true/false,
// higher/lower, who am I). Each round holds a pool of questions; every phone gets
// one question per round, picked at random and kept.
//
// Because each phone can get a different set of questions, the reward is encrypted
// once per possible combination ("locks"), each with that combination's answers.
(function () {
  'use strict';
  const { normalize, randInt } = DH;
  const MAX_COMBOS = 400;

  // Organiser text for one round -> { questions, answers }.
  //   Question on the first line; lines starting with > are clues;
  //   every other line is an option, with * before the correct one.
  //   Leave a blank line between alternative questions.
  function parseRound(text) {
    const blocks = text.split(/\n\s*\n/).map((b) => b.split('\n').map((s) => s.trim()).filter(Boolean)).filter((b) => b.length);
    if (!blocks.length) throw new Error('add at least one question');
    const questions = [], answers = [];
    blocks.forEach((b, i) => {
      const clues = b.slice(1).filter((l) => l.startsWith('>')).map((l) => l.slice(1).trim());
      const opts = b.slice(1).filter((l) => !l.startsWith('>'));
      const marked = opts.filter((o) => o.startsWith('*'));
      if (opts.length < 2) throw new Error(`question ${i + 1} needs at least 2 options`);
      if (marked.length !== 1) throw new Error(`question ${i + 1}: mark exactly one option with *`);
      const clean = opts.map((o) => o.replace(/^\*\s*/, ''));
      if (new Set(clean.map(normalize)).size !== clean.length) throw new Error(`question ${i + 1} has duplicate options`);
      const q = { q: b[0], options: clean };
      if (clues.length) q.clues = clues;
      questions.push(q);
      answers.push(normalize(marked[0].replace(/^\*\s*/, '')));
    });
    return { questions, answers };
  }

  // Combination number for one pick per round (mixed radix).
  function comboIndex(picks, sizes) {
    let idx = 0, mul = 1;
    picks.forEach((p, i) => { idx += p * mul; mul *= sizes[i]; });
    return idx;
  }

  function comboPicks(index, sizes) {
    return sizes.map((s) => { const p = index % s; index = Math.floor(index / s); return p; });
  }

  const comboCount = (sizes) => sizes.reduce((a, b) => a * b, 1);

  // Per-phone question choice, kept in the browser like the puzzle choice.
  const PICK_KEY = 'dh-trivia-pick';
  function pickQuestions(entry) {
    const sizes = entry.rounds.map((r) => r.questions.length);
    let map = {};
    try { map = JSON.parse(localStorage.getItem(PICK_KEY) || '{}') || {}; } catch (e) { map = {}; }
    let picks = map[entry.id];
    if (!Array.isArray(picks) || picks.length !== sizes.length || picks.some((p, i) => !(p >= 0 && p < sizes[i]))) {
      picks = sizes.map((s) => randInt(s));
      map[entry.id] = picks;
      try { localStorage.setItem(PICK_KEY, JSON.stringify(map)); } catch (e) { /* private mode */ }
    }
    return picks;
  }

  DH.trivia = {
    MAX_COMBOS,
    parseRound,
    comboIndex,
    comboPicks,
    comboCount,
    pickQuestions,
    help: 'One question per block. First line: the question. Lines starting with > are clues (for "Who am I?"). Other lines are options, with * before the correct one.\nAdd more blocks (blank line between) to give different players different questions.\n\nWho has won more Champions League titles?\nAC Milan\n*Real Madrid\n\nWho am I?\n> I am from Argentina.\n> I won the 2022 World Cup.\n*Lionel Messi\nNeymar',
  };
})();
