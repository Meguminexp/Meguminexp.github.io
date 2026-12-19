/* ==========================================================
   The Tree of Us — shared piano sample bank
   One AudioContext + one decoded sample cache shared by the
   chapter carols (01-05) and The Winter Ribbon (06). This keeps
   the first visit to chapter 6 instant and avoids opening a
   second AudioContext on stricter mobile browsers.
   ========================================================== */
(function () {
  'use strict';

  var BASE = 'assets/winter-ribbon/samples/';
  var SAMPLE_NOTES = [
    { midi: 36, file: 'C2.mp3' }, { midi: 39, file: 'Ds2.mp3' }, { midi: 42, file: 'Fs2.mp3' },
    { midi: 45, file: 'A2.mp3' }, { midi: 48, file: 'C3.mp3' }, { midi: 51, file: 'Ds3.mp3' },
    { midi: 54, file: 'Fs3.mp3' }, { midi: 57, file: 'A3.mp3' }, { midi: 60, file: 'C4.mp3' },
    { midi: 63, file: 'Ds4.mp3' }, { midi: 66, file: 'Fs4.mp3' }, { midi: 69, file: 'A4.mp3' },
    { midi: 72, file: 'C5.mp3' }, { midi: 75, file: 'Ds5.mp3' }, { midi: 78, file: 'Fs5.mp3' },
    { midi: 81, file: 'A5.mp3' }, { midi: 84, file: 'C6.mp3' }
  ];

  var piano = {
    ctx: null,
    buffers: {},
    loadingPromise: null,
    loaded: 0,
    done: false,
    useSynth: false,
    listeners: []
  };

  function notify() {
    var snapshot = getState();
    piano.listeners.slice().forEach(function (fn) {
      try { fn(snapshot); } catch (e) {}
    });
  }

  function getContext() {
    if (piano.ctx) return piano.ctx;
    var Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) {
      piano.done = true;
      piano.useSynth = true;
      return null;
    }
    try {
      piano.ctx = new Ctx();
    } catch (e) {
      piano.ctx = null;
      piano.done = true;
      piano.useSynth = true;
      return null;
    }
    return piano.ctx;
  }

  function ensureRunning() {
    var ctx = getContext();
    if (!ctx) return null;
    if (ctx.state === 'suspended') {
      try {
        var p = ctx.resume();
        if (p && p.catch) p.catch(function () {});
      } catch (e) {}
    }
    return ctx;
  }

  function loadOne(ctx, s, attempt) {
    return fetch(BASE + s.file, { cache: 'force-cache' })
      .then(function (res) { if (!res.ok) throw new Error('HTTP ' + res.status); return res.arrayBuffer(); })
      .then(function (arr) { return new Promise(function (resolve, reject) { ctx.decodeAudioData(arr, resolve, reject); }); })
      .then(function (buf) {
        piano.buffers[s.midi] = buf;
        piano.loaded++;
        notify();
        return true;
      })
      .catch(function (err) {
        if (attempt < 2) {
          return new Promise(function (resolve) { setTimeout(resolve, 120 * (attempt + 1)); })
            .then(function () { return loadOne(ctx, s, attempt + 1); });
        }
        console.warn('Tou piano: sample load failed for ' + s.file, err);
        return false;
      });
  }

  function loadSamples(onProgress) {
    if (typeof onProgress === 'function') {
      piano.listeners.push(onProgress);
      try { onProgress(getState()); } catch (e) {}
    }
    function release() {
      if (typeof onProgress === 'function') {
        var idx = piano.listeners.indexOf(onProgress);
        if (idx >= 0) piano.listeners.splice(idx, 1);
      }
    }
    if (piano.done) {
      release();
      return Promise.resolve(piano.loaded);
    }
    if (piano.loadingPromise) {
      // If another engine is already loading, its promise resolves with the shared bank.
      return piano.loadingPromise.then(function (n) { release(); return n; });
    }
    var ctx = getContext();
    if (!ctx) {
      piano.done = true;
      piano.useSynth = true;
      notify();
      release();
      return Promise.resolve(0);
    }
    piano.loadingPromise = (async function () {
      var queue = SAMPLE_NOTES.slice();
      var workers = [];
      for (var w = 0; w < 3; w++) {
        workers.push((async function () {
          while (queue.length) {
            var next = queue.shift();
            await loadOne(ctx, next, 0);
          }
        })());
      }
      await Promise.all(workers);
      piano.done = true;
      piano.useSynth = Object.keys(piano.buffers).length === 0;
      piano.loadingPromise = null;
      notify();
      return piano.loaded;
    })();
    return piano.loadingPromise.then(function (n) { release(); return n; });
  }

  // Call from a real user gesture so the shared AudioContext starts unlocked.
  function warm() {
    var ctx = ensureRunning();
    if (!ctx) return Promise.resolve(0);
    return loadSamples();
  }

  function getState() {
    return {
      ctx: piano.ctx,
      ctxState: piano.ctx ? piano.ctx.state : null,
      samplesLoaded: piano.done,
      samplesBuffered: Object.keys(piano.buffers).length,
      loaded: piano.loaded,
      total: SAMPLE_NOTES.length,
      loading: !!piano.loadingPromise,
      useSynth: piano.useSynth
    };
  }

  window.TouPiano = {
    SAMPLE_NOTES: SAMPLE_NOTES,
    buffers: function () { return piano.buffers; },
    getContext: getContext,
    ensureRunning: ensureRunning,
    loadSamples: loadSamples,
    warm: warm,
    getState: getState,
    nearestSample: function (midi) {
      var best = null, bestDist = 1e9;
      SAMPLE_NOTES.forEach(function (s) {
        if (!piano.buffers[s.midi]) return;
        var d = Math.abs(s.midi - midi);
        if (d < bestDist) { bestDist = d; best = s; }
      });
      return best;
    },
    _debug: piano
  };
})();
