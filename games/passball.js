// Pass the ball: tap players to turn their passing lines until the ball travels
// from the keeper on the left into the goal on the right.
(function () {
  'use strict';
  const { h, randInt } = DH;
  const DR = [-1, 0, 1, 0], DC = [0, 1, 0, -1]; // N E S W
  const BASE = { I: [0, 2], L: [0, 1] };
  const SETTINGS = { easy: { size: 4, fill: 0.4 }, medium: { size: 5, fill: 0.5 }, hard: { size: 6, fill: 0.55 } };

  const conns = (type, rot) => BASE[type].map((d) => (d + rot) % 4);

  // Follow the ball from the keeper. Returns { cells: [indexes lit], scored }.
  function trace(level, rots) {
    const { w, rows } = level;
    let r = level.inRow, c = 0, side = 3;
    const cells = [];
    for (let step = 0; step <= w * rows; step++) {
      const i = r * w + c;
      const cs = conns(level.types[i], rots[i]);
      if (!cs.includes(side)) break;
      cells.push(i);
      const out = cs[0] === side ? cs[1] : cs[0];
      const nr = r + DR[out], nc = c + DC[out];
      if (nr < 0 || nr >= rows || nc < 0 || nc >= w) {
        return { cells, scored: out === 1 && r === level.outRow };
      }
      r = nr; c = nc; side = (out + 2) % 4;
    }
    return { cells, scored: false };
  }

  // Random self-avoiding route from the left edge to the right edge, of at least minLen cells.
  function randomRoute(w, rows, minLen) {
    for (let attempt = 0; attempt < 500; attempt++) {
      const start = randInt(rows);
      const path = [[start, 0]];
      const seen = new Set([start * w]);
      let budget = 4000;
      const dfs = () => {
        if (budget-- <= 0) return false;
        const [r, c] = path[path.length - 1];
        if (c === w - 1 && path.length >= minLen && randInt(3) > 0) return true;
        for (const d of DH.shuffle([0, 1, 2, 3])) {
          const nr = r + DR[d], nc = c + DC[d];
          if (nr < 0 || nr >= rows || nc < 0 || nc >= w || seen.has(nr * w + nc)) continue;
          seen.add(nr * w + nc);
          path.push([nr, nc]);
          if (dfs()) return true;
          path.pop();
          seen.delete(nr * w + nc);
        }
        return false;
      };
      if (dfs()) return path;
    }
    return null;
  }

  DH.games.passball = {
    name: 'Pass the ball',
    how: 'Tap a player to turn their passing lines. Line up the passes so the ball travels from the keeper (left) all the way into the goal (right).',
    generate(diff) {
      const s = SETTINGS[diff] || SETTINGS.medium;
      const w = s.size, rows = s.size;
      const route = randomRoute(w, rows, Math.max(w + 1, Math.round(w * rows * s.fill)));
      const types = [], solved = [];
      for (let i = 0; i < w * rows; i++) { types.push(randInt(2) ? 'I' : 'L'); solved.push(randInt(4)); }
      route.forEach(([r, c], k) => {
        const inSide = k === 0 ? 3 : dirBetween(route[k], route[k - 1]);
        const outSide = k === route.length - 1 ? 1 : dirBetween(route[k], route[k + 1]);
        const i = r * w + c;
        if ((inSide + 2) % 4 === outSide) { types[i] = 'I'; solved[i] = inSide % 2; }
        else { types[i] = 'L'; solved[i] = (inSide + 1) % 4 === outSide ? inSide : outSide; }
      });
      const level = { w, rows, inRow: route[0][0], outRow: route[route.length - 1][0], types: types.join('') };
      let rots;
      do rots = solved.map(() => randInt(4)); while (trace(level, rots).scored);
      level.rots = rots.join('');
      return level;
    },
    mount(root, level, api) {
      const { w, rows } = level;
      const rots = level.rots.split('').map(Number);
      const turns = rots.slice(); // for smooth rotation animation
      let done = false;
      const grid = h('div', { class: 'grid', style: `grid-template-columns:.6fr repeat(${w},1fr) .6fr` });
      const tiles = [];
      for (let r = 0; r < rows; r++) {
        grid.append(h('div', { class: 'marker' }, r === level.inRow ? '🧤' : ''));
        for (let c = 0; c < w; c++) {
          const i = r * w + c;
          const lines = BASE[level.types[i]].map((d) => `<line x1="50" y1="50" x2="${50 + DC[d] * 50}" y2="${50 + DR[d] * 50}"/>`).join('');
          const btn = h('button', { class: 'cell pipe', type: 'button', 'aria-label': 'Player', onclick: () => {
            if (done) return;
            rots[i] = (rots[i] + 1) % 4;
            turns[i]++;
            draw();
          } });
          btn.innerHTML = `<svg viewBox="0 0 100 100">${lines}<circle cx="50" cy="50" r="11"/></svg>`;
          tiles.push(btn);
          grid.append(btn);
        }
        grid.append(h('div', { class: 'marker' }, r === level.outRow ? '🥅' : ''));
      }
      root.append(h('div', { class: 'board' }, grid));

      function draw() {
        tiles.forEach((t, i) => { t.firstChild.style.transform = `rotate(${turns[i] * 90}deg)`; });
        const res = trace(level, rots);
        tiles.forEach((t, i) => t.classList.toggle('lit', res.cells.includes(i)));
        if (res.scored) { done = true; setTimeout(api.solved, 400); }
        else api.status(`Passes connected: ${res.cells.length}`);
      }
      draw();
    },
  };

  function dirBetween(a, b) {
    for (let d = 0; d < 4; d++) if (a[0] + DR[d] === b[0] && a[1] + DC[d] === b[1]) return d;
    return -1;
  }
})();
