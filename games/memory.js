// Penalty memory: watch where the keeper dives, then shoot at the same spots in order.
// Each round adds one more dive.
(function () {
  'use strict';
  const { h, randInt } = DH;
  const ROUNDS = { easy: 5, medium: 7, hard: 9 };
  const ZONES = ['Top left', 'Top middle', 'Top right', 'Bottom left', 'Bottom middle', 'Bottom right'];
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));

  DH.games.memory = {
    name: 'Penalty memory',
    how: 'Watch where the keeper dives, then tap the same spots in the same order. Each round adds one more dive. Survive every round to score.',
    generate(diff) {
      const rounds = ROUNDS[diff] || ROUNDS.medium;
      const seq = [];
      while (seq.length < rounds) {
        const z = randInt(6);
        if (z !== seq[seq.length - 1]) seq.push(z);
      }
      return { rounds, seq };
    },
    mount(root, level, api) {
      const seq = level.seq;
      let round = 1, pos = 0, accepting = false, alive = true;
      const zones = ZONES.map((name, i) => h('button', { class: 'zone', type: 'button', 'aria-label': name, onclick: () => tap(i) }));
      const startBtn = h('button', { class: 'btn block', type: 'button', onclick: () => { startBtn.classList.add('hidden'); play(); } }, 'Start');
      root.append(h('div', { class: 'board' }, h('div', { class: 'goal' }, zones), h('div', { class: 'spot' }, '⚽')), startBtn);
      api.status(`${level.rounds} rounds to survive. Tap Start when ready.`);

      async function flash(i, cls, ms) {
        zones[i].classList.add(cls);
        await wait(ms);
        zones[i].classList.remove(cls);
      }

      async function play() {
        accepting = false;
        api.status(`Round ${round} of ${level.rounds}: watch the keeper…`);
        await wait(600);
        for (let k = 0; k < round && alive; k++) {
          await flash(seq[k], 'flash', 550);
          await wait(200);
        }
        if (!alive || !root.isConnected) return;
        pos = 0;
        accepting = true;
        api.status(`Round ${round}: your turn (${round} shot${round > 1 ? 's' : ''})`);
      }

      async function tap(i) {
        if (!accepting) return;
        if (i !== seq[pos]) {
          accepting = false;
          flash(i, 'miss', 500);
          api.status('Saved! Watch again…', 'err');
          await wait(1100);
          play(); // retry the same round, as many times as needed
          return;
        }
        flash(i, 'hit', 200);
        pos++;
        if (pos < round) return;
        accepting = false;
        if (round === level.rounds) {
          alive = false;
          api.solved();
          return;
        }
        round++;
        api.status('Goal! Next round…', 'ok');
        await wait(800);
        play();
      }
    },
  };
})();
