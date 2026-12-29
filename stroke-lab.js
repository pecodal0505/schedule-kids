/* 아이들 일정 앱 — 한자 획순 그리기 · 따라쓰기 (실제 획 데이터 hanja-strokes.js) */
(function () {
  'use strict';
  const NS = 'http://www.w3.org/2000/svg';
  const DATA = window.HANJA_STROKES || {};
  let uid = 0;

  function polyLen(pts) {
    let len = 0;
    for (let i = 1; i < pts.length; i++) len += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
    return len;
  }
  function dPolyline(pts) {
    let d = 'M ' + pts[0][0] + ' ' + pts[0][1];
    for (let i = 1; i < pts.length; i++) d += ' L ' + pts[i][0] + ' ' + pts[i][1];
    return d;
  }
  function el(tag, cls) { const e = document.createElement(tag); if (cls) e.className = cls; return e; }
  function sel(tag, cls) { const e = document.createElementNS(NS, tag); if (cls) e.setAttribute('class', cls); return e; }

  const ICON = {
    prev: '<path d="M15 5 8 12l7 7"/>',
    next: '<path d="M9 5l7 7-7 7"/>',
    play: '<path d="M8 5.5v13l10-6.5z" fill="currentColor" stroke="none"/>',
    pause: '<path d="M8 5v14M16 5v14" stroke-width="2.6"/>',
    replay: '<path d="M5.5 12a6.5 6.5 0 1 0 1.9-4.6"/><path d="M5.5 4.5v4h4"/>'
  };
  function iconSvg(name) {
    return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + ICON[name] + '</svg>';
  }
  function iconBtn(name, label) {
    const b = el('button', 'st-btn');
    b.type = 'button';
    b.setAttribute('aria-label', label);
    b.innerHTML = iconSvg(name);
    return b;
  }

  /* ---------------- 획순 애니메이션 ---------------- */
  function mountAnim(stage, char, opts) {
    opts = opts || {};
    const data = DATA[char];
    stage.textContent = '';
    if (!data) return null;
    const n = data.s.length;
    const my = ++uid;

    const box = el('div', 'st-box');
    const svg = sel('svg', 'st-svg');
    svg.setAttribute('viewBox', '0 0 1024 1024');
    svg.setAttribute('aria-hidden', 'true');
    const defs = sel('defs');
    const g = sel('g');
    g.setAttribute('transform', 'scale(1, -1) translate(0, -900)');

    for (let i = 0; i < n; i++) {
      const cp = sel('clipPath');
      cp.setAttribute('id', 'stclip_' + my + '_' + i);
      const cpp = sel('path');
      cpp.setAttribute('d', data.s[i]);
      cp.appendChild(cpp);
      defs.appendChild(cp);
    }
    for (let i = 0; i < n; i++) {
      const gh = sel('path', 'st-ghost');
      gh.setAttribute('d', data.s[i]);
      g.appendChild(gh);
    }
    const inks = [];
    for (let i = 0; i < n; i++) {
      const ink = sel('path', 'st-ink');
      ink.setAttribute('d', data.s[i]);
      g.appendChild(ink);
      inks.push(ink);
    }
    const meds = [], medGs = [];
    for (let i = 0; i < n; i++) {
      const mg = sel('g');
      mg.setAttribute('clip-path', 'url(#stclip_' + my + '_' + i + ')');
      mg.style.display = 'none';
      const mp = sel('path', 'st-med');
      mp.setAttribute('d', dPolyline(data.m[i]));
      mg.appendChild(mp);
      g.appendChild(mg);
      meds.push(mp);
      medGs.push(mg);
    }
    svg.appendChild(defs);
    svg.appendChild(g);
    box.appendChild(svg);

    const nums = el('div', 'st-nums');
    const numEls = [];
    for (let i = 0; i < n; i++) {
      const sp = el('span', 'st-num');
      sp.textContent = String(i + 1);
      sp.style.left = (data.m[i][0][0] / 10.24) + '%';
      sp.style.top = ((900 - data.m[i][0][1]) / 10.24) + '%';
      nums.appendChild(sp);
      numEls.push(sp);
    }
    box.appendChild(nums);
    stage.appendChild(box);

    const bar = el('div', 'st-bar');
    const count = el('span', 'st-count');
    const ctl = el('div', 'st-ctl');
    const bPrev = iconBtn('prev', '이전 획');
    const bPlay = iconBtn('play', '재생');
    const bNext = iconBtn('next', '다음 획');
    const bReplay = iconBtn('replay', '처음부터');
    ctl.appendChild(bPrev);
    ctl.appendChild(bPlay);
    ctl.appendChild(bNext);
    ctl.appendChild(bReplay);
    bar.appendChild(count);
    bar.appendChild(ctl);
    stage.appendChild(bar);

    const lens = data.m.map(polyLen);
    const durs = lens.map(function (len) { return Math.max(420, Math.min(1500, 320 + len * 1.25)); });

    let idx = 0, progress = 0, playing = false, raf = 0, lastTs = 0;

    function drawPlayIcon() {
      bPlay.innerHTML = iconSvg(playing ? 'pause' : 'play');
      bPlay.setAttribute('aria-label', playing ? '일시정지' : '재생');
    }
    function sync() {
      for (let i = 0; i < n; i++) {
        inks[i].classList.toggle('on', i < idx);
        numEls[i].className = 'st-num' + (i < idx ? ' done' : (i === idx && idx < n ? ' cur' : ''));
      }
      for (let i = 0; i < n; i++) medGs[i].style.display = (i === idx && idx < n && progress > 0) ? '' : 'none';
      if (idx < n && progress > 0) {
        const L = Math.max(1, lens[idx]);
        meds[idx].style.strokeDasharray = L + ' ' + L;
        meds[idx].style.strokeDashoffset = String(L * (1 - progress));
      }
      count.textContent = Math.min(n, idx + 1) + ' / ' + n + '획';
    }
    function tick(ts) {
      if (!playing) return;
      if (!lastTs) lastTs = ts;
      const dt = Math.max(0, Math.min(90, ts - lastTs));
      lastTs = ts;
      if (idx >= n) { playing = false; progress = 0; drawPlayIcon(); sync(); return; }
      progress += dt / durs[idx];
      if (progress >= 1) {
        progress = 0;
        idx++;
        if (idx >= n) {
          idx = n;
          playing = false;
          drawPlayIcon();
          sync();
          if (opts.onDone) opts.onDone();
          return;
        }
      }
      sync();
      raf = requestAnimationFrame(tick);
    }
    function play() {
      if (playing) return;
      if (idx >= n) { idx = 0; progress = 0; }
      playing = true;
      lastTs = 0;
      drawPlayIcon();
      sync();
      raf = requestAnimationFrame(tick);
    }
    function pause() {
      if (!playing) return;
      playing = false;
      cancelAnimationFrame(raf);
      drawPlayIcon();
    }
    function next() { pause(); if (idx < n) { progress = 0; idx++; } sync(); }
    function prev() { pause(); if (progress > 0) { progress = 0; } else if (idx > 0) { idx--; } sync(); }
    function replay() { pause(); idx = 0; progress = 0; play(); }

    bPlay.addEventListener('click', function () { if (playing) pause(); else play(); });
    bNext.addEventListener('click', next);
    bPrev.addEventListener('click', prev);
    bReplay.addEventListener('click', replay);

    sync();
    setTimeout(function () { if (stage.isConnected) play(); }, 300);

    return { pause: pause, play: play, destroy: pause };
  }

  /* ---------------- 따라쓰기 판 ---------------- */
  const WHY = {
    start: '1번 표시에서 시작해요',
    dir: '화살표 방향으로 그어요',
    short: '끝까지 길게 그어요',
    end: '화살표 끝까지 그어요',
    far: '점선을 따라 그어요'
  };

  function cumOf(m) {
    const c = [0];
    for (let i = 1; i < m.length; i++) c.push(c[i - 1] + Math.hypot(m[i][0] - m[i - 1][0], m[i][1] - m[i - 1][1]));
    return c;
  }
  function project(pt, m, cum) {
    const total = cum[cum.length - 1] || 1;
    if (m.length === 1) return { d: Math.hypot(pt[0] - m[0][0], pt[1] - m[0][1]), t: 0 };
    let best = { d: Infinity, t: 0 };
    for (let i = 1; i < m.length; i++) {
      const ax = m[i - 1][0], ay = m[i - 1][1];
      const vx = m[i][0] - ax, vy = m[i][1] - ay;
      const L2 = vx * vx + vy * vy || 1;
      let u = ((pt[0] - ax) * vx + (pt[1] - ay) * vy) / L2;
      u = Math.max(0, Math.min(1, u));
      const px = ax + vx * u, py = ay + vy * u;
      const d = Math.hypot(pt[0] - px, pt[1] - py);
      if (d < best.d) best = { d: d, t: (cum[i - 1] + Math.sqrt(L2) * u) / total };
    }
    return best;
  }
  function evalStroke(pts, m) {
    if (!pts || !pts.length) return { ok: false, why: 'start' };
    const cum = cumOf(m);
    const total = cum[cum.length - 1] || 0;
    const ps = project(pts[0], m, cum);
    const pe = project(pts[pts.length - 1], m, cum);
    let sum = 0, cnt = 0, prevT = -1, back = 0, samples = 0, traveled = 0;
    for (let i = 0; i < pts.length; i++) {
      const pr = project(pts[i], m, cum);
      if (i % 2 === 0) { sum += pr.d; cnt++; }
      if (i % 3 === 0) {
        samples++;
        if (prevT >= 0 && pr.t < prevT - 0.2) back++;
        if (pr.t > prevT) prevT = pr.t;
      }
      if (i > 0) traveled += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
    }
    const avg = sum / Math.max(1, cnt);
    if (total < 175) {
      // 짧은 획·점: 표시 근처를 찍거나 짧게 긋기
      if (Math.min(ps.d, pe.d) < 230 || avg < 200) return { ok: true };
      return { ok: false, why: 'far' };
    }
    if (ps.d > 280) return { ok: false, why: 'start' };
    if (ps.t > 0.5) return { ok: false, why: 'dir' };
    if (pe.t < 0.55) return { ok: false, why: 'short' };
    if (pe.d > 300) return { ok: false, why: 'end' };
    if (traveled < total * 0.35) return { ok: false, why: 'short' };
    if (avg > 200) return { ok: false, why: 'far' };
    if (back > Math.max(2, samples * 0.3)) return { ok: false, why: 'dir' };
    return { ok: true };
  }

  function mountTrace(canvas, char, opts) {
    opts = opts || {};
    const data = DATA[char];
    if (!data) return null;
    const n = data.s.length;
    const medians = data.m;
    const ctx = canvas.getContext('2d');
    const dpr = Math.min(window.devicePixelRatio || 1, 3);
    const rect = canvas.getBoundingClientRect();
    const cssW = Math.max(220, Math.round(rect.width || 300));
    canvas.style.height = cssW + 'px';
    canvas.width = Math.round(cssW * dpr);
    canvas.height = Math.round(cssW * dpr);
    const S = canvas.width / 1024;
    const accent = opts.color || '#EB5A41';
    const canPath = typeof Path2D !== 'undefined';
    const paths = canPath ? data.s.map(function (d) { return new Path2D(d); }) : null;
    const lens = medians.map(polyLen);

    let idx = 0;
    let attempt = [];
    let drawing = false;
    let complete = false;

    function msg(text, kind) {
      if (!opts.msgEl) return;
      opts.msgEl.textContent = text || '';
      opts.msgEl.className = 'trace-msg' + (kind ? ' ' + kind : '');
    }
    function unitSpace() { ctx.setTransform(S, 0, 0, -S, 0, 900 * S); }
    function pixelSpace() { ctx.setTransform(1, 0, 0, 1, 0, 0); }

    function arrowHead(m, size) {
      const a = m[m.length - 2], b = m[m.length - 1];
      let vx = b[0] - a[0], vy = b[1] - a[1];
      const L = Math.hypot(vx, vy) || 1;
      vx /= L;
      vy /= L;
      const nx = -vy, ny = vx;
      ctx.beginPath();
      ctx.moveTo(b[0] + vx * size * 1.1, b[1] + vy * size * 1.1);
      ctx.lineTo(b[0] + nx * size * 0.6, b[1] + ny * size * 0.6);
      ctx.lineTo(b[0] - nx * size * 0.6, b[1] - ny * size * 0.6);
      ctx.closePath();
      ctx.fill();
    }

    function redraw() {
      pixelSpace();
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      unitSpace();
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';

      ctx.strokeStyle = '#edf0ea';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(1024 / 3, -124); ctx.lineTo(1024 / 3, 900);
      ctx.moveTo(2048 / 3, -124); ctx.lineTo(2048 / 3, 900);
      ctx.moveTo(0, 900 - 1024 / 3); ctx.lineTo(1024, 900 - 1024 / 3);
      ctx.moveTo(0, 900 - 2048 / 3); ctx.lineTo(1024, 900 - 2048 / 3);
      ctx.stroke();

      if (canPath) {
        ctx.fillStyle = '#e6eae3';
        for (let i = 0; i < n; i++) ctx.fill(paths[i]);
        ctx.fillStyle = accent;
        for (let i = 0; i < idx && i < n; i++) ctx.fill(paths[i]);
      } else {
        pixelSpace();
        ctx.fillStyle = 'rgba(19,60,60,0.12)';
        ctx.font = '600 ' + Math.round(canvas.width * 0.6) + 'px serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(char, canvas.width / 2, canvas.height / 2);
        unitSpace();
      }

      if (!complete && idx < n) {
        const m = medians[idx];
        ctx.strokeStyle = accent;
        ctx.globalAlpha = 0.42;
        ctx.lineWidth = 26;
        ctx.setLineDash([34, 26]);
        ctx.beginPath();
        ctx.moveTo(m[0][0], m[0][1]);
        for (let i = 1; i < m.length; i++) ctx.lineTo(m[i][0], m[i][1]);
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.globalAlpha = 1;
        ctx.fillStyle = accent;
        if (lens[idx] > 120) arrowHead(m, 70);
      }

      if (attempt.length) {
        ctx.strokeStyle = accent;
        ctx.globalAlpha = 0.95;
        ctx.lineWidth = 44;
        ctx.beginPath();
        ctx.moveTo(attempt[0][0], attempt[0][1]);
        for (let i = 1; i < attempt.length; i++) ctx.lineTo(attempt[i][0], attempt[i][1]);
        if (attempt.length === 1) ctx.lineTo(attempt[0][0] + 1, attempt[0][1]);
        ctx.stroke();
        ctx.globalAlpha = 1;
      }

      pixelSpace();
      for (let i = 0; i < n; i++) {
        const cx = medians[i][0][0] * S;
        const cy = (900 - medians[i][0][1]) * S;
        const r = Math.max(13 * dpr, 44 * S);
        const active = complete || i <= idx;
        ctx.beginPath();
        ctx.arc(cx, cy, r, 0, Math.PI * 2);
        ctx.fillStyle = active ? accent : '#ffffff';
        ctx.fill();
        if (!active) {
          ctx.strokeStyle = '#c9d2cb';
          ctx.lineWidth = 2 * dpr;
          ctx.stroke();
        }
        ctx.fillStyle = active ? '#ffffff' : '#7c8884';
        ctx.font = '800 ' + Math.round(r * 1.15) + 'px Pretendard, -apple-system, sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(String(i + 1), cx, cy + r * 0.04);
      }
    }

    function toUnit(e) {
      const r = canvas.getBoundingClientRect();
      return [((e.clientX - r.left) / r.width) * 1024, 900 - ((e.clientY - r.top) / r.height) * 1024];
    }

    function finishAttempt() {
      if (!drawing) return;
      drawing = false;
      const pts = attempt.slice();
      attempt = [];
      if (complete) { redraw(); return; }
      const res = evalStroke(pts, medians[idx]);
      if (res.ok) {
        idx++;
        if (idx >= n) {
          complete = true;
          redraw();
          msg('완성!', 'ok');
          if (opts.onDone) opts.onDone();
        } else {
          redraw();
          msg('좋아요! ' + (idx + 1) + '번 획을 써요', 'ok');
        }
      } else {
        redraw();
        msg(WHY[res.why] || '다시 그어요', 'miss');
      }
    }

    canvas.addEventListener('pointerdown', function (e) {
      if (complete) return;
      e.preventDefault();
      try { canvas.setPointerCapture(e.pointerId); } catch (err) {}
      drawing = true;
      attempt = [toUnit(e)];
      redraw();
    });
    canvas.addEventListener('pointermove', function (e) {
      if (!drawing) return;
      e.preventDefault();
      const p = toUnit(e);
      const last = attempt[attempt.length - 1];
      if (Math.hypot(p[0] - last[0], p[1] - last[1]) > 8) { attempt.push(p); redraw(); }
    });
    canvas.addEventListener('pointerup', function (e) { e.preventDefault(); finishAttempt(); });
    canvas.addEventListener('pointercancel', function () { drawing = false; attempt = []; redraw(); });

    function undo() {
      if (idx > 0) { idx--; complete = false; attempt = []; redraw(); msg(''); }
    }
    function clear() {
      idx = 0; complete = false; attempt = []; drawing = false; redraw(); msg('');
    }

    redraw();
    return { undo: undo, clear: clear, isComplete: function () { return complete; } };
  }

  window.StrokeLab = { mountAnim: mountAnim, mountTrace: mountTrace, has: function (c) { return !!DATA[c]; } };
})();
