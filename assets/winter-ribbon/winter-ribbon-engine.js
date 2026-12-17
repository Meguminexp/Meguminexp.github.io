/* ==========================================================
   The Winter Ribbon — 冬日谱带
   An original player-piano paper roll + Web Audio piano sampler.
   All notes, perforations, keyboard and audio share one timeline
   generated from window.WINTER_RIBBON_SCORE.
   ========================================================== */
(function () {
  'use strict';
  var SCORE = window.WINTER_RIBBON_SCORE;
  if (!SCORE) return;
  var VF = window.Vex && window.Vex.Flow;
  var BASE = 'assets/winter-ribbon/';
  var INK = '#2E3A2F';
  var TAPE_H = 394;
  var STAVE_T_Y = 36;    // VexFlow stave y; top staff line renders at y + 40 = 76
  var STAVE_B_Y = 148;   // bass staff top line renders at y + 40 = 188
  var LANE_RH = { top: 314, height: 30 };
  var LANE_LH = { top: 352, height: 38 };
  var HOLE_H = 4.4;
  var END_SECONDS = SCORE.meta.totalSeconds + (SCORE.meta.tailFadeSeconds || 1.4) * 0.72;
  var SOLFEGE = { C: 'Do', D: 'Re', E: 'Mi', F: 'Fa', G: 'Sol', A: 'La', B: 'Si' };
  var SAMPLE_NOTES = [
    { midi: 36, file: 'C2.mp3' }, { midi: 39, file: 'Ds2.mp3' }, { midi: 42, file: 'Fs2.mp3' },
    { midi: 45, file: 'A2.mp3' }, { midi: 48, file: 'C3.mp3' }, { midi: 51, file: 'Ds3.mp3' },
    { midi: 54, file: 'Fs3.mp3' }, { midi: 57, file: 'A3.mp3' }, { midi: 60, file: 'C4.mp3' },
    { midi: 63, file: 'Ds4.mp3' }, { midi: 66, file: 'Fs4.mp3' }, { midi: 69, file: 'A4.mp3' },
    { midi: 72, file: 'C5.mp3' }, { midi: 75, file: 'Ds5.mp3' }, { midi: 78, file: 'Fs5.mp3' },
    { midi: 81, file: 'A5.mp3' }, { midi: 84, file: 'C6.mp3' }
  ];

  var state = {
    built: false,
    layoutReady: false,
    root: null,
    scene: null,
    machine: null,
    viewport: null,
    world: null,
    reader: null,
    hitsSvg: null,
    keyboard: null,
    status: 'idle', // idle | loading | playing | paused | ended
    started: false,
    positionSec: 0,
    volume: 0.8,
    muted: false,
    useSynth: false,
    samplesLoaded: false,
    loading: false,
    resumePending: false,
    currentLayoutWidth: 0,
    readX: 0,
    config: null,
    worldW: 0,
    measuresGeom: null,
    photoGarland: null,
    anchors: null,
    eventsById: {},
    eventsTimed: [],
    activeIds: {},
    activeMidis: {},
    keyElsByMidi: {},
    activeSet: {},
    rafId: 0,
    schedulerTimer: 0,
    resizeTimer: 0,
    layoutRebuildQueued: false
  };

  var audio = {
    ctx: null,
    master: null,
    dry: null,
    wet: null,
    compressor: null,
    buffers: {},
    loadingPromise: null,
    sources: new Set(),
    nextIdx: 0,
    playStartCtxTime: 0,
    pedalByEvent: {}
  };

  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
  function pad2(n) { return String(n).padStart(2, '0'); }
  function formatTime(sec) {
    sec = Math.max(0, sec || 0);
    var m = Math.floor(sec / 60), s = Math.floor(sec % 60);
    return m + ':' + pad2(s);
  }
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  // ------------------------------------------------------------------
  // Timeline helpers
  // ------------------------------------------------------------------
  function timeAtEighth(e) {
    var times = SCORE.eighthCumulativeTimes;
    e = clamp(e, 0, SCORE.meta.totalEighths);
    var i = Math.floor(e), f = e - i;
    if (i >= SCORE.meta.totalEighths) return times[SCORE.meta.totalEighths];
    return times[i] + f * (times[i + 1] - times[i]);
  }
  function eighthAtTime(t) {
    var times = SCORE.eighthCumulativeTimes;
    if (t <= 0) return 0;
    if (t >= times[times.length - 1]) return SCORE.meta.totalEighths;
    var lo = 0, hi = times.length - 1;
    while (hi - lo > 1) { var mid = (lo + hi) >> 1; if (times[mid] <= t) lo = mid; else hi = mid; }
    var span = times[hi] - times[lo] || 1;
    return lo + (t - times[lo]) / span;
  }

  // Monotone cubic Hermite (PCHIP) map from eighth-time to paper x,
  // anchored exactly on rendered noteheads so sound/staff/holes stay in sync.
  function buildAnchors(anchors) {
    var T = anchors.map(function (a) { return a.t; });
    var X = anchors.map(function (a) { return a.x; });
    var n = T.length;
    var h = [], d = [], m = new Array(n);
    for (var i = 0; i < n - 1; i++) {
      h[i] = T[i + 1] - T[i];
      d[i] = (X[i + 1] - X[i]) / (h[i] || 1e-6);
    }
    m[0] = d[0];
    m[n - 1] = d[n - 2];
    for (var j = 1; j < n - 1; j++) {
      if (d[j - 1] * d[j] <= 0) m[j] = 0;
      else {
        var w1 = 2 * h[j] + h[j - 1], w2 = h[j] + 2 * h[j - 1];
        m[j] = (w1 + w2) / (w1 / d[j - 1] + w2 / d[j]);
      }
    }
    return { T: T, X: X, M: m };
  }
  function xAtEighth(e) {
    var a = state.anchors;
    if (!a) return 0;
    var T = a.T, X = a.X, M = a.M;
    e = clamp(e, T[0], T[T.length - 1]);
    if (e <= T[0]) return X[0];
    if (e >= T[T.length - 1]) return X[X.length - 1];
    var lo = 0, hi = T.length - 1;
    while (hi - lo > 1) { var mid = (lo + hi) >> 1; if (T[mid] <= e) lo = mid; else hi = mid; }
    var h = T[hi] - T[lo] || 1e-6;
    var t = (e - T[lo]) / h;
    var t2 = t * t, t3 = t2 * t;
    var h00 = 2 * t3 - 3 * t2 + 1, h10 = t3 - 2 * t2 + t, h01 = -2 * t3 + 3 * t2, h11 = t3 - t2;
    return h00 * X[lo] + h10 * h * M[lo] + h01 * X[hi] + h11 * h * M[hi];
  }

  // ------------------------------------------------------------------
  // Build component DOM (independent scene inside #winterRibbonRoot)
  // ------------------------------------------------------------------
  function buildDOM() {
    var host = document.getElementById('winterRibbonRoot');
    if (!host || state.built) return;
    state.root = host;
    host.innerHTML = `
      <div class="wr-scene" data-section="A">
        <div class="wr-bg" aria-hidden="true"></div>
        <img class="wr-garland wr-garland-left" src="assets/tree-of-us/decorations/canopy-branch.svg" alt="" aria-hidden="true">
        <img class="wr-garland wr-garland-right" src="assets/tree-of-us/decorations/canopy-branch-2.svg" alt="" aria-hidden="true">
        <img class="wr-side-twig wr-side-twig-left" src="assets/tree-of-us/decorations/fir-twig.svg" alt="" aria-hidden="true">
        <img class="wr-side-twig wr-side-twig-right" src="assets/tree-of-us/decorations/fir-twig.svg" alt="" aria-hidden="true">
        <div class="wr-snow-bank" aria-hidden="true"></div>
        <div class="wr-inner">
          <header class="tou-branch-bar wr-bar">
            <button class="tou-back" type="button" data-tou-goto="main"><span aria-hidden="true">←</span> Back to the tree</button>
            <div class="tou-branch-meta"><span>Chapter 06</span><i></i><span>The Winter Ribbon</span></div>
            <button class="tou-original-link" type="button" data-tou-goto="main">Return to the tree <span aria-hidden="true">↩</span></button>
          </header>

          <header class="wr-header">
            <img class="wr-crest" src="assets/winter-ribbon/graphics/ribbon-crest.svg" alt="" aria-hidden="true">
            <p class="tou-kicker">A Ribbon of Winterlight · 原创圣诞钢琴圆舞曲</p>
            <h2 class="wr-title">The Winter Ribbon</h2>
            <p class="wr-title-zh">冬日微光</p>
            <p class="wr-subtitle">An Original Christmas Piano Waltz, Written in Notes and Woven in Paper.</p>
            <div class="wr-meta" aria-label="Composition details">
              <span><b>G Major</b> · G 大调</span><i></i>
              <span><b>6/8</b> 摇曳的复合拍</span><i></i>
              <span><b>♩ = 92</b></span><i></i>
              <span><b>32 bars</b> · 约 ${formatTime(END_SECONDS)}</span><i></i>
              <span><b>A – B – A′ – Coda</b></span>
            </div>
          </header>

          <section class="wr-machine" id="wrMachine" aria-label="Player-piano paper roll mechanism">
            <div class="wr-deck" aria-hidden="true"></div>
            <div class="wr-spool wr-spool-left" aria-hidden="true"><img src="assets/winter-ribbon/graphics/wooden-spool.svg" alt=""></div>
            <div class="wr-spool wr-spool-right" aria-hidden="true"><img src="assets/winter-ribbon/graphics/wooden-spool.svg" alt=""></div>
            <div class="wr-gear wr-gear-left" aria-hidden="true"><img src="assets/winter-ribbon/graphics/brass-gear.svg" alt=""></div>
            <div class="wr-gear wr-gear-right" aria-hidden="true"><img src="assets/winter-ribbon/graphics/brass-gear.svg" alt=""></div>
            <img class="wr-roller wr-roller-left" src="assets/winter-ribbon/graphics/brass-roller.svg" alt="" aria-hidden="true">
            <img class="wr-roller wr-roller-right" src="assets/winter-ribbon/graphics/brass-roller.svg" alt="" aria-hidden="true">
            <div class="wr-tape-viewport" id="wrTapeViewport" role="img"
                 aria-label="Grand staff sheet music of A Ribbon of Winterlight with aligned player-piano perforations">
              <div class="wr-tape-world" id="wrTapeWorld"></div>
            </div>
            <div class="wr-reader" id="wrReader" aria-hidden="true">
              <img class="wr-reader-frame wr-reader-frame-wide" src="assets/winter-ribbon/graphics/brass-reader-frame.svg" alt="">
              <img class="wr-reader-frame wr-reader-frame-narrow" src="assets/winter-ribbon/graphics/brass-reader-frame-narrow.svg" alt="">
              <span class="wr-read-line"></span>
              <div class="wr-reading-plaque">
                <span class="wr-reading-note" id="wrCurrentNote">—</span>
                <em id="wrCurrentSub">G Major · 6/8 · ready</em>
              </div>
            </div>
            <div class="wr-note-tip" id="wrNoteTip" role="status"></div>
          </section>

          <section class="wr-keyboard-wrap" aria-hidden="true">
            <div class="wr-keyboard" id="wrKeyboard"></div>
          </section>

          <section class="wr-console" aria-label="Playback controls">
            <div class="wr-transport">
              <button class="wr-play" id="wrPlayBtn" type="button" aria-label="Play A Ribbon of Winterlight">
                <svg class="wr-ico-play" viewBox="0 0 16 16" aria-hidden="true"><path d="M3.2 1.8 L13.4 8 L3.2 14.2 Z" fill="currentColor"/></svg>
                <svg class="wr-ico-pause" viewBox="0 0 16 16" aria-hidden="true"><rect x="3" y="2" width="3.6" height="12" rx=".6" fill="currentColor"/><rect x="9.4" y="2" width="3.6" height="12" rx=".6" fill="currentColor"/></svg>
                <span id="wrPlayLabel">Play</span>
              </button>
              <button class="wr-restart" id="wrRestartBtn" type="button" aria-label="Restart from the beginning">↺ Restart</button>
              <button class="wr-mute" id="wrMuteBtn" type="button" aria-pressed="false" aria-label="Mute">Sound on</button>
              <label class="wr-vol"><span>Volume</span><input id="wrVolume" type="range" min="0" max="1" step="0.01" value="0.8" aria-label="Volume"></label>
            </div>
            <div class="wr-progress-row">
              <span class="wr-time" id="wrTimeNow">0:00</span>
              <div class="wr-progress-wrap">
                <div class="wr-sections" id="wrSections" aria-hidden="true"></div>
                <input class="wr-progress" id="wrProgress" type="range" min="0" max="${END_SECONDS.toFixed(2)}" step="0.01" value="0" aria-label="Seek through the music">
              </div>
              <span class="wr-time" id="wrTimeTotal">${formatTime(END_SECONDS)}</span>
            </div>
            <div class="wr-status-row">
              <span class="wr-status" id="wrStatus" role="status">Press play to wind the paper roll.</span>
              <span class="wr-section-now" id="wrSectionNow">Section A · 初见</span>
              <span class="wr-bar-now" id="wrBarNow">Bar 1 / 32</span>
              <span class="wr-chord-now" id="wrChordNow">Gadd9</span>
            </div>
          </section>

          <footer class="wr-about">
            <p>
              A ribbon of music flows from the walnut spool through the brass reader: the upper and lower staves are the readable score, and the two perforated lanes below encode the same notes by pitch and duration. Every highlight, hole, key and sound comes from one score.
              <span class="wr-credits">Piano samples: Salamander Grand Piano V3 by Alexander Holm, CC BY 3.0 (selected, self-hosted). Notation: VexFlow 4 / Bravura, MIT / SIL OFL. Original waltz composed for this site.</span>
            </p>
            <button class="tou-cta-line" type="button" data-tou-goto="main">Return to the tree <span aria-hidden="true">↩</span></button>
          </footer>
        </div>
      </div>`;

    state.scene = host.querySelector('.wr-scene');
    state.machine = host.querySelector('#wrMachine');
    state.viewport = host.querySelector('#wrTapeViewport');
    state.world = host.querySelector('#wrTapeWorld');
    state.reader = host.querySelector('#wrReader');
    state.keyboard = host.querySelector('#wrKeyboard');
    state.noteTip = host.querySelector('#wrNoteTip');

    buildSectionsUI();
    buildKeyboard();
    bindEvents();
    state.built = true;
  }

  function buildSectionsUI() {
    var el = document.getElementById('wrSections');
    if (!el) return;
    el.innerHTML = SCORE.sections.map(function (s) {
      var startMeasure = s.startMeasure;
      var t = timeAtEighth((startMeasure - 1) * 6);
      var left = clamp(t / END_SECONDS * 100, 0, 100);
      return `<span data-section-label="${s.id}" style="left:${left.toFixed(2)}%">${esc(s.label)} <em style="font-style:normal;opacity:.62">${esc(s.name.split('·')[0].trim())}</em></span>`;
    }).join('');
  }

  function buildKeyboard() {
    if (!state.keyboard) return;
    var LOW = 36, HIGH = 86;
    var isBlack = function (m) { return [1, 3, 6, 8, 10].indexOf(m % 12) >= 0; };
    var whites = [];
    for (var m = LOW; m <= HIGH; m++) if (!isBlack(m)) whites.push(m);
    var nW = whites.length;
    var html = '';
    var count = 0;
    whites.forEach(function (midi) {
      var left = count / nW * 100;
      var width = 100 / nW;
      var label = midi % 12 === 0 ? 'C' + (Math.floor(midi / 12) - 1) : '';
      html += `<div class="wr-key white" data-midi="${midi}" style="left:${left.toFixed(4)}%;width:${width.toFixed(4)}%">${label ? `<span class="wr-key-label">${label}</span>` : ''}</div>`;
      count++;
    });
    for (var bm = LOW; bm <= HIGH; bm++) {
      if (!isBlack(bm)) continue;
      var before = whites.filter(function (w) { return w < bm; }).length;
      var wPct = 100 / nW;
      var bw = wPct * 0.62;
      var leftB = before * wPct - bw / 2;
      html += `<div class="wr-key black" data-midi="${bm}" style="left:${leftB.toFixed(4)}%;width:${bw.toFixed(4)}%"></div>`;
    }
    state.keyboard.innerHTML = html;
    state.keyElsByMidi = {};
    state.keyboard.querySelectorAll('.wr-key').forEach(function (el) {
      var midi = Number(el.dataset.midi);
      if (!state.keyElsByMidi[midi]) state.keyElsByMidi[midi] = [];
      state.keyElsByMidi[midi].push(el);
    });
  }

  // ------------------------------------------------------------------
  // Notation rendering with VexFlow (Bravura built-in)
  // ------------------------------------------------------------------
  function vexKey(pitch) {
    return pitch[0].toLowerCase() + pitch.slice(1, -1) + '/' + pitch.slice(-1);
  }
  function layoutConfig(width) {
    var compact = width < 560;
    var narrow = width < 900;
    return {
      compact: compact,
      narrow: narrow,
      measureW: compact ? 286 : (narrow ? 360 : 420),
      firstW: compact ? 380 : (narrow ? 460 : 560),
      tapeH: TAPE_H,
      lead: 38,
      endPad: 230
    };
  }

  function makeVoiceNotes(events, voice) {
    var V = VF;
    var notes = events.map(function (ev) {
      var dur = ev.durationEighths === 1 ? '8' : '4';
      var dots = ev.durationEighths === 3 ? 1 : 0;
      var sn = new V.StaveNote({
        keys: [vexKey(ev.pitch)],
        duration: dur,
        dots: dots,
        clef: voice === 'RH' ? 'treble' : 'bass',
        auto_stem: true
      });
      if (dots) {
        for (var d = 0; d < dots; d++) sn.addModifier(new V.Dot(), 0);
      }
      sn.__wrEventId = ev.id;
      return sn;
    });
    var voiceObj = new V.Voice({ num_beats: 6, beat_value: 8 }).addTickables(notes);
    return { notes: notes, voice: voiceObj };
  }

  function drawBeamsFor(ctx, events, noteById, voice) {
    var V = VF;
    // group consecutive eighth notes inside each dotted-quarter beat (0-3, 3-6)
    [0, 3].forEach(function (beatStart) {
      var run = [];
      events.filter(function (ev) { return ev.voice === voice; })
        .slice().sort(function (a, b) { return a.localEighth - b.localEighth; })
        .forEach(function (ev) {
          var inBeat = ev.localEighth >= beatStart && ev.localEighth < beatStart + 3;
          if (inBeat && ev.durationEighths === 1) {
            run.push(noteById[ev.id]);
          } else if (inBeat) {
            if (run.length >= 2) new V.Beam(run).setContext(ctx).draw();
            run = [];
          } else if (ev.localEighth >= beatStart + 3) {
            if (run.length >= 2) new V.Beam(run).setContext(ctx).draw();
            run = [];
          }
        });
      if (run.length >= 2) new V.Beam(run).setContext(ctx).draw();
    });
  }

  function renderMeasure(measure, idx, cfg) {
    var V = VF;
    var width = idx === 0 ? cfg.firstW : cfg.measureW;
    var isFirst = idx === 0;
    var div = document.createElement('div');
    div.style.cssText = 'position:fixed;left:-12000px;top:0;width:' + width + 'px;height:' + TAPE_H + 'px;visibility:hidden;pointer-events:none;';
    document.body.appendChild(div);
    var renderer = new V.Renderer(div, V.Renderer.Backends.SVG);
    renderer.resize(width, TAPE_H);
    var ctx = renderer.getContext();
    var staveX = 0.5, staveW = width - 1;
    var staveT = new V.Stave(staveX, STAVE_T_Y, staveW);
    var staveB = new V.Stave(staveX, STAVE_B_Y, staveW);
    if (isFirst) {
      staveT.addClef('treble').addKeySignature('G').addTimeSignature('6/8');
      staveB.addClef('bass').addKeySignature('G').addTimeSignature('6/8');
    }
    staveT.setContext(ctx).draw();
    staveB.setContext(ctx).draw();

    var mEvents = SCORE.events.filter(function (ev) { return ev.measure === measure.number; });
    var rhEvents = mEvents.filter(function (ev) { return ev.voice === 'RH'; }).sort(function (a, b) { return a.localEighth - b.localEighth; });
    var lhEvents = mEvents.filter(function (ev) { return ev.voice === 'LH'; }).sort(function (a, b) { return a.localEighth - b.localEighth; });
    var rh = makeVoiceNotes(rhEvents, 'RH');
    var lh = makeVoiceNotes(lhEvents, 'LH');
    var formatW = Math.max(110, width - (isFirst ? 170 : 62));
    new V.Formatter().joinVoices([rh.voice, lh.voice]).format([rh.voice, lh.voice], formatW);
    // VexFlow treats joined voices as sharing one staff and may horizontally nudge notes to avoid
    // collisions. The right- and left-hand voices live on separate staves, so clear that x shift
    // and keep both voices perfectly aligned on the shared tick contexts.
    rh.notes.forEach(function (n) { n.setXShift(0); });
    lh.notes.forEach(function (n) { n.setXShift(0); });
    rh.voice.draw(ctx, staveT);
    lh.voice.draw(ctx, staveB);

    var noteById = {};
    rh.notes.forEach(function (n) { noteById[n.__wrEventId] = n; });
    lh.notes.forEach(function (n) { noteById[n.__wrEventId] = n; });
    drawBeamsFor(ctx, mEvents, noteById, 'RH');
    drawBeamsFor(ctx, mEvents, noteById, 'LH');

    if (isFirst) {
      new V.StaveConnector(staveT, staveB).setType('brace').setContext(ctx).draw();
    }
    new V.StaveConnector(staveT, staveB).setType('singleLeft').setContext(ctx).draw();
    new V.StaveConnector(staveT, staveB).setType('singleRight').setContext(ctx).draw();

    var svg = div.querySelector('svg');
    if (!svg) { div.remove(); throw new Error('VexFlow did not render SVG'); }
    // map rendered note groups (order: RH then LH, in voice order) to event ids & notehead centers
    var renderedNotes = Array.prototype.slice.call(svg.querySelectorAll('.vf-stavenote'));
    var ordered = rhEvents.concat(lhEvents);
    var geomById = {};
    renderedNotes.forEach(function (el, i) {
      var ev = ordered[i];
      if (!ev) return;
      var nh = el.querySelector('.vf-notehead');
      if (nh) {
        try {
          var bb = nh.getBBox();
          geomById[ev.id] = { x: bb.x + bb.width / 2, y: bb.y + bb.height / 2 };
        } catch (err) {}
      }
      el.classList.add('wr-vex-note');
      el.setAttribute('data-wr-note', ev.id);
    });
    // fallback geometry if a notehead bbox failed (should not happen)
    ordered.forEach(function (ev) {
      if (!geomById[ev.id]) {
        var note = noteById[ev.id];
        var x = note ? note.getAbsoluteX() + 6 : 20 + ev.localEighth * 30;
        geomById[ev.id] = { x: x, y: ev.voice === 'RH' ? 100 : 220 };
      }
    });

    svg.querySelectorAll('[id]').forEach(function (el) { el.removeAttribute('id'); });
    svg.removeAttribute('style');
    svg.setAttribute('class', 'wr-measure-svg');
    svg.setAttribute('width', String(width));
    svg.setAttribute('height', String(TAPE_H));
    svg.setAttribute('viewBox', '0 0 ' + width + ' ' + TAPE_H);
    svg.setAttribute('aria-hidden', 'true');
    div.remove();

    var wrapper = document.createElement('div');
    wrapper.className = 'wr-measure';
    wrapper.dataset.measure = String(measure.number);
    wrapper.style.width = width + 'px';
    wrapper.appendChild(svg);
    var num = document.createElement('span');
    num.className = 'wr-measure-num';
    num.textContent = String(measure.number);
    wrapper.appendChild(num);
    var sec = SCORE.sections.find(function (s) { return s.startMeasure === measure.number; });
    if (sec) {
      var mark = document.createElement('span');
      mark.className = 'wr-section-mark';
      mark.textContent = sec.label;
      wrapper.appendChild(mark);
    }
    return { wrapper: wrapper, width: width, geomById: geomById, events: mEvents, rhEvents: rhEvents, lhEvents: lhEvents };
  }

  function pickPhotoSpread(list, count) {
    if (list.length <= count) return list.slice();
    var out = [];
    var step = list.length / count;
    for (var i = 0; i < count; i++) {
      out.push(list[Math.min(list.length - 1, Math.floor((i + 0.5) * step))]);
    }
    return out;
  }

  // Decorate the moving paper roll with real memories (window.photosData) threaded
  // along a Christmas ribbon in the blank top margin above the treble staff.
  // Photos are never mocked: with no photos only the original ribbon is shown.
  function buildPhotoGarland() {
    if (!state.world) return;
    var worldW = state.worldW;
    var measuresGeom = state.measuresGeom;
    if (!worldW || !measuresGeom || !measuresGeom.length) return;
    var old = state.world.querySelector('.wr-photo-garland');
    if (old && old.parentNode) old.parentNode.removeChild(old);
    var garland = document.createElement('div');
    garland.className = 'wr-photo-garland';
    garland.setAttribute('aria-hidden', 'true');
    var ribbon = document.createElement('div');
    ribbon.className = 'wr-photo-garland-ribbon';
    ribbon.style.width = worldW + 'px';
    garland.appendChild(ribbon);

    var photos = (Array.isArray(window.photosData) ? window.photosData : []).filter(function (p) {
      return p && typeof p.src === 'string' && p.src;
    });
    if (photos.length) {
      // Keep the ornaments clear of high notes / ledger lines reaching above the staff.
      var obstacles = [];
      Object.keys(state.eventsById).forEach(function (id) {
        var g = state.eventsById[id];
        if (g && g.y < 78) obstacles.push(g.x);
      });
      function minObstacleDist(x) {
        var d = 1e9;
        for (var i = 0; i < obstacles.length; i++) {
          var v = Math.abs(x - obstacles[i]);
          if (v < d) d = v;
        }
        return d;
      }
      function safeX(desired, minX, maxX) {
        desired = clamp(desired, minX, maxX);
        if (minObstacleDist(desired) >= 48) return desired;
        var best = desired;
        var bestD = minObstacleDist(desired);
        for (var step = 8; step <= (maxX - minX); step += 8) {
          var left = desired - step;
          var right = desired + step;
          if (left >= minX) {
            var dl = minObstacleDist(left);
            if (dl >= 48) return left;
            if (dl > bestD) { bestD = dl; best = left; }
          }
          if (right <= maxX) {
            var dr = minObstacleDist(right);
            if (dr >= 48) return right;
            if (dr > bestD) { bestD = dr; best = right; }
          }
        }
        return best;
      }
      var totalMeasures = measuresGeom.length;
      var startM = 0;
      var endM = totalMeasures - 1;
      var slotCount;
      if (photos.length >= 18) slotCount = Math.min(photos.length, 28);
      else if (photos.length >= 4) slotCount = 24;
      else slotCount = Math.max(4, photos.length * 3);
      var chosen = photos.length > slotCount ? pickPhotoSpread(photos, slotCount) : photos;
      var shapes = ['bauble', 'polaroid', 'oval'];
      var tilts = [-4, 3, -2, 4, -3, 2, 5, -5];
      var fracs = [0.62, 0.42, 0.58, 0.76, 0.36];
      var tops = [13, 15, 14, 16];
      for (var i = 0; i < slotCount; i++) {
        var mIdx = slotCount === 1
          ? Math.floor((startM + endM) / 2)
          : Math.round(startM + (i * (endM - startM)) / (slotCount - 1));
        var mg = measuresGeom[mIdx];
        if (!mg) continue;
        var minX = mg.offset + 46;
        var maxX = mg.offset + mg.width - 46;
        if (mIdx === 0) minX = mg.offset + (mg.width >= 420 ? 200 : 160); // leave the opening clef/key/time area clear
        if (maxX <= minX) { minX = mg.offset + 20; maxX = mg.offset + mg.width - 20; }
        var desired = mg.offset + mg.width * fracs[i % fracs.length];
        var x = safeX(desired, minX, maxX);
        var photo = chosen.length <= slotCount ? photos[i % photos.length] : chosen[i];
        if (!photo) continue;
        var shape = shapes[i % shapes.length];
        var orn = document.createElement('div');
        orn.className = 'wr-photo-orn wr-photo-orn--' + shape;
        orn.style.left = x.toFixed(2) + 'px';
        orn.style.setProperty('--wr-photo-top', tops[i % tops.length] + 'px');
        orn.style.setProperty('--wr-photo-tilt', tilts[i % tilts.length] + 'deg');
        if (photo.id) orn.setAttribute('data-photo-id', String(photo.id));
        var bow = document.createElement('span');
        bow.className = 'wr-photo-bow';
        var frame = document.createElement('span');
        frame.className = 'wr-photo-frame';
        var img = document.createElement('img');
        img.className = 'wr-photo-img';
        img.alt = '';
        img.draggable = false;
        img.decoding = 'async';
        img.addEventListener('load', function () {
          if (this.parentNode && this.parentNode.parentNode) this.parentNode.parentNode.classList.add('is-loaded');
        });
        img.addEventListener('error', function () {
          if (this.parentNode && this.parentNode.parentNode) this.parentNode.parentNode.classList.add('is-broken');
        });
        img.src = photo.src;
        if (img.complete && img.naturalWidth > 0) orn.classList.add('is-loaded');
        frame.appendChild(img);
        orn.appendChild(bow);
        orn.appendChild(frame);
        garland.appendChild(orn);
      }
    }
    state.world.appendChild(garland);
    state.photoGarland = garland;
  }

  function refreshPhotoGarland() {
    if (!state.layoutReady || !state.world) return;
    buildPhotoGarland();
  }

  function renderTape() {
    if (!VF) { setStatus('Notation engine did not load; please refresh.', true); return; }
    var vw = state.viewport.clientWidth;
    if (!vw) return; // hidden; will render when visible
    state.currentLayoutWidth = vw;
    var cfg = layoutConfig(vw);
    state.config = cfg;
    state.eventsById = {};
    var fragments = [];
    var offset = cfg.lead;
    var measuresGeom = [];
    var t0 = performance.now();
    for (var i = 0; i < SCORE.measures.length; i++) {
      var m = SCORE.measures[i];
      var r = renderMeasure(m, i, cfg);
      r.wrapper.style.left = offset + 'px';
      r.offset = offset;
      measuresGeom.push(r);
      fragments.push(r.wrapper);
      m.events = undefined;
      r.events.forEach(function (ev) {
        var g = r.geomById[ev.id] || { x: 20, y: 100 };
        var noteEl = r.wrapper.querySelector('[data-wr-note="' + ev.id + '"]');
        var eventGeom = { x: r.offset + g.x, y: g.y, measureOffset: r.offset };
        state.eventsById[ev.id] = {
          event: ev, x: eventGeom.x, y: eventGeom.y, noteEl: noteEl || null, holeEl: null, hitEl: null
        };
      });
      offset += r.width;
    }
    var musicEndX = offset;
    var worldW = musicEndX + cfg.endPad;
    state.worldW = worldW;
    state.measuresGeom = measuresGeom;

    // Anchors: one per eighth (the left hand plays every eighth), averaged with any right-hand
    // onset on the same tick so the reading line sits exactly on the shared musical beat.
    var anchorSum = {}, anchorCount = {};
    Object.keys(state.eventsById).forEach(function (id) {
      var g = state.eventsById[id];
      var t = g.event.startEighth;
      anchorSum[t] = (anchorSum[t] || 0) + g.x;
      anchorCount[t] = (anchorCount[t] || 0) + 1;
    });
    var anchors = [];
    for (var t = 0; t < SCORE.meta.totalEighths; t++) {
      if (!anchorCount[t]) continue;
      var x = anchorSum[t] / anchorCount[t];
      if (anchors.length && x <= anchors[anchors.length - 1].x) x = anchors[anchors.length - 1].x + 0.5;
      anchors.push({ t: t, x: x });
    }
    // final boundary anchor just after the last barline
    var lastX = anchors.length ? anchors[anchors.length - 1].x : 0;
    if (lastX < musicEndX + 12) lastX = musicEndX + 12;
    anchors.push({ t: SCORE.meta.totalEighths, x: lastX });
    state.anchors = buildAnchors(anchors);

    // Build holes SVG (two perforation lanes, strictly aligned under noteheads)
    var ns = 'http://www.w3.org/2000/svg';
    var holesSvg = document.createElementNS(ns, 'svg');
    holesSvg.setAttribute('class', 'wr-holes-svg');
    holesSvg.setAttribute('width', String(worldW));
    holesSvg.setAttribute('height', String(TAPE_H));
    holesSvg.setAttribute('viewBox', '0 0 ' + worldW + ' ' + TAPE_H);
    holesSvg.setAttribute('aria-hidden', 'true');
    var laneStartX = 0, laneEndX = worldW - 8;
    function addSvg(parent, tag, attrs, text) {
      var el = document.createElementNS(ns, tag);
      Object.keys(attrs).forEach(function (k) { el.setAttribute(k, String(attrs[k])); });
      if (text !== undefined) el.textContent = text;
      parent.appendChild(el);
      return el;
    }
    addSvg(holesSvg, 'rect', { x: 0, y: LANE_RH.top - 2, width: laneEndX, height: LANE_RH.height + 4, class: 'wr-lane-bg' });
    addSvg(holesSvg, 'rect', { x: 0, y: LANE_LH.top - 2, width: laneEndX, height: LANE_LH.height + 4, class: 'wr-lane-bg' });
    addSvg(holesSvg, 'path', { d: 'M0 ' + (LANE_RH.top + LANE_RH.height / 2) + ' H' + laneEndX, class: 'wr-lane-rule' });
    addSvg(holesSvg, 'path', { d: 'M0 ' + (LANE_LH.top + LANE_LH.height / 2) + ' H' + laneEndX, class: 'wr-lane-rule' });
    addSvg(holesSvg, 'text', { x: 8, y: LANE_RH.top + 10, class: 'wr-lane-label' }, 'RH');
    addSvg(holesSvg, 'text', { x: 8, y: LANE_LH.top + 10, class: 'wr-lane-label' }, 'LH');
    // faint measure dividers through the lanes
    measuresGeom.forEach(function (mg) {
      addSvg(holesSvg, 'path', {
        d: 'M' + mg.offset + ' ' + (LANE_RH.top - 2) + ' V' + (LANE_LH.top + LANE_LH.height + 2),
        stroke: 'rgba(120,96,70,.12)', 'stroke-width': '.6'
      });
    });

    var ranges = { RH: { min: 999, max: -1 }, LH: { min: 999, max: -1 } };
    SCORE.events.forEach(function (ev) {
      ranges[ev.voice].min = Math.min(ranges[ev.voice].min, ev.midi);
      ranges[ev.voice].max = Math.max(ranges[ev.voice].max, ev.midi);
    });
    SCORE.events.forEach(function (ev) {
      var g = state.eventsById[ev.id];
      if (!g) return;
      var lane = ev.voice === 'RH' ? LANE_RH : LANE_LH;
      var r = ranges[ev.voice];
      var norm = r.max === r.min ? 0.5 : (r.max - ev.midi) / (r.max - r.min);
      var y = lane.top + norm * (lane.height - HOLE_H);
      var startX = xAtEighth(ev.startEighth);
      var endX = xAtEighth(ev.startEighth + ev.durationEighths);
      var w = Math.max(5, endX - startX - 1.6);
      var hole = addSvg(holesSvg, 'rect', {
        x: startX.toFixed(2), y: y.toFixed(2), width: w.toFixed(2), height: HOLE_H,
        rx: (HOLE_H / 2).toFixed(2), class: 'wr-hole', 'data-wr-hole': ev.id
      });
      g.holeEl = hole;
    });

    // Hitboxes for hover/click note inspection (at true rendered notehead positions)
    var hitsSvg = document.createElementNS(ns, 'svg');
    hitsSvg.setAttribute('class', 'wr-hits-svg');
    hitsSvg.setAttribute('width', String(worldW));
    hitsSvg.setAttribute('height', String(TAPE_H));
    hitsSvg.setAttribute('viewBox', '0 0 ' + worldW + ' ' + TAPE_H);
    hitsSvg.setAttribute('aria-hidden', 'true');
    SCORE.events.forEach(function (ev) {
      var g = state.eventsById[ev.id];
      if (!g) return;
      var hit = addSvg(hitsSvg, 'rect', {
        x: (g.x - 11).toFixed(2), y: (g.y - 10).toFixed(2), width: 22, height: 20, rx: 5,
        class: 'wr-note-hit', 'data-wr-hit': ev.id
      });
      g.hitEl = hit;
    });

    // End plate
    var endPlate = document.createElement('div');
    endPlate.className = 'wr-tape-end';
    endPlate.style.left = (musicEndX + 20) + 'px';
    endPlate.style.width = (cfg.endPad - 40) + 'px';
    endPlate.innerHTML = `<img src="assets/winter-ribbon/graphics/ribbon-crest.svg" alt=""><b>Fin</b><span>A Ribbon of Winterlight</span><em>for the two of us, always</em>`;

    state.world.innerHTML = '';
    state.world.style.width = worldW + 'px';
    fragments.forEach(function (f) { state.world.appendChild(f); });
    state.world.appendChild(holesSvg);
    state.world.appendChild(hitsSvg);
    state.world.appendChild(endPlate);
    buildPhotoGarland();
    state.hitsSvg = hitsSvg;

    // layout read head
    var readX = Math.round(vw * (cfg.compact ? 0.42 : 0.34));
    state.readX = readX;
    var vpRect = state.viewport.getBoundingClientRect();
    var mRect = state.machine.getBoundingClientRect();
    var vpLeftInMachine = vpRect.left - mRect.left;
    state.machine.style.setProperty('--wr-reader-left', (vpLeftInMachine + readX).toFixed(1) + 'px');
    state.layoutReady = true;
    state.lastBuildMs = Math.round(performance.now() - t0);

    // build timed events for audio scheduling
    var pedalMap = buildPedalMap();
    audio.pedalByEvent = pedalMap;
    state.eventsTimed = SCORE.events.map(function (ev) {
      var start = timeAtEighth(ev.startEighth);
      var end = timeAtEighth(ev.startEighth + ev.durationEighths);
      var pedEnd = pedalMap[ev.id] || (ev.startEighth + ev.durationEighths);
      var releaseEighth = Math.max(ev.startEighth + ev.durationEighths, pedEnd);
      var isFinal = releaseEighth >= SCORE.meta.totalEighths;
      var release = timeAtEighth(releaseEighth);
      return { ev: ev, start: start, end: end, release: release, final: isFinal };
    }).sort(function (a, b) { return a.start - b.start || (a.ev.voice === 'RH' ? -1 : 1); });

    // re-apply current visual state
    state.activeSet = {};
    state.activeMidis = {};
    updateVisual(false);
  }

  function buildPedalMap() {
    var map = {};
    SCORE.events.forEach(function (ev) {
      var seg = SCORE.pedalSegments.find(function (p) {
        return ev.startEighth >= p.startEighth && ev.startEighth < p.endEighth;
      });
      map[ev.id] = seg ? seg.endEighth : (ev.startEighth + ev.durationEighths);
    });
    return map;
  }

  // ------------------------------------------------------------------
  // Visual update
  // ------------------------------------------------------------------
  function setActiveVisual(posEighth, showActive) {
    var nextSet = {};
    var nextMidis = {};
    if (showActive) {
      SCORE.events.forEach(function (ev) {
        if (posEighth >= ev.startEighth - 1e-6 && posEighth < ev.startEighth + ev.durationEighths - 1e-6) {
          nextSet[ev.id] = true;
          nextMidis[ev.midi] = true;
        }
      });
    }
    // notes & holes
    Object.keys(state.eventsById).forEach(function (id) {
      var was = !!state.activeSet[id], now = !!nextSet[id];
      if (was === now) return;
      var g = state.eventsById[id];
      if (g.noteEl) g.noteEl.classList.toggle('is-active', now);
      if (g.holeEl) g.holeEl.classList.toggle('is-active', now);
    });
    // keyboard
    Object.keys(state.activeMidis).forEach(function (midi) {
      if (nextMidis[midi]) return;
      var els = state.keyElsByMidi[Number(midi)] || [];
      els.forEach(function (el) { el.classList.remove('is-active'); });
    });
    Object.keys(nextMidis).forEach(function (midi) {
      if (state.activeMidis[midi]) return;
      var els = state.keyElsByMidi[Number(midi)] || [];
      els.forEach(function (el) { el.classList.add('is-active'); });
    });
    state.activeSet = nextSet;
    state.activeMidis = nextMidis;
    return nextSet;
  }

  function findActiveEvents(posEighth, showActive) {
    var active = [];
    if (showActive) {
      SCORE.events.forEach(function (ev) {
        if (posEighth >= ev.startEighth - 1e-6 && posEighth < ev.startEighth + ev.durationEighths - 1e-6) active.push(ev);
      });
    }
    return active;
  }

  function durationLabel(d) {
    return d === 1 ? 'eighth note' : d === 2 ? 'quarter note' : d === 3 ? 'dotted quarter' : d + ' eighths';
  }

  function updateReadingPlaque(activeEvents, posEighth, showActive) {
    var noteEl = document.getElementById('wrCurrentNote');
    var subEl = document.getElementById('wrCurrentSub');
    if (!noteEl || !subEl) return;
    if (!showActive) {
      if (state.status === 'ended') {
        noteEl.textContent = 'Fin';
        subEl.textContent = 'A Ribbon of Winterlight';
      } else {
        noteEl.textContent = '—';
        subEl.textContent = 'G Major · 6/8 · ready';
      }
      return;
    }
    if (!activeEvents.length) {
      noteEl.textContent = '—';
      subEl.textContent = 'rest';
      return;
    }
    var rh = activeEvents.filter(function (e) { return e.voice === 'RH'; }).sort(function (a, b) { return b.startEighth - a.startEighth; })[0];
    var lh = activeEvents.filter(function (e) { return e.voice === 'LH'; }).sort(function (a, b) { return b.startEighth - a.startEighth; })[0];
    var main = rh || lh;
    var sol = SOLFEGE[main.pitch[0]] + (main.pitch.indexOf('#') >= 0 ? '♯' : '');
    noteEl.textContent = main.pitch + ' · ' + sol;
    subEl.textContent = 'Bar ' + pad2(main.measure) + ' · ' + (main.voice === 'RH' ? 'right hand' : 'left hand') + ' · ' + durationLabel(main.durationEighths) + (rh && lh ? ' · LH ' + lh.pitch : '');
  }

  function updateVisual(advanceStatus) {
    if (!state.layoutReady) return;
    var posSec = state.status === 'playing' ? getCurrentPosition() : state.positionSec;
    posSec = clamp(posSec, 0, END_SECONDS);
    var posEighth = eighthAtTime(Math.min(posSec, SCORE.meta.totalSeconds));
    var showActive = (state.status === 'playing' || state.status === 'paused') && state.started && posSec < SCORE.meta.totalSeconds + 0.02;

    // tape position mapped by PCHIP anchors
    var translate = state.readX - xAtEighth(posEighth);
    state.world.style.transform = 'translate3d(' + translate.toFixed(2) + 'px,0,0)';

    // spool / gear rotation
    state.machine.style.setProperty('--wr-rot', (posEighth * 5.5).toFixed(2) + 'deg');
    state.machine.style.setProperty('--wr-gear-rot', (posEighth * 11).toFixed(2) + 'deg');
    state.machine.classList.toggle('is-playing', state.status === 'playing');

    var active = findActiveEvents(posEighth, showActive);
    setActiveVisual(posEighth, showActive);
    updateReadingPlaque(active, posEighth, showActive);

    // progress & counters
    var prog = document.getElementById('wrProgress');
    if (prog && document.activeElement !== prog) prog.value = clamp(posSec, 0, END_SECONDS).toFixed(2);
    var nowEl = document.getElementById('wrTimeNow');
    if (nowEl) nowEl.textContent = formatTime(posSec);
    var measureNum = clamp(Math.floor(posEighth / 6) + 1, 1, SCORE.meta.measures);
    var sec = SCORE.sections.find(function (s) { return measureNum >= s.startMeasure && measureNum <= s.endMeasure; }) || SCORE.sections[0];
    var secNow = document.getElementById('wrSectionNow');
    if (secNow) secNow.textContent = 'Section ' + sec.label + ' · ' + sec.name;
    var barNow = document.getElementById('wrBarNow');
    if (barNow) barNow.textContent = 'Bar ' + pad2(measureNum) + ' / ' + SCORE.meta.measures;
    var chordNow = document.getElementById('wrChordNow');
    if (chordNow) {
      var p = SCORE.pedalSegments.find(function (x) { return posEighth >= x.startEighth && posEighth < x.endEighth; });
      chordNow.textContent = p ? p.chord : '';
    }
    document.querySelectorAll('[data-section-label]').forEach(function (el) {
      el.classList.toggle('is-current', el.getAttribute('data-section-label') === sec.id);
    });
    if (state.scene) state.scene.setAttribute('data-section', sec.id);
  }

  function setStatus(text, isError) {
    var el = document.getElementById('wrStatus');
    if (el) {
      el.textContent = text;
      el.classList.toggle('is-error', !!isError);
    }
  }

  function updateButtons() {
    var playBtn = document.getElementById('wrPlayBtn');
    var playLabel = document.getElementById('wrPlayLabel');
    var muteBtn = document.getElementById('wrMuteBtn');
    if (playBtn) {
      playBtn.classList.toggle('is-playing', state.status === 'playing');
      playBtn.classList.toggle('is-loading', state.status === 'loading');
      playBtn.disabled = state.status === 'loading';
      if (playLabel) {
        if (state.status === 'loading') playLabel.textContent = 'Loading…';
        else if (state.status === 'playing') playLabel.textContent = 'Pause';
        else if (state.status === 'ended') playLabel.textContent = 'Replay';
        else playLabel.textContent = 'Play';
      }
      playBtn.setAttribute('aria-label', state.status === 'playing' ? 'Pause' : state.status === 'ended' ? 'Replay from the beginning' : 'Play A Ribbon of Winterlight');
    }
    if (muteBtn) {
      muteBtn.setAttribute('aria-pressed', state.muted ? 'true' : 'false');
      muteBtn.textContent = state.muted ? 'Muted' : 'Sound on';
    }
  }

  // ------------------------------------------------------------------
  // Audio: Web Audio sampler + lookahead scheduler on one timeline
  // ------------------------------------------------------------------
  function ensureAudioContext() {
    if (audio.ctx) return audio.ctx;
    var Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) { state.useSynth = true; state.samplesLoaded = true; return null; }
    var ctx = new Ctx();
    audio.ctx = ctx;
    var master = ctx.createGain();
    master.gain.value = state.muted ? 0 : state.volume;
    var comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -18; comp.knee.value = 18; comp.ratio.value = 3;
    comp.attack.value = 0.006; comp.release.value = 0.25;
    var dry = ctx.createGain(); dry.gain.value = 0.88;
    var wet = ctx.createGain(); wet.gain.value = 0.16;
    var conv = ctx.createConvolver();
    conv.buffer = makeImpulse(ctx, 2.3, 2.8);
    dry.connect(master);
    wet.connect(conv); conv.connect(master);
    master.connect(comp); comp.connect(ctx.destination);
    audio.master = master; audio.dry = dry; audio.wet = wet; audio.compressor = comp;
    return ctx;
  }

  function makeImpulse(ctx, seconds, decay) {
    var rate = ctx.sampleRate;
    var len = Math.floor(rate * seconds);
    var buf = ctx.createBuffer(2, len, rate);
    var seed = 1234567;
    function rnd() { seed = (seed * 16807) % 2147483647; return (seed / 2147483647) * 2 - 1; }
    for (var ch = 0; ch < 2; ch++) {
      var data = buf.getChannelData(ch);
      for (var i = 0; i < len; i++) {
        var t = i / len;
        data[i] = rnd() * Math.pow(1 - t, decay) * (1 - Math.exp(-i / 180));
      }
    }
    return buf;
  }

  function setMasterGain(immediate) {
    if (!audio.ctx || !audio.master) return;
    var target = state.muted ? 0 : state.volume;
    if (immediate) audio.master.gain.value = target;
    else audio.master.gain.setTargetAtTime(target, audio.ctx.currentTime, 0.025);
  }

  function loadSamples() {
    if (state.samplesLoaded) return Promise.resolve();
    if (audio.loadingPromise) return audio.loadingPromise;
    var ctx = audio.ctx;
    if (!ctx) { state.useSynth = true; state.samplesLoaded = true; return Promise.resolve(); }
    var loaded = 0;
    function loadOne(s, attempt) {
      return fetch(BASE + 'samples/' + s.file, { cache: 'force-cache' })
        .then(function (res) { if (!res.ok) throw new Error('HTTP ' + res.status); return res.arrayBuffer(); })
        .then(function (arr) { return new Promise(function (resolve, reject) { ctx.decodeAudioData(arr, resolve, reject); }); })
        .then(function (buf) {
          audio.buffers[s.midi] = buf;
          loaded++;
          setStatus('Loading piano samples… ' + loaded + ' / ' + SAMPLE_NOTES.length);
          return true;
        })
        .catch(function (err) {
          if (attempt < 2) return new Promise(function (resolve) { setTimeout(resolve, 120 * (attempt + 1)); }).then(function () { return loadOne(s, attempt + 1); });
          console.warn('Winter Ribbon: sample load failed for ' + s.file, err);
          return false;
        });
    }
    // Load in small waves to be gentle on static hosts and avoid connection-limit resets.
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
      state.samplesLoaded = true;
      state.useSynth = Object.keys(audio.buffers).length === 0;
      audio.loadingPromise = null;
      if (state.useSynth) {
        setStatus('Piano samples unavailable — using a quiet synth fallback.', true);
        return false;
      }
      if (loaded < SAMPLE_NOTES.length) {
        setStatus('Piano loaded (' + loaded + ' / ' + SAMPLE_NOTES.length + ' samples; others use soft synth).', false);
      } else {
        setStatus('Piano samples ready.', false);
      }
      return true;
    })();
    return audio.loadingPromise;
  }

  function nearestSample(midi) {
    var best = null, bestDist = 1e9;
    SAMPLE_NOTES.forEach(function (s) {
      if (!audio.buffers[s.midi]) return;
      var d = Math.abs(s.midi - midi);
      if (d < bestDist) { bestDist = d; best = s; }
    });
    return best;
  }

  function synthNote(ev, when, durSec) {
    var ctx = audio.ctx;
    if (!ctx) return;
    var midi = ev.midi;
    var f0 = 440 * Math.pow(2, (midi - 69) / 12);
    var release = when + Math.max(0.15, durSec);
    var partials = [1, 2, 3, 4, 5, 6];
    var amps = [0.46, 0.21, 0.11, 0.065, 0.036, 0.02];
    var noteOut = ctx.createGain();
    noteOut.gain.setValueAtTime(0.0001, when);
    noteOut.gain.exponentialRampToValueAtTime(Math.max(0.002, ev.velocity * 0.42), when + 0.01);
    noteOut.gain.setValueAtTime(Math.max(0.002, ev.velocity * 0.42), release);
    noteOut.gain.exponentialRampToValueAtTime(0.0001, release + (ev.final ? 1.1 : 0.35));
    noteOut.connect(audio.dry); noteOut.connect(audio.wet);
    partials.forEach(function (n, i) {
      var o = ctx.createOscillator();
      var g = ctx.createGain();
      o.type = 'sine';
      o.frequency.value = f0 * n * (1 + 0.0004 * n * n);
      g.gain.setValueAtTime(amps[i], when);
      g.gain.exponentialRampToValueAtTime(0.0001, release + (ev.final ? 1.1 : 0.35));
      o.connect(g); g.connect(noteOut);
      o.start(when); o.stop(release + (ev.final ? 1.25 : 0.45));
    });
  }

  function scheduleNote(timed, when) {
    var ev = timed.ev;
    var durSec = Math.max(0.1, timed.release - timed.start);
    if (!audio.ctx) { return; }
    var ctx = audio.ctx;
    var sample = nearestSample(ev.midi);
    var buf = sample && audio.buffers[sample.midi];
    if (!buf) { synthNote(ev, when, durSec); return; }
    var src = ctx.createBufferSource();
    src.buffer = buf;
    src.playbackRate.value = Math.pow(2, (ev.midi - sample.midi) / 12);
    var g = ctx.createGain();
    var peak = Math.max(0.008, ev.velocity * 0.52);
    g.gain.setValueAtTime(0.0001, when);
    g.gain.exponentialRampToValueAtTime(peak, when + 0.008);
    var release = when + durSec;
    g.gain.setValueAtTime(peak, Math.max(when + 0.012, release));
    g.gain.exponentialRampToValueAtTime(0.0001, release + (timed.final ? 1.35 : 0.32));
    src.connect(g); g.connect(audio.dry); g.connect(audio.wet);
    try {
      src.start(when);
      src.stop(release + (timed.final ? 1.45 : 0.4));
    } catch (e) { return; }
    audio.sources.add(src);
    src.onended = function () { audio.sources.delete(src); };
  }

  function stopAllSources() {
    audio.sources.forEach(function (src) { try { src.stop(); } catch (e) {} });
    audio.sources.clear();
  }

  function scheduleFrom(sec) {
    var idx = 0;
    while (idx < state.eventsTimed.length && state.eventsTimed[idx].start < sec - 0.015) idx++;
    audio.nextIdx = idx;
  }

  function pumpScheduler() {
    if (state.status !== 'playing' || !audio.ctx) return;
    var ctx = audio.ctx;
    var nowPos = getCurrentPosition();
    var horizon = nowPos + 0.24;
    while (audio.nextIdx < state.eventsTimed.length && state.eventsTimed[audio.nextIdx].start <= horizon) {
      var timed = state.eventsTimed[audio.nextIdx++];
      if (timed.start < nowPos - 0.06) continue;
      var when = audio.playStartCtxTime + Math.max(timed.start, nowPos + 0.004);
      if (when < ctx.currentTime + 0.002) when = ctx.currentTime + 0.004;
      scheduleNote(timed, when);
    }
  }

  function getCurrentPosition() {
    if (state.status === 'playing' && audio.ctx) {
      return clamp(audio.ctx.currentTime - audio.playStartCtxTime, 0, END_SECONDS);
    }
    return state.positionSec;
  }

  function startRaf() {
    cancelAnimationFrame(state.rafId);
    function frame() {
      if (state.status !== 'playing') return;
      pumpScheduler();
      updateVisual(true);
      if (getCurrentPosition() >= END_SECONDS - 0.015) {
        finishPlayback();
        return;
      }
      state.rafId = requestAnimationFrame(frame);
    }
    state.rafId = requestAnimationFrame(frame);
  }

  function startScheduler() {
    if (state.schedulerTimer) clearInterval(state.schedulerTimer);
    state.schedulerTimer = setInterval(function () {
      if (state.status === 'playing') pumpScheduler();
    }, 40);
  }

  function finishPlayback() {
    state.status = 'ended';
    state.started = true;
    state.resumePending = false;
    state.positionSec = END_SECONDS;
    clearInterval(state.schedulerTimer); state.schedulerTimer = 0;
    cancelAnimationFrame(state.rafId);
    state.activeSet = {};
    setActiveVisual(SCORE.meta.totalEighths, false);
    updateVisual(false);
    updateButtons();
    setStatus('Fin — the paper roll rests. Press Replay to wind it again.', false);
  }

  function pausePlayback() {
    if (state.status !== 'playing') return;
    state.positionSec = getCurrentPosition();
    state.status = 'paused';
    clearInterval(state.schedulerTimer); state.schedulerTimer = 0;
    cancelAnimationFrame(state.rafId);
    state.resumePending = false;
    if (audio.ctx && audio.ctx.state === 'running') {
      try { audio.ctx.suspend(); state.resumePending = true; } catch (e) {}
    }
    updateVisual(false);
    updateButtons();
    setStatus('Paused — the paper waits at bar ' + pad2(clamp(Math.floor(eighthAtTime(Math.min(state.positionSec, SCORE.meta.totalSeconds)) / 6) + 1, 1, 32)) + '.', false);
  }

  async function playPlayback() {
    if (state.status === 'loading') return;
    if (state.status === 'playing') { pausePlayback(); return; }
    if (!state.layoutReady) { try { renderTape(); } catch (e) {} }
    if (state.status === 'ended' || state.positionSec >= END_SECONDS - 0.03) {
      state.positionSec = 0;
    }
    var resumingPause = state.status === 'paused' && state.resumePending;
    state.resumePending = false;
    state.started = true;
    ensureAudioContext();
    if (audio.ctx && audio.ctx.state === 'suspended') {
      try {
        var resumeEarly = audio.ctx.resume();
        if (resumeEarly && resumeEarly.catch) resumeEarly.catch(function () {});
      } catch (e) {}
    }
    if (!state.samplesLoaded && !state.useSynth) {
      state.status = 'loading';
      updateButtons();
      setStatus('Loading piano samples…', false);
      await loadSamples();
      if (state.status !== 'loading') return; // left the page / seeked during loading
    }
    ensureAudioContext();
    if (audio.ctx) {
      try { if (audio.ctx.state === 'suspended') await audio.ctx.resume(); } catch (e) {}
    }
    if (resumingPause && audio.ctx) {
      // ctx.currentTime was frozen while suspended, so existing scheduled sources and
      // playStartCtxTime already line up with positionSec without re-scheduling.
    } else {
      stopAllSources();
      audio.playStartCtxTime = audio.ctx ? audio.ctx.currentTime - state.positionSec : 0;
      scheduleFrom(state.positionSec);
    }
    state.status = 'playing';
    updateButtons();
    setStatus(state.useSynth ? 'Playing with quiet synth fallback.' : 'The brass reader is moving — let the ribbon play.', false);
    startScheduler();
    startRaf();
  }

  function seekToSeconds(sec, opts) {
    opts = opts || {};
    sec = clamp(sec, 0, END_SECONDS);
    var wasPlaying = state.status === 'playing';
    state.resumePending = false;
    clearInterval(state.schedulerTimer); state.schedulerTimer = 0;
    cancelAnimationFrame(state.rafId);
    stopAllSources();
    state.positionSec = sec;
    state.started = true;
    if (sec >= END_SECONDS - 0.02) {
      state.status = 'ended';
      state.positionSec = END_SECONDS;
      updateVisual(false); updateButtons();
      setStatus('Fin — the paper roll rests. Press Replay to wind it again.', false);
      return;
    }
    if (wasPlaying) {
      if (audio.ctx) {
        audio.playStartCtxTime = audio.ctx.currentTime - sec;
        scheduleFrom(sec);
        if (audio.ctx.state === 'suspended') { audio.ctx.resume().catch(function () {}); }
      } else {
        scheduleFrom(sec);
      }
      state.status = 'playing';
      updateButtons();
      setStatus(state.useSynth ? 'Playing with quiet synth fallback.' : 'The brass reader is moving — let the ribbon play.', false);
      startScheduler();
      startRaf();
    } else {
      state.status = 'paused';
      if (audio.ctx) {
        audio.playStartCtxTime = audio.ctx.currentTime - sec;
        scheduleFrom(sec);
        if (audio.ctx.state === 'running') { try { audio.ctx.suspend(); } catch (e) {} }
      } else {
        scheduleFrom(sec);
      }
      updateVisual(false);
      updateButtons();
      if (!opts.silent) setStatus('Paused at ' + formatTime(Math.min(sec, SCORE.meta.totalSeconds)) + ' — press Play to continue.', false);
    }
  }

  async function restartPlayback() {
    state.status = 'paused';
    state.resumePending = false;
    state.positionSec = 0;
    state.started = true;
    stopAllSources();
    clearInterval(state.schedulerTimer); state.schedulerTimer = 0;
    cancelAnimationFrame(state.rafId);
    ensureAudioContext();
    if (!state.samplesLoaded && !state.useSynth) {
      state.status = 'loading'; updateButtons(); setStatus('Loading piano samples…', false);
      await loadSamples();
      if (state.status !== 'loading') return; // left the page during loading
    }
    ensureAudioContext();
    if (audio.ctx && audio.ctx.state === 'suspended') { try { await audio.ctx.resume(); } catch (e) {} }
    state.positionSec = 0;
    state.status = 'playing';
    if (audio.ctx) audio.playStartCtxTime = audio.ctx.currentTime;
    scheduleFrom(0);
    updateButtons();
    setStatus(state.useSynth ? 'Playing with quiet synth fallback.' : 'The brass reader is moving — let the ribbon play.', false);
    startScheduler(); startRaf();
  }

  function pauseIfPlaying() {
    if (state.status === 'playing') { pausePlayback(); }
    else if (state.status === 'loading') {
      // Abort a sample load if the visitor leaves the scene or hides the tab.
      state.status = 'idle';
      state.resumePending = false;
      state.positionSec = 0;
      cancelAnimationFrame(state.rafId);
      updateButtons();
      setStatus('Press play to wind the paper roll.', false);
    }
  }

  // ------------------------------------------------------------------
  // Events & interaction
  // ------------------------------------------------------------------
  function bindEvents() {
    var playBtn = document.getElementById('wrPlayBtn');
    if (playBtn) playBtn.addEventListener('click', function () { playPlayback(); });
    var restartBtn = document.getElementById('wrRestartBtn');
    if (restartBtn) restartBtn.addEventListener('click', function () { restartPlayback(); });
    var muteBtn = document.getElementById('wrMuteBtn');
    if (muteBtn) muteBtn.addEventListener('click', function () {
      state.muted = !state.muted;
      setMasterGain(false);
      updateButtons();
    });
    var vol = document.getElementById('wrVolume');
    if (vol) vol.addEventListener('input', function () {
      state.volume = parseFloat(vol.value);
      if (state.muted && state.volume > 0) { /* keep muted until user unmutes */ }
      setMasterGain(false);
    });
    var prog = document.getElementById('wrProgress');
    if (prog) {
      prog.addEventListener('input', function () {
        seekToSeconds(parseFloat(prog.value), { silent: true });
      });
      prog.addEventListener('change', function () {
        if (document.activeElement === prog) prog.blur();
      });
    }

    // pointer hover/click on notes within tape
    state.viewport.addEventListener('pointermove', function (e) {
      var hit = e.target.closest && e.target.closest('.wr-note-hit');
      if (!hit) { hideNoteTip(); return; }
      showNoteTip(hit.getAttribute('data-wr-hit'), e);
    });
    state.viewport.addEventListener('pointerleave', hideNoteTip);
    state.viewport.addEventListener('click', function (e) {
      var hit = e.target.closest && e.target.closest('.wr-note-hit');
      if (!hit) return;
      var id = hit.getAttribute('data-wr-hit');
      var g = state.eventsById[id];
      if (!g) return;
      hideNoteTip();
      var t = timeAtEighth(g.event.startEighth);
      if (state.status === 'playing') seekToSeconds(t);
      else {
        state.started = true;
        state.status = state.status === 'ended' ? 'paused' : (state.status === 'idle' ? 'paused' : state.status);
        state.positionSec = t;
        if (state.status === 'paused' && audio.ctx) { audio.playStartCtxTime = audio.ctx.currentTime - t; scheduleFrom(t); }
        updateVisual(false); updateButtons();
        setStatus('Previewing ' + g.event.pitch + ' · ' + SOLFEGE[g.event.pitch[0]] + (g.event.pitch.indexOf('#') >= 0 ? '♯' : '') + ' at bar ' + pad2(g.event.measure) + ' — press Play to continue.', false);
      }
    });
    window.addEventListener('resize', function () {
      if (!state.built) return;
      hideNoteTip();
      var vw = state.viewport ? state.viewport.clientWidth : 0;
      if (!vw) return;
      clearTimeout(state.resizeTimer);
      state.resizeTimer = setTimeout(function () {
        if (Math.abs(vw - state.currentLayoutWidth) > 6) rebuildLayoutPreservingState(vw);
      }, 180);
    });
    document.addEventListener('visibilitychange', function () {
      if (document.hidden) pauseIfPlaying();
    });
  }

  function showNoteTip(eventId, e) {
    var g = state.eventsById[eventId];
    if (!g || !state.noteTip) return;
    var ev = g.event;
    var sol = SOLFEGE[ev.pitch[0]] + (ev.pitch.indexOf('#') >= 0 ? '♯' : '');
    state.noteTip.innerHTML = '<b>' + esc(ev.pitch + ' · ' + sol) + '</b>' + esc(' · ' + (ev.voice === 'RH' ? 'Right hand' : 'Left hand') + ' · bar ' + ev.measure + ' · ' + durationLabel(ev.durationEighths));
    var rect = state.machine.getBoundingClientRect();
    var x = clamp(e.clientX - rect.left, 90, rect.width - 90);
    var y = e.clientY - rect.top - 12;
    state.noteTip.style.left = x + 'px';
    state.noteTip.style.top = y + 'px';
    state.noteTip.classList.add('is-visible');
  }
  function hideNoteTip() {
    if (state.noteTip) state.noteTip.classList.remove('is-visible');
  }

  function rebuildLayoutPreservingState(newWidth) {
    var pos = state.status === 'playing' ? getCurrentPosition() : state.positionSec;
    var wasPlaying = state.status === 'playing';
    if (wasPlaying) pausePlayback();
    try {
      renderTape();
    } catch (e) { console.warn('Winter Ribbon layout rebuild failed', e); }
    // recompute timed events & anchors already done; preserve position
    state.positionSec = clamp(pos, 0, END_SECONDS);
    if (audio.ctx) audio.playStartCtxTime = audio.ctx.currentTime - state.positionSec;
    scheduleFrom(state.positionSec);
    if (state.started) state.status = 'paused';
    updateVisual(false);
    updateButtons();
    if (wasPlaying) playPlayback();
  }

  // ------------------------------------------------------------------
  // Public API + lifecycle
  // ------------------------------------------------------------------
  function ensureLayout() {
    if (!state.built) buildDOM();
    if (!state.viewport || state.viewport.clientWidth === 0) return false;
    if (!state.layoutReady) {
      try { renderTape(); } catch (e) {
        console.warn('Winter Ribbon render failed', e);
        setStatus('Could not draw the paper roll: ' + (e && e.message ? e.message : 'unknown error'), true);
        return false;
      }
    }
    return true;
  }

  window.WinterRibbon = {
    sceneName: 'The Winter Ribbon',
    init: function () { if (!state.built) buildDOM(); },
    ensureLayout: ensureLayout,
    pause: function () { pauseIfPlaying(); },
    isPlaying: function () { return state.status === 'playing'; },
    play: function () { return playPlayback(); },
    getState: function () {
      return {
        status: state.status, positionSec: state.status === 'playing' ? getCurrentPosition() : state.positionSec, layoutReady: state.layoutReady,
        samplesLoaded: state.samplesLoaded, samplesBuffered: Object.keys(audio.buffers).length, sourcesActive: audio.sources.size, useSynth: state.useSynth,
        activeNote: (document.getElementById('wrCurrentNote') || {}).textContent,
        currentBar: (document.getElementById('wrBarNow') || {}).textContent,
        totalSeconds: SCORE.meta.totalSeconds, endSeconds: END_SECONDS,
        photoOrnaments: state.photoGarland ? state.photoGarland.querySelectorAll('.wr-photo-orn').length : 0
      };
    },
    refreshPhotos: refreshPhotoGarland,
    seekToEighth: function (e) { seekToSeconds(timeAtEighth(e)); },
    _debug: state
  };

  function onViewChange(name) {
    if (name === 'ribbon') {
      state.lastActivation = Date.now();
      requestAnimationFrame(function () {
        ensureLayout();
        // re-measure if the view was hidden when built
        if (state.built) {
          var vw = state.viewport ? state.viewport.clientWidth : 0;
          if (vw && Math.abs(vw - state.currentLayoutWidth) > 6) {
            try { renderTape(); } catch (e) {}
          }
          updateVisual(false);
        }
      });
    } else {
      pauseIfPlaying();
    }
  }

  document.addEventListener('tou:view', function (e) { onViewChange(e.detail && e.detail.name); });
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', function () {
      buildDOM();
      var active = document.querySelector('.tou-view-ribbon.is-active');
      if (active) requestAnimationFrame(function () { onViewChange('ribbon'); });
    });
  } else {
    buildDOM();
    var active = document.querySelector('.tou-view-ribbon.is-active');
    if (active) requestAnimationFrame(function () { onViewChange('ribbon'); });
  }
})();
