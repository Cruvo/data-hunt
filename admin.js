(function () {
  'use strict';
  const { h } = DH;
  const $ = (id) => document.getElementById(id);
  const DRAFT_KEY = 'dh-admin-draft';     // public data (same as puzzles.json)
  const PRIV_KEY = 'dh-admin-private';    // answers, links, phone: this browser only

  let data = { version: 2, baseUrl: '', entries: [] };
  let priv = {};       // id -> { link } or { phone, rounds: [{ title, text }] }
  let editing = null;  // entry being edited
  let pool = [];       // puzzle variants in the form

  // ---------- state ----------
  function persist() {
    localStorage.setItem(DRAFT_KEY, JSON.stringify(data));
    localStorage.setItem(PRIV_KEY, JSON.stringify(priv));
  }

  function setData(d) {
    if (!d || !Array.isArray(d.entries)) throw new Error('not a puzzles.json file (no "entries" list).');
    data = { version: 2, baseUrl: d.baseUrl || data.baseUrl || '', entries: d.entries };
    $('baseUrl').value = data.baseUrl;
    cancelEdit();
    persist();
    renderList();
  }

  function baseUrl() {
    let b = (data.baseUrl || '').trim();
    if (!b) b = new URL('.', location.href).href;
    return b.endsWith('/') ? b : b + '/';
  }

  const clueUrl = (e) => baseUrl() + 'play.html?id=' + encodeURIComponent(e.id);

  function msg(el, kind, text) {
    el.className = 'msg ' + kind;
    el.textContent = text;
  }

  function download(href, name) {
    const a = document.createElement('a');
    a.href = href;
    a.download = name;
    document.body.append(a);
    a.click();
    a.remove();
  }

  const jsonUrl = (obj) => URL.createObjectURL(new Blob([JSON.stringify(obj, null, 2) + '\n'], { type: 'application/json' }));

  // ---------- files ----------
  $('saveBase').onclick = () => {
    const v = $('baseUrl').value.trim();
    if (v && !DH.isHttpUrl(v)) return msg($('fileMsg'), 'err', 'Base URL must start with https://');
    data.baseUrl = v ? (v.endsWith('/') ? v : v + '/') : '';
    $('baseUrl').value = data.baseUrl;
    persist();
    renderList();
    msg($('fileMsg'), 'ok', 'Base URL saved. QR codes updated.');
  };

  $('loadSite').onclick = async () => {
    try {
      const res = await fetch('puzzles.json', { cache: 'no-store' });
      if (!res.ok) throw new Error('HTTP ' + res.status);
      setData(await res.json());
      msg($('fileMsg'), 'ok', `Loaded ${data.entries.length} clue(s) from the site.`);
    } catch (e) {
      msg($('fileMsg'), 'err', 'Could not load puzzles.json: ' + e.message);
    }
  };

  async function readFile(ev) {
    const file = ev.target.files[0];
    ev.target.value = '';
    return file ? { name: file.name, json: JSON.parse(await file.text()) } : null;
  }

  $('loadFile').onchange = async (ev) => {
    try {
      const f = await readFile(ev);
      if (!f) return;
      setData(f.json);
      msg($('fileMsg'), 'ok', `Loaded ${data.entries.length} clue(s) from ${f.name}.`);
    } catch (e) {
      msg($('fileMsg'), 'err', 'Could not read that file: ' + e.message);
    }
  };

  $('export').onclick = () => {
    download(jsonUrl(data), 'puzzles.json');
    msg($('fileMsg'), 'ok', 'Exported. Replace puzzles.json in your repo with this file and push.');
  };

  $('exportPrivate').onclick = () => {
    download(jsonUrl({ format: 'datahunt-private', public: data, private: priv }), 'datahunt-private-backup.json');
    msg($('fileMsg'), 'ok', 'Private backup exported. Keep it in the private/ folder and never commit it.');
  };

  $('loadPrivate').onchange = async (ev) => {
    try {
      const f = await readFile(ev);
      if (!f) return;
      if (f.json.format !== 'datahunt-private') throw new Error('not a Data Hunt private backup.');
      priv = f.json.private || {};
      setData(f.json.public);
      msg($('fileMsg'), 'ok', `Loaded ${data.entries.length} clue(s) with answers from ${f.name}.`);
    } catch (e) {
      msg($('fileMsg'), 'err', 'Could not read that file: ' + e.message);
    }
  };

  // ---------- form: shared ----------
  function setType(t) {
    $('type').value = t;
    document.querySelectorAll('.for-puzzle').forEach((el) => el.classList.toggle('hidden', t !== 'puzzle'));
    document.querySelectorAll('.for-trivia').forEach((el) => el.classList.toggle('hidden', t !== 'trivia'));
  }
  $('type').onchange = () => setType($('type').value);

  function resetForm() {
    $('form').reset();
    pool = [];
    renderPool();
    $('rounds').replaceChildren();
    addRound();
    $('formMsg').className = 'hidden';
  }

  function cancelEdit() {
    editing = null;
    resetForm();
    setType('puzzle');
    $('formTitle').textContent = '2. Add a clue';
    $('saveBtn').textContent = 'Save clue';
    $('cancel').classList.add('hidden');
    $('linkHint').textContent = '';
    $('roundsHint').textContent = '';
    $('phoneHint').textContent = 'with country code, e.g. +91 98765 43210';
  }
  $('cancel').onclick = cancelEdit;

  function startEdit(entry) {
    resetForm();
    editing = entry;
    setType(entry.type);
    $('title').value = entry.title || '';
    $('formTitle').textContent = `2. Edit "${entry.title || entry.id}"`;
    $('saveBtn').textContent = 'Save changes';
    $('cancel').classList.remove('hidden');
    if (entry.type === 'puzzle') {
      pool = (entry.variants || []).map((v) => Object.assign({}, v));
      renderPool();
      $('linkHint').textContent = 'leave blank to keep the current link';
    } else {
      $('text').value = entry.text || '';
      $('rounds').replaceChildren();
      const p = priv[entry.id];
      if (p && p.rounds) {
        p.rounds.forEach(addRound);
        $('phone').value = p.phone || '';
        $('roundsHint').textContent = 'Loaded with answers from this browser / your private backup.';
      } else {
        $('roundsHint').textContent = 'The answers are not in puzzles.json. Leave the rounds empty to keep them as they are, re-enter every round, or open your private backup.';
        $('phoneHint').textContent = 'leave blank to keep (only possible when the rounds are kept)';
      }
    }
    $('form').scrollIntoView({ behavior: 'smooth' });
  }

  // ---------- form: puzzle pool ----------
  Object.entries(DH.games).forEach(([key, g]) => $('newGame').append(h('option', { value: key }, g.name)));

  // Layouts are not stored: every phone generates its own the first time it opens the clue.
  const makeVariant = (gameKey, diff) => ({ vid: DH.randomId(6), game: gameKey, diff });

  $('addGame').onclick = () => {
    pool.push(makeVariant($('newGame').value, $('newDiff').value));
    renderPool();
  };

  $('addAll').onclick = () => {
    for (const key of Object.keys(DH.games)) pool.push(makeVariant(key, $('newDiff').value));
    renderPool();
  };

  function renderPool() {
    const el = $('pool');
    if (!pool.length) {
      el.replaceChildren(h('p', { class: 'muted' }, 'No puzzles yet. Add at least one below.'));
      return;
    }
    el.replaceChildren(...pool.map((v, i) => {
      const g = DH.games[v.game];
      const diff = h('select', { style: 'width:auto', 'aria-label': 'Difficulty', onchange: (e) => { v.diff = e.target.value; } },
        ['easy', 'medium', 'hard'].map((d) => h('option', { value: d, selected: d === v.diff }, d[0].toUpperCase() + d.slice(1))));
      return h('div', { class: 'sub-block row' },
        h('strong', { style: 'flex:1' }, `${i + 1}. ${g ? g.name : v.game}`),
        diff,
        h('button', { class: 'btn small', type: 'button', onclick: (ev) => tryIt(v, ev.target) }, 'Try'),
        h('button', { class: 'btn small red', type: 'button', onclick: () => { pool.splice(i, 1); renderPool(); } }, 'Remove'));
    }));
  }

  // Plays a freshly generated example: each try (and each phone) gets a different layout.
  async function tryIt(v, btn) {
    const g = DH.games[v.game];
    const label = btn.textContent;
    btn.disabled = true;
    btn.textContent = 'Generating…';
    await new Promise((r) => setTimeout(r, 20)); // let "Generating…" paint
    let level;
    try { level = g.generate(v.diff); } finally { btn.disabled = false; btn.textContent = label; }
    $('tryTitle').textContent = `${g.name} · ${v.diff || ''} (example layout)`;
    $('tryHow').textContent = g.how;
    const root = h('div');
    $('tryBoard').replaceChildren(root);
    const st = $('tryStatus');
    const set = (t, k) => { if (root.isConnected) { st.className = 'status' + (k ? ' msg ' + k : ''); st.textContent = t || ''; } };
    set('');
    g.mount(root, level, { status: set, solved: () => set('Solved! Players would now see the group link.', 'ok') });
    $('tryDialog').showModal();
  }
  $('tryClose').onclick = () => $('tryDialog').close();
  $('tryDialog').addEventListener('close', () => $('tryBoard').replaceChildren());

  async function recoverLink(entry) {
    if (priv[entry.id] && priv[entry.id].link) return priv[entry.id].link;
    for (const v of entry.variants || []) {
      if (!v.lock) continue;
      const r = await DH.decryptReward(DH.puzzleSecret(entry.id, v), v.lock);
      if (r && r.link) return r.link;
    }
    return null;
  }

  // ---------- form: trivia rounds ----------
  function addRound(src) {
    src = src || { title: '', text: '' };
    const area = h('textarea', { class: 'r-text', rows: '9', placeholder: DH.trivia.help });
    area.value = src.text || '';
    const title = h('input', { type: 'text', class: 'r-title', placeholder: 'Round title, e.g. True or false' });
    title.value = src.title || '';
    const block = h('div', { class: 'sub-block round-block' },
      h('div', { class: 'row' }, h('span', { style: 'flex:1' }, title), h('button', { class: 'btn small red', type: 'button', onclick: () => block.remove() }, 'Remove round')),
      area);
    $('rounds').append(block);
  }
  $('addRound').onclick = () => addRound();

  // ---------- save ----------
  $('form').onsubmit = async (ev) => {
    ev.preventDefault();
    const fm = $('formMsg');
    const btn = $('saveBtn');
    btn.disabled = true;
    msg(fm, 'info', 'Encrypting…');
    try {
      const type = $('type').value;
      const id = editing ? editing.id : uniqueId();
      const entry = { id, type, title: $('title').value.trim() };
      if (!entry.title) throw new Error('Give the clue a title.');
      const newPriv = {};

      if (type === 'puzzle') {
        if (!pool.length) throw new Error('Add at least one puzzle to the pool.');
        const typed = $('link').value.trim();
        let link = typed;
        if (typed && !DH.isHttpUrl(typed)) throw new Error('The group link must start with https://');
        if (!link && editing && editing.type === 'puzzle') link = await recoverLink(editing);
        if (!link) throw new Error('Enter the WhatsApp group link.');
        entry.variants = [];
        for (const v of pool) {
          const lock = !typed && v.lock ? v.lock : await DH.encryptReward(DH.puzzleSecret(id, v), { link });
          entry.variants.push({ vid: v.vid, game: v.game, diff: v.diff, lock });
        }
        newPriv.link = link;
      } else {
        const text = $('text').value.trim();
        if (text) entry.text = text;
        const blocks = [...document.querySelectorAll('.round-block')];
        const srcs = blocks.map((b) => ({ title: b.querySelector('.r-title').value.trim(), text: b.querySelector('.r-text').value }));
        const phoneTyped = $('phone').value.trim();
        const allEmpty = srcs.every((s) => !s.text.trim());
        if (allEmpty && editing && editing.type === 'trivia' && editing.locks) {
          if (phoneTyped) throw new Error('To change the phone number, re-enter the rounds (or open your private backup) too.');
          entry.rounds = editing.rounds;
          entry.locks = editing.locks;
          if (priv[id]) Object.assign(newPriv, priv[id]);
        } else {
          if (!srcs.length) throw new Error('Add at least one round.');
          const rounds = [], answers = [];
          srcs.forEach((s, i) => {
            if (!s.text.trim()) throw new Error(`Round ${i + 1} is empty.`);
            let parsed;
            try { parsed = DH.trivia.parseRound(s.text); } catch (e) { throw new Error(`Round ${i + 1}: ${e.message}.`); }
            rounds.push(Object.assign(s.title ? { title: s.title } : {}, { questions: parsed.questions }));
            answers.push(parsed.answers);
          });
          const phone = phoneTyped || (priv[id] && priv[id].phone) || '';
          if (!/\d{6,}/.test(phone.replace(/[^\d]/g, ''))) throw new Error('Enter the contact phone number.');
          const sizes = rounds.map((r) => r.questions.length);
          const total = DH.trivia.comboCount(sizes);
          if (total > DH.trivia.MAX_COMBOS) throw new Error(`Too many question combinations (${total}). Use fewer alternative questions per round (max ${DH.trivia.MAX_COMBOS} combinations).`);
          // One lock per combination of questions a phone can get.
          entry.rounds = rounds;
          entry.locks = [];
          for (let c = 0; c < total; c++) {
            msg(fm, 'info', `Encrypting ${c + 1} of ${total}…`);
            const picks = DH.trivia.comboPicks(c, sizes);
            entry.locks.push(await DH.encryptReward(DH.triviaSecret(picks.map((p, i) => answers[i][p])), { phone }));
          }
          Object.assign(newPriv, { phone, rounds: srcs });
        }
      }

      const idx = data.entries.findIndex((e) => e.id === id);
      if (idx >= 0) data.entries[idx] = entry;
      else data.entries.push(entry);
      priv[id] = newPriv;
      persist();
      renderList();
      cancelEdit();
      msg(fm, 'ok', `Saved "${entry.title}". Remember to export puzzles.json (and your private backup).`);
    } catch (e) {
      msg(fm, 'err', e.message);
    } finally {
      btn.disabled = false;
    }
  };

  function uniqueId() {
    let id;
    do id = DH.randomId(10); while (data.entries.some((e) => e.id === id));
    return id;
  }

  // ---------- list & QR ----------
  function pngFor(entry) {
    const c = document.createElement('canvas');
    DH.drawQR(c, clueUrl(entry), { minSize: 1000, label: entry.title || entry.id, sub: entry.id });
    return c;
  }

  function fileName(entry) {
    const slug = (entry.title || 'clue').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
    return `clue-${slug || 'clue'}-${entry.id}.png`;
  }

  function describe(entry) {
    if (entry.type === 'trivia') return `Final task · ${(entry.rounds || []).length} round(s), ${(entry.rounds || []).map((r) => r.questions.length).join('×')} questions`;
    const names = (entry.variants || []).map((v) => (DH.games[v.game] || { name: v.game }).name);
    return `Puzzle clue · ${names.length} in pool: ${names.join(', ')}`;
  }

  const button = (text, cls, onclick) => h('button', { type: 'button', class: 'btn small ' + cls, onclick }, text);

  function renderList() {
    $('count').textContent = data.entries.length;
    const list = $('list');
    if (!data.entries.length) {
      list.replaceChildren(h('p', { class: 'muted' }, 'No clues yet. Add one above, or load an existing puzzles.json.'));
      return;
    }
    list.replaceChildren(...data.entries.map((entry, i) => {
      const url = clueUrl(entry);
      const canvas = pngFor(entry);
      canvas.className = 'qr';
      return h('div', { class: 'card entry' },
        h('h3', {}, `${i + 1}. ${entry.title || '(untitled)'}`),
        h('div', { class: 'meta' }, describe(entry) + ` · id ${entry.id}`),
        canvas,
        h('a', { class: 'meta', href: url, target: '_blank', rel: 'noopener' }, url),
        h('div', { class: 'actions row' },
          button('Edit', '', () => startEdit(entry)),
          button('Download PNG', 'ghost', () => download(canvas.toDataURL('image/png'), fileName(entry))),
          button('Delete', 'red', () => {
            if (!confirm(`Delete "${entry.title}"? Printed QR codes for it will stop working.`)) return;
            data.entries = data.entries.filter((e) => e !== entry);
            delete priv[entry.id];
            if (editing && editing.id === entry.id) cancelEdit();
            persist();
            renderList();
          })));
    }));
  }

  $('downloadAll').onclick = async () => {
    for (const entry of data.entries) {
      download(pngFor(entry).toDataURL('image/png'), fileName(entry));
      await new Promise((r) => setTimeout(r, 400)); // browsers drop rapid-fire downloads
    }
  };

  // ---------- init ----------
  try {
    const saved = JSON.parse(localStorage.getItem(DRAFT_KEY) || 'null');
    if (saved && Array.isArray(saved.entries)) data = saved;
    priv = JSON.parse(localStorage.getItem(PRIV_KEY) || '{}') || {};
  } catch (e) { /* ignore a corrupt draft */ }
  $('baseUrl').value = data.baseUrl || '';
  cancelEdit();
  renderList();
})();
