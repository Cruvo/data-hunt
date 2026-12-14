// Wet pitch: the ball skids until it hits a defender or the edge of the pitch.
// It has to come to a stop exactly on the goal, within the move limit.
(function () {
  'use strict';
  const { h, randInt } = DH;
  const SETTINGS = { easy: { size: 7, walls: 0.14, min: 5, spare: 2 }, medium: { size: 8, walls: 0.15, min: 7, spare: 2 }, hard: { size: 9, walls: 0.15, min: 9, spare: 1 } };
  const DIRS = { up: [-1, 0], down: [1, 0], left: [0, -1], right: [0, 1] };

  // Slide from i in direction d until the next square is a defender or off the pitch.
  // Skidding over the goal does not count: the ball must stop on it.
  function slide(level, walls, i, [dr, dc]) {
    const { size } = level;
    let r = Math.floor(i / size), c = i % size;
    for (;;) {
      const nr = r + dr, nc = c + dc;
      if (nr < 0 || nr >= size || nc < 0 || nc >= size || walls[nr * size + nc]) break;
      r = nr; c = nc;
    }
    return r * size + c;
  }

  function solve(level, walls) {
    const dist = new Map([[level.ball, 0]]);
    const queue = [level.ball];
    while (queue.length) {
      const i = queue.shift();
      if (i === level.goal) return dist.get(i);
      for (const d of Object.values(DIRS)) {
        const j = slide(level, walls, i, d);
        if (!dist.has(j)) { dist.set(j, dist.get(i) + 1); queue.push(j); }
      }
    }
    return -1;
  }

  DH.games.wetpitch = {
    name: 'Wet pitch',
    how: 'Swipe on the pitch or use the arrows. The ball skids until it hits a defender or the edge, so it can slide straight past the goal. Make it stop exactly on the goal within the move limit.',
    generate(diff) {
      const s = SETTINGS[diff] || SETTINGS.medium;
      const n = s.size * s.size;
      let best = null;
      const until = Date.now() + 3000;
      while (!best || Date.now() < until) { // never give up without a solvable board
        const walls = Array.from({ length: n }, () => (Math.random() < s.walls ? 1 : 0));
        const ball = randInt(n), goal = randInt(n);
        if (walls[ball] || walls[goal] || ball === goal) continue;
        const level = { size: s.size, ball, goal, walls: walls.join('') };
        const m = solve(level, walls);
        if (m > 0 && (!best || m > best.moves)) best = Object.assign(level, { moves: m });
        if (best && best.moves >= s.min) break;
      }
      best.limit = best.moves + s.spare;
      return best;
    },
    mount(root, level, api) {
      const { size } = level;
      const walls = level.walls.split('').map(Number);
      let ball = level.ball, moves = 0, done = false;
      const grid = h('div', { class: 'grid', style: `grid-template-columns:repeat(${size},1fr)` });
      const cells = walls.map((wall) => h('div', { class: 'cell ice' + (wall ? ' wall' : '') }, wall ? '🧍' : ''));
      grid.append(...cells);
      const board = h('div', { class: 'board' }, grid);
      const arrow = (label, d) => h('button', { class: 'btn', type: 'button', 'aria-label': d, onclick: () => move(d) }, label);
      const blank = () => h('span');
      root.append(board, h('div', { class: 'arrows' },
        blank(), arrow('↑', 'up'), blank(),
        arrow('←', 'left'), arrow('↓', 'down'), arrow('→', 'right')));

      let sx = 0, sy = 0;
      board.addEventListener('pointerdown', (e) => { sx = e.clientX; sy = e.clientY; });
      board.addEventListener('pointerup', (e) => {
        const dx = e.clientX - sx, dy = e.clientY - sy;
        if (Math.max(Math.abs(dx), Math.abs(dy)) < 25) return;
        move(Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'right' : 'left') : (dy > 0 ? 'down' : 'up'));
      });
      const onKey = (e) => {
        const map = { ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'left', ArrowRight: 'right' };
        if (!root.isConnected) return document.removeEventListener('keydown', onKey);
        if (map[e.key]) { e.preventDefault(); move(map[e.key]); }
      };
      document.addEventListener('keydown', onKey);

      function move(d) {
        if (done) return;
        const next = slide(level, walls, ball, DIRS[d]);
        if (next === ball) return;
        ball = next;
        moves++;
        draw();
      }

      function draw() {
        cells.forEach((el, i) => { if (!walls[i]) el.textContent = i === ball ? '⚽' : i === level.goal ? '🥅' : ''; });
        if (ball === level.goal) { done = true; setTimeout(api.solved, 300); return; }
        if (moves >= level.limit) {
          done = true;
          api.status('Out of moves! Tap "Start again".', 'err');
          return;
        }
        api.status(`Moves: ${moves} of ${level.limit}`);
      }
      draw();
    },
  };
})();
