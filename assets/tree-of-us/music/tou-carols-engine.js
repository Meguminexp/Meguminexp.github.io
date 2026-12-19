/* ==========================================================
   The Tree of Us — Chapter Carols player
   Plays the original looping Christmas cues for chapters 01-05
   from window.TOU_CAROLS_SCORE with the local Salamander piano
   samples (shared with The Winter Ribbon) plus small original
   synth voices for celesta, pad and sleigh shimmer.
   Chapter 06 (The Winter Ribbon) keeps its own full player.
   ========================================================== */
(function () {
  'use strict';
  var SCORE = window.TOU_CAROLS_SCORE;
  if (!SCORE) return;

  var BASE = 'assets/winter-ribbon/samples/';
  var TP = window.TouPiano || null;
  var SAMPLE_NOTES = (TP && TP.SAMPLE_NOTES) || [
    { midi: 36, file: 'C2.mp3' }, { midi: 39, file: 'Ds2.mp3' }, { midi: 42, file: 'Fs2.mp3' },
    { midi: 45, file: 'A2.mp3' }, { midi: 48, file: 'C3.mp3' }, { midi: 51, file: 'Ds3.mp3' },
    { midi: 54, file: 'Fs3.mp3' }, { midi: 57, file: 'A3.mp3' }, { midi: 60, file: 'C4.mp3' },
    { midi: 63, file: 'Ds4.mp3' }, { midi: 66, file: 'Fs4.mp3' }, { midi: 69, file: 'A4.mp3' },
    { midi: 72, file: 'C5.mp3' }, { midi: 75, file: 'Ds5.mp3' }, { midi: 78, file: 'Fs5.mp3' },
    { midi: 81, file: 'A5.mp3' }, { midi: 84, file: 'C6.mp3' }
  ];

  var audio = {
    ctx: null,
    master: null,
    convolver: null,
    buffers: TP ? TP.buffers() : {},
    samplesLoaded: false,
    useSynth: false,
    loadingPromise: null,
    noiseBuffer: null
  };

  var state = {
    key: null,
    status: 'idle', // idle | loading | playing
    token: 0,
    session: null,
    playStartCtxTime: 0,
    eventIdx: 0,
    loopIdx: 0,
    schedulerTimer: 0,
    suspendedForHidden: false,
    lastError: null
  };

  function emit() {
    try {
      document.dispatchEvent(new CustomEvent('tou:musicchange', { detail: getState() }));
    } catch (e) {}
  }

  function nowSec() {
    if (audio.ctx) return audio.ctx.currentTime;
    return (window.performance && performance.now ? performance.now() : Date.now()) / 1000;
  }

  function makeImpulse(ctx, seconds, decay) {
    var rate = ctx.sampleRate;
    var len = Math.floor(rate * seconds);
    var buf = ctx.createBuffer(2, len, rate);
    var seed = 20261217;
    function rnd() { seed = (seed * 16807) % 2147483647; return (seed / 2147483647) * 2 - 1; }
    for (var ch = 0; ch < 2; ch++) {
      var data = buf.getChannelData(ch);
      for (var i = 0; i < len; i++) {
        var t = i / len;
        data[i] = rnd() * Math.pow(1 - t, decay) * (1 - Math.exp(-i / 160));
      }
    }
    return buf;
  }

  function ensureContext() {
    if (audio.ctx) return audio.ctx;
    var Ctx = window.AudioContext || window.webkitAudioContext;
    var ctx = TP ? TP.ensureRunning() : (Ctx ? new Ctx() : null);
    if (!ctx) return null;
    var master = ctx.createGain();
    master.gain.value = 1;
    var comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -20;
    comp.knee.value = 20;
    comp.ratio.value = 3;
    comp.attack.value = 0.008;
    comp.release.value = 0.25;
    var conv = ctx.createConvolver();
    conv.buffer = makeImpulse(ctx, 2.8, 2.6);
    master.connect(comp);
    comp.connect(ctx.destination);
    conv.connect(master);
    audio.ctx = ctx;
    audio.master = master;
    audio.convolver = conv;
    return ctx;
  }

  function ensureNoiseBuffer() {
    if (audio.noiseBuffer || !audio.ctx) return audio.noiseBuffer;
    var ctx = audio.ctx;
    var len = Math.floor(ctx.sampleRate * 1.2);
    var buf = ctx.createBuffer(1, len, ctx.sampleRate);
    var data = buf.getChannelData(0);
    var seed = 918273;
    for (var i = 0; i < len; i++) {
      seed = (seed * 16807) % 2147483647;
      data[i] = (seed / 2147483647) * 2 - 1;
    }
    audio.noiseBuffer = buf;
    return buf;
  }

  // ------------------------------------------------------------------
  // Sample loading (same local Salamander subset used by Winter Ribbon)
  // ------------------------------------------------------------------
  function syncSharedSamples() {
    if (!TP) return;
    var ts = TP.getState();
    audio.buffers = TP.buffers();
    if (ts.samplesLoaded) {
      audio.samplesLoaded = true;
      audio.useSynth = ts.useSynth;
    }
  }

  function loadSamples() {
    syncSharedSamples();
    if (audio.samplesLoaded) return Promise.resolve();
    if (audio.loadingPromise) return audio.loadingPromise;
    if (TP) {
      audio.loadingPromise = TP.loadSamples(function () {
        audio.buffers = TP.buffers();
        emit();
      }).then(function () {
        var ts = TP.getState();
        audio.buffers = TP.buffers();
        audio.samplesLoaded = true;
        audio.useSynth = ts.useSynth;
        audio.loadingPromise = null;
        emit();
      });
      return audio.loadingPromise;
    }
    var ctx = audio.ctx;
    if (!ctx) {
      audio.samplesLoaded = true;
      audio.useSynth = true;
      return Promise.resolve();
    }
    var loaded = 0;
    function loadOne(s, attempt) {
      return fetch(BASE + s.file, { cache: 'force-cache' })
        .then(function (res) { if (!res.ok) throw new Error('HTTP ' + res.status); return res.arrayBuffer(); })
        .then(function (arr) { return new Promise(function (resolve, reject) { ctx.decodeAudioData(arr, resolve, reject); }); })
        .then(function (buf) {
          audio.buffers[s.midi] = buf;
          loaded++;
          emit();
          return true;
        })
        .catch(function (err) {
          if (attempt < 1) {
            return new Promise(function (resolve) { setTimeout(resolve, 180); }).then(function () { return loadOne(s, attempt + 1); });
          }
          console.warn('Tree carols: sample load failed for ' + s.file, err);
          return false;
        });
    }
    audio.loadingPromise = (async function () {
      var queue = SAMPLE_NOTES.slice();
      var workers = [];
      for (var w = 0; w < 3; w++) {
        workers.push((async function () {
          while (queue.length) {
            var next = queue.shift();
            await loadOne(next, 0);
          }
        })());
      }
      await Promise.all(workers);
      audio.samplesLoaded = true;
      audio.useSynth = Object.keys(audio.buffers).length === 0;
      audio.loadingPromise = null;
      emit();
    })();
    return audio.loadingPromise;
  }

  function nearestSample(midi) {
    var best = null;
    var bestDist = 1e9;
    SAMPLE_NOTES.forEach(function (s) {
      if (!audio.buffers[s.midi]) return;
      var d = Math.abs(s.midi - midi);
      if (d < bestDist) { bestDist = d; best = s; }
    });
    return best;
  }

  // ------------------------------------------------------------------
  // Per-playback session with its own fade-able dry/wet sends
  // ------------------------------------------------------------------
  function makeSession(cue) {
    var ctx = audio.ctx;
    var dry = ctx.createGain();
    var wet = ctx.createGain();
    dry.connect(audio.master);
    wet.connect(audio.convolver);
    var start = state.playStartCtxTime;
    dry.gain.setValueAtTime(0.0001, start);
    wet.gain.setValueAtTime(0.0001, start);
    dry.gain.linearRampToValueAtTime(0.86, start + 0.35);
    wet.gain.linearRampToValueAtTime(0.16, start + 0.35);
    return { dry: dry, wet: wet, sources: new Set() };
  }

  function track(sess, src) {
    if (!sess) return;
    sess.sources.add(src);
    src.onended = function () {
      sess.sources.delete(src);
      try { src.disconnect(); } catch (e) {}
    };
  }

  function fadeOutSession(sess) {
    if (!sess || !audio.ctx) return;
    var ctx = audio.ctx;
    var now = ctx.currentTime;
    try {
      [sess.dry, sess.wet].forEach(function (g) {
        g.gain.cancelScheduledValues(now);
        g.gain.setTargetAtTime(0.0001, now, 0.04);
      });
    } catch (e) {}
    setTimeout(function () {
      sess.sources.forEach(function (src) {
        try { src.stop(); } catch (e) {}
      });
      sess.sources.clear();
      try { sess.dry.disconnect(); } catch (e) {}
      try { sess.wet.disconnect(); } catch (e) {}
    }, 240);
  }

  // ------------------------------------------------------------------
  // Voices
  // ------------------------------------------------------------------
  function synthPiano(ev, when, sess) {
    var ctx = audio.ctx;
    var f0 = 440 * Math.pow(2, (ev.midi - 69) / 12);
    var peak = Math.max(0.004, ev.vel * 0.40);
    var rel = when + Math.max(0.16, ev.d);
    var out = ctx.createGain();
    out.gain.setValueAtTime(0.0001, when);
    out.gain.exponentialRampToValueAtTime(peak, when + 0.008);
    out.gain.setValueAtTime(peak, rel);
    out.gain.exponentialRampToValueAtTime(0.0001, rel + 0.55);
    out.connect(sess.dry);
    out.connect(sess.wet);
    var partials = [1, 2, 3, 4, 5, 6];
    var amps = [0.46, 0.21, 0.11, 0.065, 0.036, 0.02];
    partials.forEach(function (n, i) {
      var o = ctx.createOscillator();
      var g = ctx.createGain();
      o.type = 'sine';
      o.frequency.value = f0 * n * (1 + 0.0004 * n * n);
      g.gain.setValueAtTime(amps[i], when);
      g.gain.exponentialRampToValueAtTime(0.0001, rel + 0.55);
      o.connect(g);
      g.connect(out);
      o.start(when);
      o.stop(rel + 0.65);
      track(sess, o);
    });
  }

  function schedulePiano(ev, when, sess) {
    var ctx = audio.ctx;
    var sample = nearestSample(ev.midi);
    var buf = sample && audio.buffers[sample.midi];
    if (!buf) { synthPiano(ev, when, sess); return; }
    var src = ctx.createBufferSource();
    src.buffer = buf;
    src.playbackRate.value = Math.pow(2, (ev.midi - sample.midi) / 12);
    var g = ctx.createGain();
    var peak = Math.max(0.005, ev.vel * 0.52);
    var rel = when + Math.max(0.12, ev.d);
    var tail = 0.52;
    g.gain.setValueAtTime(0.0001, when);
    g.gain.exponentialRampToValueAtTime(peak, when + 0.008);
    g.gain.setValueAtTime(peak, rel);
    g.gain.exponentialRampToValueAtTime(0.0001, rel + tail);
    src.connect(g);
    g.connect(sess.dry);
    g.connect(sess.wet);
    try {
      src.start(when);
      src.stop(rel + tail + 0.05);
    } catch (e) { return; }
    track(sess, src);
  }

  function scheduleBell(ev, when, sess) {
    var ctx = audio.ctx;
    var f0 = 440 * Math.pow(2, (ev.midi - 69) / 12);
    var peak = Math.max(0.002, ev.vel * 0.30);
    var decay = Math.min(2.2, 1.35 + (ev.d || 0.5) * 0.35);
    var out = ctx.createGain();
    out.gain.setValueAtTime(0.0001, when);
    out.gain.exponentialRampToValueAtTime(peak, when + 0.004);
    out.gain.exponentialRampToValueAtTime(0.0001, when + decay);
    out.connect(sess.dry);
    out.connect(sess.wet);
    var partials = [[1, 1], [2.756, 0.30], [5.404, 0.12], [8.933, 0.045]];
    partials.forEach(function (p, i) {
      var o = ctx.createOscillator();
      var g = ctx.createGain();
      o.type = 'sine';
      o.frequency.value = f0 * p[0];
      g.gain.setValueAtTime(p[1], when);
      g.gain.exponentialRampToValueAtTime(0.0001, when + decay * (1 - i * 0.12));
      o.connect(g);
      g.connect(out);
      o.start(when);
      o.stop(when + decay + 0.06);
      track(sess, o);
    });
  }

  function schedulePad(ev, when, sess) {
    var ctx = audio.ctx;
    var f0 = 440 * Math.pow(2, (ev.midi - 69) / 12);
    var peak = Math.max(0.0015, ev.vel * 0.050);
    var rel = when + Math.max(0.5, ev.d);
    var out = ctx.createGain();
    var lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 1050;
    lp.Q.value = 0.35;
    out.gain.setValueAtTime(0.0001, when);
    out.gain.linearRampToValueAtTime(peak, when + 0.55);
    out.gain.setValueAtTime(peak, rel);
    out.gain.exponentialRampToValueAtTime(0.0001, rel + 0.75);
    lp.connect(out);
    out.connect(sess.dry);
    out.connect(sess.wet);
    [[1, 1], [2, 0.22], [1.0025, 0.35]].forEach(function (p) {
      var o = ctx.createOscillator();
      var g = ctx.createGain();
      o.type = 'sine';
      o.frequency.value = f0 * p[0];
      g.gain.value = p[1] * 0.5;
      o.connect(g);
      g.connect(lp);
      o.start(when);
      o.stop(rel + 0.9);
      track(sess, o);
    });
  }

  function scheduleSleigh(ev, when, sess) {
    var ctx = audio.ctx;
    var buf = ensureNoiseBuffer();
    if (!buf) return;
    var src = ctx.createBufferSource();
    src.buffer = buf;
    src.loop = true;
    var hp = ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.value = 4200;
    hp.Q.value = 0.6;
    var bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = 6600;
    bp.Q.value = 0.9;
    var g = ctx.createGain();
    var peak = Math.max(0.001, ev.vel * 0.22);
    var dur = Math.min(0.55, Math.max(0.2, ev.d || 0.32));
    g.gain.setValueAtTime(0.0001, when);
    g.gain.linearRampToValueAtTime(peak, when + 0.012);
    g.gain.exponentialRampToValueAtTime(peak * 0.35, when + dur * 0.45);
    g.gain.exponentialRampToValueAtTime(0.0001, when + dur);
    src.connect(hp);
    hp.connect(bp);
    bp.connect(g);
    g.connect(sess.dry);
    g.connect(sess.wet);
    try {
      src.start(when);
      src.stop(when + dur + 0.05);
    } catch (e) { return; }
    track(sess, src);
  }

  function scheduleEvent(ev, when, sess) {
    if (!sess || !audio.ctx) return;
    switch (ev.inst) {
      case 'piano': schedulePiano(ev, when, sess); break;
      case 'bell': scheduleBell(ev, when, sess); break;
      case 'pad': schedulePad(ev, when, sess); break;
      case 'sleigh': scheduleSleigh(ev, when, sess); break;
      default: break;
    }
  }

  // ------------------------------------------------------------------
  // Scheduler & loop timeline
  // ------------------------------------------------------------------
  function pump() {
    if (state.status !== 'playing') return;
    var cue = SCORE.cues[state.key];
    if (!cue) return;
    var ctx = audio.ctx;
    var now = nowSec();
    var horizon = now + 0.28;
    var events = cue.events;
    var loopLen = cue.totalSeconds + (cue.loopGapSeconds || 0);
    var guard = 0;
    while (guard++ < 700) {
      if (state.eventIdx >= events.length) {
        state.eventIdx = 0;
        state.loopIdx++;
      }
      var ev = events[state.eventIdx];
      var when = state.playStartCtxTime + state.loopIdx * loopLen + ev.t;
      if (when > horizon) break;
      state.eventIdx++;
      if (!ctx || !state.session) continue;
      if (when < now - 0.12) continue;
      var w = Math.max(when, now + 0.012);
      scheduleEvent(ev, w, state.session);
    }
  }

  function startScheduler() {
    if (state.schedulerTimer) clearInterval(state.schedulerTimer);
    pump();
    state.schedulerTimer = setInterval(pump, 50);
  }

  function clearScheduler() {
    if (state.schedulerTimer) {
      clearInterval(state.schedulerTimer);
      state.schedulerTimer = 0;
    }
  }

  function startCue(cue) {
    var ctx = audio.ctx;
    state.status = 'playing';
    state.eventIdx = 0;
    state.loopIdx = 0;
    state.suspendedForHidden = false;
    state.playStartCtxTime = nowSec() + 0.08;
    state.session = ctx ? makeSession(cue) : null;
    startScheduler();
    emit();
  }

  function stopInternal(fade) {
    clearScheduler();
    if (state.session) {
      if (fade) fadeOutSession(state.session);
      else if (audio.ctx) {
        state.session.sources.forEach(function (src) { try { src.stop(); } catch (e) {} });
        state.session.sources.clear();
      }
      state.session = null;
    }
  }

  // ------------------------------------------------------------------
  // Public control
  // ------------------------------------------------------------------
  function play(key) {
    var cue = SCORE.cues[key];
    if (!cue) return false;
    if (state.key === key && (state.status === 'playing' || state.status === 'loading')) return true;
    stopInternal(true);
    state.key = key;
    state.status = 'loading';
    state.token++;
    var token = state.token;
    syncSharedSamples();
    ensureContext();
    if (audio.ctx) {
      try {
        if (audio.ctx.state === 'suspended') {
          var p = audio.ctx.resume();
          if (p && p.catch) p.catch(function () {});
        }
      } catch (e) {}
    }
    emit();
    if (!audio.samplesLoaded && !audio.useSynth) {
      loadSamples().then(function () {
        if (token !== state.token || state.key !== key) return;
        startCue(cue);
      });
    } else {
      startCue(cue);
    }
    return true;
  }

  function stop() {
    state.token++;
    stopInternal(true);
    state.key = null;
    state.status = 'idle';
    state.eventIdx = 0;
    state.loopIdx = 0;
    state.suspendedForHidden = false;
    emit();
  }

  function getState() {
    var cue = state.key ? SCORE.cues[state.key] : null;
    var pos = null;
    var loopIndex = null;
    if (cue && state.status === 'playing') {
      var loopLen = cue.totalSeconds + (cue.loopGapSeconds || 0);
      var elapsed = Math.max(0, nowSec() - state.playStartCtxTime);
      loopIndex = Math.floor(elapsed / loopLen);
      pos = elapsed - loopIndex * loopLen;
    }
    var shared = TP ? TP.getState() : null;
    return {
      key: state.key,
      title: cue ? cue.title : null,
      status: state.status,
      positionSec: pos,
      loopIndex: loopIndex,
      samplesLoaded: audio.samplesLoaded || !!(shared && shared.samplesLoaded),
      samplesBuffered: shared ? shared.samplesBuffered : Object.keys(audio.buffers).length,
      useSynth: audio.useSynth || !!(shared && shared.useSynth),
      sourcesActive: state.session ? state.session.sources.size : 0,
      ctxState: audio.ctx ? audio.ctx.state : null,
      suspendedForHidden: state.suspendedForHidden
    };
  }

  document.addEventListener('visibilitychange', function () {
    if (!state.key || state.status !== 'playing') return;
    if (document.hidden) {
      state.suspendedForHidden = true;
      clearScheduler();
      if (audio.ctx && audio.ctx.state === 'running') {
        try { audio.ctx.suspend(); } catch (e) {}
      }
    } else if (state.suspendedForHidden) {
      state.suspendedForHidden = false;
      if (audio.ctx && audio.ctx.state === 'suspended') {
        try {
          var p = audio.ctx.resume();
          if (p && p.catch) p.catch(function () {});
        } catch (e) {}
      }
      startScheduler();
    }
  });

  window.TouCarols = {
    play: play,
    stop: stop,
    isPlaying: function () { return state.status === 'playing'; },
    currentKey: function () { return state.key; },
    getTitle: function (key) {
      var c = SCORE.cues[key || state.key];
      return c ? c.title : '';
    },
    getState: getState,
    _debug: { state: state, audio: audio }
  };
})();
