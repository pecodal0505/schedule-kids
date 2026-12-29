/* 아이들 일정 앱 — 발음 재생: 로컬 mp3 스프라이트(audio.js) + 실패 시 speechSynthesis 폴백 */
(function () {
  'use strict';
  const CLIPS = window.AUDIO_CLIPS || {};
  const sprites = {};
  let current = null;

  function getSprite(name) {
    if (sprites[name]) return sprites[name];
    const def = CLIPS[name];
    if (!def) return null;
    const el = new Audio();
    el.preload = 'auto';
    el.src = def.src;
    const sp = { name: name, el: el, def: def };
    el.addEventListener('timeupdate', function () {
      if (!current || current.el !== el) return;
      const r = def.clips[current.key];
      if (!r) return;
      if (el.currentTime >= r[1] - 0.03) { stop(true); return; }
      if (el.currentTime < r[0] - 0.4) {
        current.tries = (current.tries || 0) + 1;
        if (current.tries <= 6) { try { el.currentTime = r[0]; } catch (e) {} }
      }
    });
    el.addEventListener('ended', function () { if (current && current.el === el) stop(true); });
    el.addEventListener('error', function () {
      if (!current || current.el !== el) return;
      const c = current;
      stop(false);
      fallback(c.opts);
    });
    sprites[name] = sp;
    try { el.load(); } catch (e) {}
    return sp;
  }

  function speak(text, lang) {
    try {
      if (!('speechSynthesis' in window)) return false;
      const synth = window.speechSynthesis;
      synth.cancel();
      const u = new SpeechSynthesisUtterance(text);
      u.lang = lang || 'en-US';
      u.rate = 0.95;
      const voices = (synth.getVoices && synth.getVoices()) || [];
      const want = (lang || 'en-US').toLowerCase();
      let v = voices.filter(function (x) { return x.lang && x.lang.toLowerCase().replace('_', '-') === want; })[0];
      if (!v) v = voices.filter(function (x) { return x.lang && x.lang.toLowerCase().indexOf(want.slice(0, 2)) === 0; })[0];
      if (v) u.voice = v;
      synth.speak(u);
      return true;
    } catch (e) { return false; }
  }

  function fallback(opts) {
    if (opts && opts.text && speak(opts.text, opts.lang)) {
      if (opts.onEnd) opts.onEnd();
      return;
    }
    if (opts && opts.onFail) opts.onFail();
  }

  function stop(notify) {
    if (!current) return;
    const c = current;
    current = null;
    try { c.el.pause(); } catch (e) {}
    if (notify && c.opts && c.opts.onEnd) c.opts.onEnd();
  }

  function play(name, key, opts) {
    const sp = getSprite(name);
    const range = sp && sp.def.clips ? sp.def.clips[key] : null;
    if (!sp || !range) { fallback(opts); return false; }
    stop(true);
    const el = sp.el;
    current = { name: name, key: key, el: el, opts: opts || {}, tries: 0 };
    try {
      if (el.readyState >= 1) el.currentTime = range[0];
      else {
        el.addEventListener('loadedmetadata', function once() {
          el.removeEventListener('loadedmetadata', once);
          if (current && current.el === el) { try { el.currentTime = range[0]; } catch (e) {} }
        });
      }
      const p = el.play();
      if (p && p.catch) {
        p.catch(function () {
          if (current && current.el === el) {
            const c = current;
            stop(false);
            fallback(c.opts);
          }
        });
      }
    } catch (e) {
      stop(false);
      fallback(opts);
      return false;
    }
    return true;
  }

  function preload() {
    Object.keys(CLIPS).forEach(function (k) { getSprite(k); });
  }

  window.Sound = {
    play: play,
    preload: preload,
    speak: speak,
    stop: function () {
      stop(true);
      try { if ('speechSynthesis' in window) window.speechSynthesis.cancel(); } catch (e) {}
    }
  };
})();
