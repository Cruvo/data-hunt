// Floodlights: tapping a light switches it and its four neighbours. Turn every light on.
(function () {
  'use strict';
  const { h, randInt } = DH;
  const SETTINGS = { easy: { size: 4, presses: 3 }, medium: { size: 5, presses: 5 }, hard: { size: 5, presses: 8 } };

  function toggle(state, size, i) {
    const r = Math.floor(i / size), c = i % size;
    for (const [dr, dc] of [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const rr = r + dr, cc = c + dc;
      if (rr >= 0 && rr < size && cc >= 0 && cc < size) state[rr * size + cc] ^= 1;
    }
  }

  DH.games.floodlights = {
    name: 'Floodlights',
    how: 'Tapping a floodlight switches it and the lights above, below, left and right of it. Get every light on.',
    generate(diff) {
      const { size, presses } = SETTINGS[diff] || SETTINGS.medium;
      for (;;) {
        const state = new Array(size * size).fill(1);
        const cells = new Set();
        while (cells.size < presses) cells.add(randInt(size * size));
        cells.forEach((i) => toggle(state, size, i));
        if (state.includes(0)) return { size, lights: state.join('') };
      }
    },
    mount(root, level, api) {
      const size = level.size;
      const state = level.lights.split('').map(Number);
      let moves = 0;
      const grid = h('div', { class: 'grid', style: `grid-template-columns:repeat(${size},1fr)` });
      const cells = state.map((_, i) => h('button', { class: 'cell light', type: 'button', 'aria-label': 'Light ' + (i + 1), onclick: () => {
        toggle(state, size, i);
        moves++;
        draw();
        if (!state.includes(0)) api.solved();
        else api.status(`Moves: ${moves}`);
      } }));
      grid.append(...cells);
      function draw() { cells.forEach((c, i) => c.classList.toggle('on', state[i] === 1)); }
      draw();
      root.append(h('div', { class: 'board' }, grid));
      api.status('Moves: 0');
    },
  };
})();
