// Clear the path: defenders slide only along their length. Clear a way so the ball
// carrier (yellow) can run out through the gap on the right.
(function () {
  'use strict';
  const { h, randInt } = DH;
  const N = 6;
  const SETTINGS = { easy: { blocks: 7, min: 4 }, medium: { blocks: 9, min: 8 }, hard: { blocks: 11, min: 12 } };

  // blocks: [row, col, len, horizontal(1|0)]; block 0 is the ball carrier.
  function occupancy(blocks, pos, skip) {
    const occ = new Uint8Array(N * N);
    blocks.forEach((b, i) => {
      if (i === skip) return;
      for (let k = 0; k < b[2]; k++) {
        const r = b[3] ? b[0] : pos[i] + k, c = b[3] ? pos[i] + k : b[1];
        occ[r * N + c] = 1;
      }
    });
    return occ;
  }

  // How far block i can move back (lo) and forward (hi) from its current spot.
  function range(blocks, pos, i, occ) {
    const b = blocks[i];
    const free = (p) => (b[3] ? !occ[b[0] * N + p] : !occ[p * N + b[1]]);
    let lo = pos[i], hi = pos[i];
    while (lo - 1 >= 0 && free(lo - 1)) lo--;
    while (hi + b[2] < N && free(hi + b[2])) hi++;
    return [lo, hi];
  }

  const startPos = (blocks) => blocks.map((b) => (b[3] ? b[1] : b[0]));

  // Breadth-first search: fewest moves (one block slid any distance = 1 move), or -1.
  function solve(blocks, limit) {
    const start = startPos(blocks);
    const goal = N - blocks[0][2];
    const seen = new Set([start.join(',')]);
    let frontier = [start];
    for (let depth = 0; frontier.length && depth <= 40; depth++) {
      const next = [];
      for (const pos of frontier) {
        if (pos[0] === goal) return depth;
        for (let i = 0; i < blocks.length; i++) {
          const occ = occupancy(blocks, pos, i);
          const [lo, hi] = range(blocks, pos, i, occ);
          for (let p = lo; p <= hi; p++) {
            if (p === pos[i]) continue;
            const np = pos.slice();
            np[i] = p;
            const key = np.join(',');
            if (!seen.has(key)) { seen.add(key); next.push(np); }
          }
        }
        if (seen.size > (limit || 60000)) return -1;
      }
      frontier = next;
    }
    return -1;
  }

  function randomBoard(count) {
    const blocks = [[2, randInt(2), 2, 1]];
    const occ = occupancy(blocks, startPos(blocks), -1);
    let tries = 0;
    while (blocks.length < count && tries++ < 200) {
      const len = randInt(10) < 3 ? 3 : 2;
      const horiz = randInt(2);
      const r = horiz ? randInt(N) : randInt(N - len + 1);
      const c = horiz ? randInt(N - len + 1) : randInt(N);
      if (horiz && r === 2) continue; // would block the exit forever
      let ok = true;
      for (let k = 0; k < len; k++) if (occ[(horiz ? r : r + k) * N + (horiz ? c + k : c)]) ok = false;
      if (!ok) continue;
      for (let k = 0; k < len; k++) occ[(horiz ? r : r + k) * N + (horiz ? c + k : c)] = 1;
      blocks.push([r, c, len, horiz]);
    }
    return blocks;
  }

  DH.games.clearpath = {
    name: 'Clear the path',
    how: 'Drag the defenders: each one only slides along its length. Clear a way for the yellow ball carrier to run out through the gap on the right.',
    solve,
    generate(diff) {
      const s = SETTINGS[diff] || SETTINGS.medium;
      let best = null, bestMoves = -1;
      const until = Date.now() + 4000;
      while (Date.now() < until) {
        const blocks = randomBoard(s.blocks);
        const m = solve(blocks, 30000);
        if (m > bestMoves) { best = blocks; bestMoves = m; }
        if (m >= s.min) break;
      }
      return { blocks: best, moves: bestMoves };
    },
    mount(root, level, api) {
      const blocks = level.blocks;
      const pos = startPos(blocks);
      let moves = 0, done = false;
      const board = h('div', { class: 'board slide-board' });
      const exit = h('div', { class: 'slide-exit', style: `top:${(blocks[0][0] / N) * 100}%;height:${100 / N}%` });
      const els = blocks.map((b, i) => h('div', { class: 'slide-block' + (i === 0 ? ' target' : '') }, i === 0 ? '⚽' : ''));
      board.append(exit, ...els);
      root.append(board);
      api.status(`Moves: 0 · best possible: ${level.moves}`);

      function place(i, p) {
        const b = blocks[i];
        const r = b[3] ? b[0] : p, c = b[3] ? p : b[1];
        const w = b[3] ? b[2] : 1, hh = b[3] ? 1 : b[2];
        Object.assign(els[i].style, {
          left: `calc(${(c / N) * 100}% + 3px)`, top: `calc(${(r / N) * 100}% + 3px)`,
          width: `calc(${(w / N) * 100}% - 6px)`, height: `calc(${(hh / N) * 100}% - 6px)`,
        });
      }
      blocks.forEach((_, i) => place(i, pos[i]));

      els.forEach((el, i) => {
        let drag = null;
        el.addEventListener('pointerdown', (ev) => {
          if (done) return;
          try { el.setPointerCapture(ev.pointerId); } catch (e) { /* keep dragging without capture */ }
          const occ = occupancy(blocks, pos, i);
          drag = { x: ev.clientX, y: ev.clientY, from: pos[i], range: range(blocks, pos, i, occ), cell: board.clientWidth / N };
          el.classList.add('dragging');
        });
        el.addEventListener('pointermove', (ev) => {
          if (!drag) return;
          const d = (blocks[i][3] ? ev.clientX - drag.x : ev.clientY - drag.y) / drag.cell;
          place(i, Math.min(drag.range[1], Math.max(drag.range[0], drag.from + d)));
        });
        const end = (ev) => {
          if (!drag) return;
          const d = (blocks[i][3] ? ev.clientX - drag.x : ev.clientY - drag.y) / drag.cell;
          const p = Math.min(drag.range[1], Math.max(drag.range[0], Math.round(drag.from + d)));
          el.classList.remove('dragging');
          drag = null;
          if (p !== pos[i]) { pos[i] = p; moves++; }
          place(i, pos[i]);
          if (pos[0] === N - blocks[0][2]) {
            done = true;
            place(0, N + 1); // run out of the gap
            setTimeout(api.solved, 350);
          } else {
            api.status(`Moves: ${moves} · best possible: ${level.moves}`);
          }
        };
        el.addEventListener('pointerup', end);
        el.addEventListener('pointercancel', end);
      });
    },
  };
})();
