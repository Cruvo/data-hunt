(function () {
  'use strict';
  const { h } = DH;
  const app = document.getElementById('app');

  function show(...nodes) {
    app.replaceChildren(...nodes);
    window.scrollTo(0, 0);
  }

  function fatal(title, text) {
    show(h('div', { class: 'card' }, h('h2', {}, title), h('p', {}, text)));
  }

  function setMsg(el, kind, text) {
    el.className = kind ? 'status msg ' + kind : 'status';
    el.textContent = text || '';
  }

  async function start() {
    const id = (new URLSearchParams(location.search).get('id') || '').trim().toLowerCase();
    if (!id) return fatal('No clue here', 'This link has no clue id. Scan the QR code on the clue again.');

    let data;
    try {
      const res = await fetch('puzzles.json', { cache: 'no-store' });
      if (!res.ok) throw new Error('HTTP ' + res.status);
      data = await res.json();
    } catch (e) {
      return fatal('Could not load the hunt', 'The clues did not load (' + e.message + '). Check your connection and reload the page.');
    }

    const entry = (data.entries || []).find((e) => e.id === id);
    if (!entry) return fatal('Unknown clue', 'This clue ("' + id + '") is not part of the hunt. Check you scanned the right QR code.');
    document.title = (entry.title || 'Clue') + ' · Data Hunt';
    if (entry.type === 'trivia') return renderTrivia(entry);

    const variant = DH.pickVariant(entry);
    const game = variant && DH.games[variant.game];
    if (!variant || !game || !variant.lock) return fatal('Clue not ready', 'This clue has not been set up yet. Ask the organiser.');
    renderPuzzle(entry, variant, game);
  }

  // ---------- Puzzle ----------
  function renderPuzzle(entry, variant, game) {
    const status = h('div', { class: 'status' });
    const slot = h('div');
    const again = h('button', { class: 'btn ghost block', type: 'button', onclick: mount }, 'Start again');
    let level = null; // this phone's own layout, generated once and kept

    function mount() {
      const root = h('div'); // fresh element each time, so old timers notice they are detached
      slot.replaceChildren(root);
      setMsg(status, '', '');
      game.mount(root, level, {
        // ignore calls from a game instance that was replaced by "Start again"
        status: (text, kind) => { if (root.isConnected) setMsg(status, kind, text); },
        solved: () => { if (root.isConnected) win(); },
      });
    }

    async function win() {
      setMsg(status, 'ok', 'Solved! Unlocking your reward…');
      const reward = await DH.decryptReward(DH.puzzleSecret(entry.id, variant), variant.lock);
      if (!reward || !DH.isHttpUrl(reward.link)) return setMsg(status, 'err', 'Solved, but this clue\'s reward is broken. Tell the organiser.');
      renderGroupReward(reward.link);
    }

    show(h('div', { class: 'card' },
      h('div', { class: 'progress' }, entry.title || 'Clue'),
      h('h2', {}, game.name),
      h('p', { class: 'how' }, game.how),
      slot, status, again));
    slot.append(h('p', { class: 'center muted' }, 'Setting up your puzzle…'));
    setTimeout(() => { // let the message paint; harder layouts can take a moment to generate
      try { level = DH.loadLevel(entry, variant); } catch (e) { return setMsg(status, 'err', 'Could not set up this puzzle: ' + e.message); }
      mount();
    }, 30);
  }

  function renderGroupReward(link) {
    const canvas = h('canvas', { class: 'qr', 'aria-label': 'QR code for the group invite' });
    DH.drawQR(canvas, link, { minSize: 600 });
    show(h('div', { class: 'card center' },
      h('p', { class: 'big' }, 'Solved!'),
      h('div', { class: 'msg ok' }, 'Great work. Join the group for your next step.'),
      h('a', { class: 'btn green block', href: link, target: '_blank', rel: 'noopener' }, 'Join group'),
      h('p', { class: 'muted' }, 'Or show this code to a teammate to scan:'),
      canvas));
  }

  // ---------- Final task ----------
  function renderTrivia(entry) {
    const rounds = entry.rounds || [];
    const sizes = rounds.map((r) => (r.questions || []).length);
    if (!rounds.length || sizes.includes(0) || !Array.isArray(entry.locks) || entry.locks.length !== DH.trivia.comboCount(sizes)) {
      return fatal('Clue not ready', 'The final task has not been set up yet. Ask the organiser.');
    }
    const picks = DH.trivia.pickQuestions(entry);            // one question per round, kept per phone
    const questions = rounds.map((r, i) => r.questions[picks[i]]);
    const chosen = questions.map(() => -1);
    let current = 0;
    const msg = h('div', { class: 'status' });

    function draw() {
      const q = questions[current];
      const last = current === rounds.length - 1;
      setMsg(msg, '', '');
      show(h('div', { class: 'card' },
        h('div', { class: 'progress' }, `${entry.title || 'Final task'} · Round ${current + 1} of ${rounds.length}`),
        h('h2', {}, rounds[current].title || `Round ${current + 1}`),
        current === 0 && entry.text ? h('p', { class: 'riddle muted' }, entry.text) : null,
        q.q !== rounds[current].title ? h('p', { class: 'question' }, q.q) : null,
        q.clues ? h('ul', { class: 'clues' }, q.clues.map((c) => h('li', {}, c))) : null,
        h('div', { class: 'choices' }, q.options.map((opt, oi) => h('label', { class: 'choice' },
          h('input', { type: 'radio', name: 'answer', checked: chosen[current] === oi, onchange: () => { chosen[current] = oi; } }),
          h('span', {}, opt)))),
        msg,
        h('div', { class: 'row' },
          current > 0 ? h('button', { class: 'btn ghost', type: 'button', onclick: () => { current--; draw(); } }, 'Back') : null,
          h('button', { class: 'btn' + (last ? ' green' : ''), type: 'button', onclick: last ? submit : next }, last ? 'Submit answers' : 'Next round'))));
    }

    function next() {
      if (chosen[current] < 0) return setMsg(msg, 'err', 'Pick an answer first.');
      current++;
      draw();
    }

    async function submit(ev) {
      const missing = chosen.indexOf(-1);
      if (missing >= 0) { current = missing; draw(); return setMsg(msg, 'err', 'Pick an answer first.'); }
      ev.target.disabled = true;
      setMsg(msg, 'info', 'Checking…');
      const answers = questions.map((q, i) => DH.normalize(q.options[chosen[i]]));
      const lock = entry.locks[DH.trivia.comboIndex(picks, sizes)];
      const reward = await DH.decryptReward(DH.triviaSecret(answers), lock);
      ev.target.disabled = false;
      if (!reward) return setMsg(msg, 'err', 'Not all answers are correct yet. Go back through the rounds, change what you need and try again.');
      renderWin(reward);
    }

    draw();
  }

  function renderWin(reward) {
    const phone = String(reward.phone || '').trim();
    const digits = phone.replace(/[^\d]/g, '');
    const tel = phone.replace(/[^\d+]/g, '');
    show(h('div', { class: 'card center' },
      h('p', { class: 'big' }, '🏆 You won!'),
      h('p', {}, 'You finished the Data Hunt! Contact the organiser to claim your prize:'),
      h('p', { class: 'big' }, phone),
      digits ? h('a', { class: 'btn block', href: 'tel:' + tel }, 'Call ' + phone) : null,
      digits ? h('a', { class: 'btn green block', href: 'https://wa.me/' + digits, target: '_blank', rel: 'noopener' }, 'Message on WhatsApp') : null));
  }

  start().catch((e) => fatal('Something went wrong', e.message));
})();
