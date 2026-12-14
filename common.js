// Shared helpers for play.html and admin.html (also loadable from Node for scripts).
(function (g) {
  'use strict';
  const ITERATIONS = 250000;
  const enc = new TextEncoder();
  const dec = new TextDecoder();

  function subtle() {
    if (!g.crypto || !g.crypto.subtle) throw new Error('Web Crypto is unavailable (open the page over https or localhost).');
    return g.crypto.subtle;
  }

  // Lowercase, trim and collapse whitespace. Used for every typed answer in admin and play.
  function normalize(s) {
    return String(s == null ? '' : s).normalize('NFC').toLowerCase().trim().replace(/\s+/g, ' ');
  }

  // ---------- encryption ----------
  function toB64(buf) {
    const b = new Uint8Array(buf);
    let s = '';
    for (let i = 0; i < b.length; i++) s += String.fromCharCode(b[i]);
    return btoa(s);
  }

  function fromB64(s) {
    const bin = atob(s);
    const b = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) b[i] = bin.charCodeAt(i);
    return b;
  }

  async function deriveKey(secret, salt, iterations) {
    const base = await subtle().importKey('raw', enc.encode(secret), 'PBKDF2', false, ['deriveKey']);
    return subtle().deriveKey(
      { name: 'PBKDF2', salt, iterations, hash: 'SHA-256' },
      base,
      { name: 'AES-GCM', length: 256 },
      false,
      ['encrypt', 'decrypt']
    );
  }

  async function encryptReward(secret, reward) {
    const salt = g.crypto.getRandomValues(new Uint8Array(16));
    const iv = g.crypto.getRandomValues(new Uint8Array(12));
    const key = await deriveKey(secret, salt, ITERATIONS);
    const data = await subtle().encrypt({ name: 'AES-GCM', iv }, key, enc.encode(JSON.stringify(reward)));
    return { iter: ITERATIONS, salt: toB64(salt), iv: toB64(iv), data: toB64(data) };
  }

  // Returns the reward object, or null if the secret is wrong (AES-GCM auth fails).
  async function decryptReward(secret, lock) {
    const key = await deriveKey(secret, fromB64(lock.salt), lock.iter || ITERATIONS);
    try {
      const pt = await subtle().decrypt({ name: 'AES-GCM', iv: fromB64(lock.iv) }, key, fromB64(lock.data));
      return JSON.parse(dec.decode(pt));
    } catch (e) {
      return null;
    }
  }

  // Secret for a puzzle in a clue's pool. Puzzles are generated on each phone, so the
  // key can't depend on the layout: it keeps the link out of plain text, but a
  // determined coder could still derive it (see README).
  function puzzleSecret(entryId, variant) {
    return 'dh2|' + entryId + '|' + variant.vid + '|' + variant.game;
  }

  // Secret for trivia: every round's answer, normalised, in order.
  function triviaSecret(roundAnswers) {
    return roundAnswers.join('||');
  }

  // ---------- randomness ----------
  function randInt(n) {
    const a = g.crypto.getRandomValues(new Uint32Array(1))[0];
    return a % n;
  }

  function shuffle(arr) {
    const a = arr.slice();
    for (let i = a.length - 1; i > 0; i--) {
      const j = randInt(i + 1);
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  }

  // Random id from a 32-character alphabet (no l/o lookalikes).
  function randomId(len) {
    const abc = 'abcdefghijkmnpqrstuvwxyz23456789';
    const bytes = g.crypto.getRandomValues(new Uint8Array(len || 10));
    let s = '';
    for (const b of bytes) s += abc[b & 31];
    return s;
  }

  function isHttpUrl(s) {
    try {
      const u = new URL(s);
      return u.protocol === 'https:' || u.protocol === 'http:';
    } catch (e) {
      return false;
    }
  }

  // ---------- per-device puzzle choice ----------
  // The first time a phone opens a clue it gets a random puzzle from the pool;
  // the choice is saved so refreshing or re-scanning shows the same one.
  const ASSIGN_KEY = 'dh-assign';
  function pickVariant(entry) {
    const variants = entry.variants || [];
    if (!variants.length) return null;
    let map = {};
    try { map = JSON.parse(g.localStorage.getItem(ASSIGN_KEY) || '{}') || {}; } catch (e) { map = {}; }
    let v = variants.find((x) => x.vid === map[entry.id]);
    if (!v) {
      v = variants[randInt(variants.length)];
      map[entry.id] = v.vid;
      try { g.localStorage.setItem(ASSIGN_KEY, JSON.stringify(map)); } catch (e) { /* private mode: no memory */ }
    }
    return v;
  }

  // Each phone generates its own layout the first time and keeps it, so players
  // don't all see the same puzzle, but refreshing never changes it.
  const LEVEL_KEY = 'dh-levels';
  function loadLevel(entry, variant) {
    let map = {};
    try { map = JSON.parse(g.localStorage.getItem(LEVEL_KEY) || '{}') || {}; } catch (e) { map = {}; }
    const saved = map[entry.id];
    if (saved && saved.vid === variant.vid && saved.game === variant.game && saved.diff === variant.diff && saved.level) return saved.level;
    const level = g.DH.games[variant.game].generate(variant.diff || 'easy');
    map[entry.id] = { vid: variant.vid, game: variant.game, diff: variant.diff, level };
    try { g.localStorage.setItem(LEVEL_KEY, JSON.stringify(map)); } catch (e) { /* private mode: no memory */ }
    return level;
  }

  // ---------- DOM ----------
  // h('div', {class: 'x', onclick: fn}, 'text', child, [more])
  function h(tag, attrs, ...kids) {
    const el = g.document.createElement(tag);
    for (const [k, v] of Object.entries(attrs || {})) {
      if (k === 'class') el.className = v;
      else if (k === 'style') el.style.cssText = v;
      else if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
      else if (v !== false && v != null) el.setAttribute(k, v === true ? '' : v);
    }
    for (const kid of kids.flat()) if (kid != null && kid !== false) el.append(kid);
    return el;
  }

  // Draw a QR code on a canvas. minSize is the minimum width in px;
  // label/sub add a caption strip underneath (for printing).
  function drawQR(canvas, text, opts) {
    opts = opts || {};
    if (typeof g.qrcode !== 'function') throw new Error('QR library failed to load.');
    const qr = g.qrcode(0, 'M');
    qr.addData(text);
    qr.make();
    const n = qr.getModuleCount();
    const quiet = 4;
    const cell = Math.ceil((opts.minSize || 600) / (n + 2 * quiet));
    const size = cell * (n + 2 * quiet);
    const big = Math.round(size * 0.05);
    const labelH = opts.label ? Math.round(big * (opts.sub ? 2.5 : 1.5)) : 0;
    canvas.width = size;
    canvas.height = size + labelH;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = '#000';
    for (let r = 0; r < n; r++) {
      for (let c = 0; c < n; c++) {
        if (qr.isDark(r, c)) ctx.fillRect((c + quiet) * cell, (r + quiet) * cell, cell, cell);
      }
    }
    if (opts.label) {
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.font = `bold ${big}px sans-serif`;
      const y = size + big * 0.5; // below the quiet zone, which stays clear
      ctx.fillText(opts.label, size / 2, y, size - 2 * cell * quiet);
      if (opts.sub) {
        ctx.font = `${Math.round(big * 0.6)}px monospace`;
        ctx.fillStyle = '#444';
        ctx.fillText(opts.sub, size / 2, y + big * 1.2, size - 2 * cell * quiet);
      }
    }
    return canvas;
  }

  g.DH = {
    ITERATIONS, normalize, encryptReward, decryptReward, puzzleSecret, triviaSecret,
    randInt, shuffle, randomId, isHttpUrl, pickVariant, loadLevel, h, drawQR,
    games: {}, // filled by games/*.js
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = g.DH;
})(typeof window !== 'undefined' ? window : globalThis);
