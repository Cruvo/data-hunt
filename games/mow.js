// Mow the pitch: drive the mower over every square of grass exactly once.
// It can't cross its own stripes or drive over cones.
(function () {
  'use strict';
  const { h, randInt } = DH;
  const SETTINGS = { easy: { size: 5, cover: 0.8 }, medium: { size: 6, cover: 0.86 }, hard: { size: 7, cover: 0.9 } };
  const DIRS = [[-1, 0], [1, 0], [0, -1], [0, 1]];

  function neighbours(i, w, rows) {
    const r = Math.floor(i / w), c = i % w;
    return DIRS.map(([dr, dc]) => [r + dr, c + dc]).filter(([rr, cc]) => rr >= 0 && rr < rows && cc >= 0 && cc < w).map(([rr, cc]) => rr * w + cc);
  }

  // Random walk that prefers squares with the fewest exits (Warnsdorff's rule),
  // so it covers most of the pitch. Squares it never reaches become cones.
  function walk(w, rows) {
    const seen = new Uint8Array(w * rows);
    let cur = randInt(w * rows);
    seen[cur] = 1;
    const start = cur;
    let count = 1;
    for (;;) {
      const opts = neighbours(cur, w, rows).filter((n) => !seen[n]);
      if (!opts.length) break;
      const score = (n) => neighbours(n, w, rows).filter((m) => !seen[m]).length;
      const best = Math.min(...opts.map(score));
      const pool = opts.filter((n) => score(n) === best);
      cur = pool[randInt(pool.length)];
      seen[cur] = 1;
      count++;
    }
    return { start, seen, count };
  }

  DH.games.mow = {
    name: 'Mow the pitch',
    how: 'Tap a square next to the mower (or further along a straight line) to drive there. Mow every square of grass exactly once: no driving over your own stripes or the cones.',
    generate(diff) {
      const s = SETTINGS[diff] || SETTINGS.medium;
      const w = s.size, rows = s.size;
      for (;;) {
        const res = walk(w, rows);
        const cover = res.count / (w * rows);
        if (cover >= s.cover && cover < 1) {
          return { w, rows, start: res.start, cones: Array.from(res.seen, (v) => (v ? 0 : 1)).join('') };
        }
      }
    },
    mount(root, level, api) {
      const { w, rows } = level;
      const cones = level.cones.split('').map(Number);
      const total = cones.filter((x) => !x).length;
      const path = [level.start];
      const history = [];
      let done = false;
      const grid = h('div', { class: 'grid', style: `grid-template-columns:repeat(${w},1fr)` });
      const cells = cones.map((cone, i) => h('button', { class: 'cell grass' + (cone ? ' cone' : ''), type: 'button', 'aria-label': cone ? 'Cone' : 'Grass', onclick: () => go(i) }, cone ? '🔺' : ''));
      grid.append(...cells);
      const undo = h('button', { class: 'btn small ghost', type: 'button', onclick: () => {
        if (done || !history.length) return;
        path.length = history.pop();
        draw();
      } }, 'Undo');
      root.append(h('div', { class: 'board' }, grid), h('div', { class: 'center' }, undo));

      function free(i) { return !cones[i] && !path.includes(i); }

      function go(target) {
        if (done) return;
        const cur = path[path.length - 1];
        const r0 = Math.floor(cur / w), c0 = cur % w, r1 = Math.floor(target / w), c1 = target % w;
        if ((r0 !== r1 && c0 !== c1) || target === cur) return;
        const dr = Math.sign(r1 - r0), dc = Math.sign(c1 - c0);
        const steps = [];
        for (let r = r0 + dr, c = c0 + dc; ; r += dr, c += dc) {
          const i = r * w + c;
          if (!free(i)) return; // blocked on the way
          steps.push(i);
          if (i === target) break;
        }
        history.push(path.length);
        path.push(...steps);
        draw();
      }

      function draw() {
        const cur = path[path.length - 1];
        cells.forEach((el, i) => {
          el.classList.toggle('mowed', path.includes(i) && i !== cur);
          el.classList.toggle('here', i === cur);
          if (!cones[i]) el.textContent = i === cur ? '🚜' : '';
        });
        if (path.length === total) { done = true; setTimeout(api.solved, 300); return; }
        const stuck = neighbours(cur, w, rows).every((n) => !free(n));
        api.status(stuck ? 'Stuck! Tap Undo or start again.' : `Mowed ${path.length} of ${total}`, stuck ? 'err' : '');
      }
      draw();
    },
  };
})();
