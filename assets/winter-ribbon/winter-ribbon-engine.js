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
  var TP = window.TouPiano || null;
  var SAMPLE_NOTES = (TP && TP.SAMPLE_NOTES) || [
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
    contentSig: '',
    anchors: null,
    eventsById: {},
    eventsTimed: [],
    activeByEighth: null,
    activeMidis: {},
    keyElsByMidi: {},
    activeSet: {},
    ui: null,
    lastUi: {},
    rafId: 0,
    schedulerTimer: 0,
    resizeTimer: 0,
    layoutRebuildQueued: false,
    lastBuildMs: 0
  };

  var audio = {
    ctx: null,
    master: null,
    dry: null,
    wet: null,
    compressor: null,
    buffers: TP ? TP.buffers() : {},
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
  // Programme booklet — six tracks, each with its original winter poem
  // ------------------------------------------------------------------
  var PROGRAM_TRACKS = [
    { no: '01', zh: '雪景球圆舞曲', en: 'Snowglobe Waltz',
      poemZh: '雪落进玻璃球里，小灯还亮着。<br>我们轻轻转一圈，旧时光也跟着转回来。',
      poemEn: 'Snow settles in the glass while the little lights stay on. <br>One gentle turn, and all our yesterdays turn back with us.' },
    { no: '02', zh: '黄铜胡桃夹子', en: 'The Brass Nutcracker',
      poemZh: '黄铜小兵守在柜子前，替我们记得每一件完成的小事。<br>发条拧紧一点，就有一枚纪念章轻轻点头。',
      poemEn: 'A little brass soldier keeps watch over our cabinet of small wins. <br>One turn of the key, and another keepsake nods.' },
    { no: '03', zh: '星光丝带', en: 'Ribbons of Starlight',
      poemZh: '把还没说出口的心愿系在丝带上，交给窗外的星。<br>风经过的时候，它们会替我们小声许愿。',
      poemEn: 'We tie our half-spoken wishes to ribbons and hand them to the stars. <br>When the wind passes, it whispers them back for us.' },
    { no: '04', zh: '肉桂与雪', en: 'Cinnamon & Snow',
      poemZh: '炉火很小，奶茶很暖，窗外的雪下得不急不缓。<br>肉桂香漫开的时候，冬天就有了可以停靠的地方。',
      poemEn: 'The hearth is small, the tea is warm, and the snow outside takes its time. <br>When cinnamon fills the room, winter finally has somewhere to rest.' },
    { no: '05', zh: '烛光来信', en: 'A Letter by Candlelight',
      poemZh: '烛火靠在纸页边上，我们写下那些当面说不出口的话。<br>字迹很轻，却没有一句会走散。',
      poemEn: 'A candle leans close to the page while we write what is hard to say aloud. <br>The ink is light, but not one word will go astray.' },
    { no: '06', zh: '冬日微光', en: 'A Ribbon of Winterlight',
      poemZh: '长长的纸带卷过冬夜，每一个小孔都藏着一声琴音。<br>当它们连成一条光，冬天便慢慢亮了起来。',
      poemEn: 'A long paper ribbon rolls through the winter night; every tiny hole holds a piano note. <br>When they join into one line of light, the whole winter begins to glow.' }
  ];

  function programMarkup() {
    var items = PROGRAM_TRACKS.map(function (t) {
      return '<li class="wr-program__item" data-wr-track="' + t.no + '">'
        + '<p class="wr-program__no">' + t.no + '</p>'
        + '<h4 class="wr-program__name"><span class="wr-program__zh">' + t.zh + '</span><span class="wr-program__en" lang="en">' + t.en + '</span></h4>'
        + '<p class="wr-program__poem">' + t.poemZh + '</p>'
        + '<p class="wr-program__poem wr-program__poem--en" lang="en">' + t.poemEn + '</p>'
        + '</li>';
    }).join('');
    return '<section class="wr-program" aria-labelledby="wrProgramTitle">'
      + '<div class="wr-program__head"><h3 class="wr-program__title" id="wrProgramTitle">曲目册</h3></div>'
      + '<ol class="wr-program__list">' + items + '</ol>'
      + '<div class="hp-mount hp-mount--melody" id="hpMelodyMount" hidden></div>'
      + '</section>';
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
            <p class="tou-kicker">原创圣诞钢琴圆舞曲</p>
            <h2 class="wr-title">The Winter Ribbon</h2>
            <p class="wr-title-zh">冬日微光</p>
            <div class="wr-meta" aria-label="乐曲信息">
              <span><b>G 大调</b></span><i></i>
              <span><b>6/8</b></span><i></i>
              <span><b>♩ = 92</b></span><i></i>
              <span><b>32 小节</b></span><i></i>
              <span><b>约 ${formatTime(END_SECONDS)}</b></span><i></i>
              <span><b>A–B–A′–Coda</b></span>
            </div>
          </header>

          <section class="wr-machine" id="wrMachine" aria-label="自动钢琴纸卷装置">
            <div class="wr-deck" aria-hidden="true"></div>
            <div class="wr-spool wr-spool-left" aria-hidden="true"><img src="assets/winter-ribbon/graphics/wooden-spool.svg" alt=""></div>
            <div class="wr-spool wr-spool-right" aria-hidden="true"><img src="assets/winter-ribbon/graphics/wooden-spool.svg" alt=""></div>
            <div class="wr-gear wr-gear-left" aria-hidden="true"><img src="assets/winter-ribbon/graphics/brass-gear.svg" alt=""></div>
            <div class="wr-gear wr-gear-right" aria-hidden="true"><img src="assets/winter-ribbon/graphics/brass-gear.svg" alt=""></div>
            <img class="wr-roller wr-roller-left" src="assets/winter-ribbon/graphics/brass-roller.svg" alt="" aria-hidden="true">
            <img class="wr-roller wr-roller-right" src="assets/winter-ribbon/graphics/brass-roller.svg" alt="" aria-hidden="true">
            <div class="wr-tape-viewport" id="wrTapeViewport" role="img"
                 aria-label="《冬日微光》的五线谱纸卷，下方是与音符对齐的自动钢琴打孔">
              <div class="wr-tape-world" id="wrTapeWorld"></div>
            </div>
            <div class="wr-reader" id="wrReader" aria-hidden="true">
              <img class="wr-reader-frame wr-reader-frame-wide" src="assets/winter-ribbon/graphics/brass-reader-frame.svg" alt="">
              <img class="wr-reader-frame wr-reader-frame-narrow" src="assets/winter-ribbon/graphics/brass-reader-frame-narrow.svg" alt="">
              <span class="wr-read-line"></span>
              <div class="wr-reading-plaque">
                <span class="wr-reading-note" id="wrCurrentNote">—</span>
                <em id="wrCurrentSub">G 大调 · 6/8 · 待播放</em>
              </div>
            </div>
            <div class="wr-note-tip" id="wrNoteTip" role="status"></div>
          </section>

          <section class="wr-keyboard-wrap" aria-hidden="true">
            <div class="wr-keyboard" id="wrKeyboard"></div>
          </section>

          <section class="wr-console" aria-label="播放控件">
            <div class="wr-transport">
              <button class="wr-play" id="wrPlayBtn" type="button" aria-label="播放《冬日微光》">
                <svg class="wr-ico-play" viewBox="0 0 16 16" aria-hidden="true"><path d="M3.2 1.8 L13.4 8 L3.2 14.2 Z" fill="currentColor"/></svg>
                <svg class="wr-ico-pause" viewBox="0 0 16 16" aria-hidden="true"><rect x="3" y="2" width="3.6" height="12" rx=".6" fill="currentColor"/><rect x="9.4" y="2" width="3.6" height="12" rx=".6" fill="currentColor"/></svg>
                <span id="wrPlayLabel">播放</span>
              </button>
              <button class="wr-restart" id="wrRestartBtn" type="button" aria-label="从头重播">↺ 重播</button>
              <button class="wr-mute" id="wrMuteBtn" type="button" aria-pressed="false" aria-label="静音">声音 开</button>
              <label class="wr-vol"><span>音量</span><input id="wrVolume" type="range" min="0" max="1" step="0.01" value="0.8" aria-label="音量"></label>
            </div>
            <div class="wr-progress-row">
              <span class="wr-time" id="wrTimeNow">0:00</span>
              <div class="wr-progress-wrap">
                <div class="wr-sections" id="wrSections" aria-hidden="true"></div>
                <input class="wr-progress" id="wrProgress" type="range" min="0" max="${END_SECONDS.toFixed(2)}" step="0.01" value="0" aria-label="拖动进度">
              </div>
              <span class="wr-time" id="wrTimeTotal">${formatTime(END_SECONDS)}</span>
            </div>
            <div class="wr-status-row">
              <span class="wr-status" id="wrStatus" role="status">点击播放</span>
              <span class="wr-section-now" id="wrSectionNow">A 段 · 初见</span>
              <span class="wr-bar-now" id="wrBarNow">第 1 / 32 小节</span>
              <span class="wr-chord-now" id="wrChordNow">G 大调 · 6/8 · 待播放</span>
            </div>
          </section>

          ${programMarkup()}

          <footer class="wr-about">
            <p class="wr-credits">素材与许可：钢琴采样 Salamander Grand Piano V3（Alexander Holm，CC BY 3.0，已节选与移调）· 记谱 VexFlow / Bravura</p>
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
    buildActiveIndex();
    cacheUI();
    bindEvents();
    state.built = true;
  }

  function buildActiveIndex() {
    var slots = new Array(SCORE.meta.totalEighths);
    for (var i = 0; i < slots.length; i++) slots[i] = [];
    SCORE.events.forEach(function (ev) {
      for (var k = ev.startEighth; k < ev.startEighth + ev.durationEighths; k++) {
        if (slots[k]) slots[k].push(ev);
      }
    });
    state.activeByEighth = slots;
    var chords = new Array(slots.length);
    for (var c = 0; c < chords.length; c++) {
      chords[c] = '';
      for (var p = 0; p < SCORE.pedalSegments.length; p++) {
        var seg = SCORE.pedalSegments[p];
        if (c >= seg.startEighth && c < seg.endEighth) { chords[c] = seg.chord; break; }
      }
    }
    state.chordBySlot = chords;
  }

  function cacheUI() {
    var sectionLabels = Array.prototype.slice.call(document.querySelectorAll('[data-section-label]'));
    state.ui = {
      currentNote: document.getElementById('wrCurrentNote'),
      currentSub: document.getElementById('wrCurrentSub'),
      progress: document.getElementById('wrProgress'),
      timeNow: document.getElementById('wrTimeNow'),
      sectionNow: document.getElementById('wrSectionNow'),
      barNow: document.getElementById('wrBarNow'),
      chordNow: document.getElementById('wrChordNow'),
      sectionLabels: sectionLabels
    };
    state.lastUi = {};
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
          geomById[ev.id] = { x: bb.x + bb.width / 2, y: bb.y + bb.height / 2, el: el };
        } catch (err) {}
      }
      el.classList.add('wr-vex-note');
      el.setAttribute('data-wr-note', ev.id);
    });
    // fallback geometry if a notehead bbox failed (should not happen)
    ordered.forEach(function (ev, i) {
      if (!geomById[ev.id]) {
        var note = noteById[ev.id];
        var x = note ? note.getAbsoluteX() + 6 : 20 + ev.localEighth * 30;
        geomById[ev.id] = { x: x, y: ev.voice === 'RH' ? 100 : 220, el: renderedNotes[i] || null };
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

  // Decorate the moving paper roll with real memories (window.photosData) and
  // real wishes (window.appData.wishes). Photos and wish tags hang from the
  // garland ribbon in the top margin; a second, flatter form — wax-sealed wish
  // slips tucked into the blank lower margin — rests on the paper itself.
  // Content is never mocked: with nothing to show only the ribbon remains.
  function truncateText(text, max) {
    var s = String(text == null ? '' : text).replace(/\s+/g, ' ').trim();
    if (s.length <= max) return s;
    var chars = Array.from ? Array.from(s) : s.split('');
    if (chars.length <= max) return s;
    return chars.slice(0, max - 1).join('') + '…';
  }

  function thumbSrc(src) {
    if (typeof src !== 'string') return src;
    // Cloudinary uploads: request a small square thumbnail so the garland stays light.
    if (src.indexOf('res.cloudinary.com/') >= 0 && src.indexOf('/image/upload/') >= 0) {
      return src.replace('/image/upload/', '/image/upload/w_112,h_112,c_fill,g_auto,q_auto,f_auto/');
    }
    return src;
  }

  function pickWishSpread(list, count) {
    if (list.length <= count) return list.slice();
    var undone = list.filter(function (w) { return !w.completed; });
    var done = list.filter(function (w) { return !!w.completed; });
    var out = [];
    if (undone.length && done.length) {
      var wantDone = clamp(Math.round(count * done.length / list.length), 1, count - 1);
      pickPhotoSpread(undone, count - wantDone).forEach(function (w) { out.push(w); });
      pickPhotoSpread(done, wantDone).forEach(function (w) { out.push(w); });
      for (var i = 0; i < list.length && out.length < count; i++) {
        if (out.indexOf(list[i]) < 0) out.push(list[i]);
      }
      return out.slice(0, count);
    }
    return pickPhotoSpread(list, count);
  }

  function buildGarland() {
    if (!state.world) return;
    var worldW = state.worldW;
    var measuresGeom = state.measuresGeom;
    if (!worldW || !measuresGeom || !measuresGeom.length) return;
    var photos = (Array.isArray(window.photosData) ? window.photosData : []).filter(function (p) {
      return p && typeof p.src === 'string' && p.src;
    });
    var wishes = ((window.appData && Array.isArray(window.appData.wishes)) ? window.appData.wishes : []).filter(function (w) {
      return w && typeof w.text === 'string' && w.text.trim();
    });
    var sig = JSON.stringify({
      p: photos.map(function (p) { return [p.id || '', p.src]; }),
      w: wishes.map(function (w) { return [w.id || '', w.text, !!w.completed]; }),
      ww: worldW
    });
    if (sig === state.contentSig && state.photoGarland && state.photoGarland.parentNode === state.world) return;
    state.contentSig = sig;

    var old = state.world.querySelector('.wr-photo-garland');
    if (old && old.parentNode) old.parentNode.removeChild(old);
    var garland = document.createElement('div');
    garland.className = 'wr-photo-garland';
    garland.setAttribute('aria-hidden', 'true');
    var ribbon = document.createElement('div');
    ribbon.className = 'wr-photo-garland-ribbon';
    ribbon.style.width = worldW + 'px';
    garland.appendChild(ribbon);

    var stats = { hangingPhotos: 0, hangingWishes: 0, flatWishes: 0 };
    var totalUnique = photos.length + wishes.length;
    if (totalUnique > 0) {
      // Keep hanging ornaments clear of high notes / ledger lines reaching above the staff.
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

      var slotCount;
      if (totalUnique >= 18) slotCount = Math.min(totalUnique, 28);
      else if (totalUnique >= 4) slotCount = 24;
      else slotCount = Math.max(4, totalUnique * 3);

      var wishSlots = 0;
      if (wishes.length && photos.length) {
        wishSlots = Math.round(slotCount * wishes.length / totalUnique);
        if (slotCount >= 4) wishSlots = clamp(wishSlots, 2, slotCount - 2);
        else wishSlots = clamp(wishSlots, 1, slotCount - 1);
      } else if (wishes.length) {
        wishSlots = slotCount;
      }
      // Evenly interleave wish slots and photo slots.
      var kinds = [];
      var err = 0, remainingWish = wishSlots;
      for (var ki = 0; ki < slotCount; ki++) {
        var remaining = slotCount - ki;
        err += remainingWish;
        if (err >= remaining) { kinds.push('wish'); remainingWish--; err -= remaining; }
        else kinds.push('photo');
      }
      var photoCount = slotCount - wishSlots;
      var chosenPhotos = photos.length > photoCount ? pickPhotoSpread(photos, photoCount) : photos;
      var chosenWishes = wishes.length > wishSlots ? pickWishSpread(wishes, wishSlots) : wishes;

      var shapes = ['bauble', 'polaroid', 'oval'];
      var tilts = [-4, 3, -2, 4, -3, 2, 5, -5];
      var fracs = [0.62, 0.42, 0.58, 0.76, 0.36];
      var tops = [13, 15, 14, 16];
      var flatFracs = [0.46, 0.68, 0.32, 0.56, 0.8];
      var flatTops = [263, 266, 261, 265];
      var flatTilts = [-1.6, 1.4, -1, 1.8, -0.8];
      var flatXs = [];
      var totalMeasures = measuresGeom.length;
      var startM = 0;
      var endM = totalMeasures - 1;
      var pOrd = 0, wOrd = 0, flatOrd = 0;
      for (var i = 0; i < slotCount; i++) {
        var mIdx = slotCount === 1
          ? Math.floor((startM + endM) / 2)
          : Math.round(startM + (i * (endM - startM)) / (slotCount - 1));
        var mg = measuresGeom[mIdx];
        if (!mg) continue;
        if (kinds[i] === 'photo') {
          var pMinX = mg.offset + 46;
          var pMaxX = mg.offset + mg.width - 46;
          if (mIdx === 0) pMinX = mg.offset + (mg.width >= 420 ? 200 : 160);
          if (pMaxX <= pMinX) { pMinX = mg.offset + 20; pMaxX = mg.offset + mg.width - 20; }
          var desired = mg.offset + mg.width * fracs[pOrd % fracs.length];
          var x = safeX(desired, pMinX, pMaxX);
          var photo = chosenPhotos.length ? chosenPhotos[pOrd % chosenPhotos.length] : null;
          pOrd++;
          if (!photo) continue;
          var shape = shapes[stats.hangingPhotos % shapes.length];
          var orn = document.createElement('div');
          orn.className = 'wr-photo-orn wr-photo-orn--' + shape;
          orn.style.left = x.toFixed(2) + 'px';
          orn.style.setProperty('--wr-photo-top', tops[stats.hangingPhotos % tops.length] + 'px');
          orn.style.setProperty('--wr-photo-tilt', tilts[stats.hangingPhotos % tilts.length] + 'deg');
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
          img.src = thumbSrc(photo.src);
          if (img.complete && img.naturalWidth > 0) orn.classList.add('is-loaded');
          frame.appendChild(img);
          orn.appendChild(bow);
          orn.appendChild(frame);
          garland.appendChild(orn);
          stats.hangingPhotos++;
        } else {
          var wItemIndex = wOrd;
          var wish = chosenWishes.length ? chosenWishes[wItemIndex % chosenWishes.length] : null;
          var form = (wishSlots === 1) ? 'flat' : (wItemIndex % 2 === 0 ? 'hang' : 'flat');
          wOrd++;
          if (!wish) continue;
          if (form === 'hang') {
            var hMinX = mg.offset + 46;
            var hMaxX = mg.offset + mg.width - 46;
            if (mIdx === 0) hMinX = mg.offset + (mg.width >= 420 ? 200 : 160);
            if (hMaxX <= hMinX) { hMinX = mg.offset + 20; hMaxX = mg.offset + mg.width - 20; }
            var hDesired = mg.offset + mg.width * fracs[(pOrd + stats.hangingWishes + 2) % fracs.length];
            var hx = safeX(hDesired, hMinX, hMaxX);
            var tag = document.createElement('div');
            tag.className = 'wr-photo-orn wr-photo-orn--wish' + (wish.completed ? ' is-done' : '');
            tag.style.left = hx.toFixed(2) + 'px';
            tag.style.setProperty('--wr-photo-top', tops[stats.hangingWishes % tops.length] + 'px');
            tag.style.setProperty('--wr-photo-tilt', tilts[(stats.hangingWishes + 3) % tilts.length] + 'deg');
            if (wish.id) tag.setAttribute('data-wish-id', String(wish.id));
            tag.setAttribute('data-form', 'hang');
            var tBow = document.createElement('span');
            tBow.className = 'wr-photo-bow';
            var tFrame = document.createElement('span');
            tFrame.className = 'wr-photo-frame wr-wish-hang-frame';
            var tText = document.createElement('span');
            tText.className = 'wr-wish-tag-text';
            tText.textContent = truncateText(wish.text, 20);
            tFrame.appendChild(tText);
            if (wish.completed) {
              var tSeal = document.createElement('span');
              tSeal.className = 'wr-wish-tag-seal';
              tSeal.textContent = '✦';
              tFrame.appendChild(tSeal);
            }
            tag.appendChild(tBow);
            tag.appendChild(tFrame);
            garland.appendChild(tag);
            stats.hangingWishes++;
          } else {
            var sMinX = mg.offset + 74;
            var sMaxX = mg.offset + mg.width - 74;
            if (sMaxX <= sMinX) { sMinX = mg.offset + 16; sMaxX = mg.offset + mg.width - 16; }
            var sx = clamp(mg.offset + mg.width * flatFracs[flatOrd % flatFracs.length], sMinX, sMaxX);
            // Keep flat slips separated from each other so the lower margin stays airy.
            while (flatXs.length && Math.abs(sx - flatXs[flatXs.length - 1]) < 150) {
              if (sx + 16 <= sMaxX) sx += 16;
              else if (sx - 16 >= sMinX) sx -= 16;
              else break;
            }
            if (flatXs.length && Math.abs(sx - flatXs[flatXs.length - 1]) < 150) { flatOrd++; continue; }
            flatXs.push(sx);
            var slip = document.createElement('div');
            slip.className = 'wr-wish-slip' + (wish.completed ? ' is-done' : '');
            slip.style.left = sx.toFixed(2) + 'px';
            slip.style.setProperty('--wr-slip-top', flatTops[flatOrd % flatTops.length] + 'px');
            slip.style.setProperty('--wr-slip-tilt', flatTilts[flatOrd % flatTilts.length] + 'deg');
            if (wish.id) slip.setAttribute('data-wish-id', String(wish.id));
            slip.setAttribute('data-form', 'flat');
            var seal = document.createElement('span');
            seal.className = 'wr-wish-slip-seal';
            seal.textContent = wish.completed ? '✦' : '·';
            var sText = document.createElement('span');
            sText.className = 'wr-wish-slip-text';
            sText.textContent = truncateText(wish.text, 12);
            slip.appendChild(seal);
            slip.appendChild(sText);
            garland.appendChild(slip);
            stats.flatWishes++;
            flatOrd++;
          }
        }
      }
    }
    state.world.appendChild(garland);
    state.photoGarland = garland;
    state.garlandStats = stats;
  }

  function refreshPhotoGarland() {
    if (!state.layoutReady || !state.world) return;
    buildGarland();
  }

  function createTapeAssembly(cfg) {
    return {
      cfg: cfg,
      fragments: [],
      measuresGeom: [],
      eventsById: {},
      offset: cfg.lead,
      nextIndex: 0,
      t0: performance.now(),
      elapsedMs: 0
    };
  }

  function renderNextMeasure(asm) {
    var i = asm.nextIndex;
    if (i >= SCORE.measures.length) return false;
    var m = SCORE.measures[i];
    var r = renderMeasure(m, i, asm.cfg);
    r.wrapper.style.left = asm.offset + 'px';
    r.offset = asm.offset;
    asm.measuresGeom.push(r);
    asm.fragments.push(r.wrapper);
    m.events = undefined;
    r.events.forEach(function (ev) {
      var g = r.geomById[ev.id] || { x: 20, y: 100 };
      var eventGeom = { x: r.offset + g.x, y: g.y, measureOffset: r.offset };
      asm.eventsById[ev.id] = {
        event: ev, x: eventGeom.x, y: eventGeom.y, noteEl: g.el || null, holeEl: null, hitEl: null
      };
    });
    asm.offset += r.width;
    asm.nextIndex++;
    return true;
  }

  function finalizeTapeAssembly(asm, vw, vpLeftInMachine) {
    var cfg = asm.cfg;
    var fragments = asm.fragments;
    var measuresGeom = asm.measuresGeom;
    var musicEndX = asm.offset;
    var worldW = musicEndX + cfg.endPad;
    state.currentLayoutWidth = vw;
    state.config = cfg;
    state.eventsById = asm.eventsById;
    state.worldW = worldW;
    state.measuresGeom = measuresGeom;

    // Anchors: one per eighth (the left hand plays every eighth), averaged with any right-hand
    // onset on the same tick so the reading line sits exactly on the shared musical beat.
    var anchorSum = {}, anchorCount = {};
    Object.keys(asm.eventsById).forEach(function (id) {
      var g = asm.eventsById[id];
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

    // Build holes SVG (two perforation lanes, strictly aligned under noteheads).
    // Markup is assembled as one string: far cheaper than 700+ createElementNS calls.
    var ns = 'http://www.w3.org/2000/svg';
    var holesSvg = document.createElementNS(ns, 'svg');
    holesSvg.setAttribute('class', 'wr-holes-svg');
    holesSvg.setAttribute('width', String(worldW));
    holesSvg.setAttribute('height', String(TAPE_H));
    holesSvg.setAttribute('viewBox', '0 0 ' + worldW + ' ' + TAPE_H);
    holesSvg.setAttribute('aria-hidden', 'true');
    var laneEndX = worldW - 8;
    var holeMarkup = [];
    holeMarkup.push('<rect x="0" y="' + (LANE_RH.top - 2) + '" width="' + laneEndX + '" height="' + (LANE_RH.height + 4) + '" class="wr-lane-bg"/>');
    holeMarkup.push('<rect x="0" y="' + (LANE_LH.top - 2) + '" width="' + laneEndX + '" height="' + (LANE_LH.height + 4) + '" class="wr-lane-bg"/>');
    holeMarkup.push('<path d="M0 ' + (LANE_RH.top + LANE_RH.height / 2) + ' H' + laneEndX + '" class="wr-lane-rule"/>');
    holeMarkup.push('<path d="M0 ' + (LANE_LH.top + LANE_LH.height / 2) + ' H' + laneEndX + '" class="wr-lane-rule"/>');
    holeMarkup.push('<text x="8" y="' + (LANE_RH.top + 10) + '" class="wr-lane-label">RH</text>');
    holeMarkup.push('<text x="8" y="' + (LANE_LH.top + 10) + '" class="wr-lane-label">LH</text>');
    // faint measure dividers through the lanes
    measuresGeom.forEach(function (mg) {
      holeMarkup.push('<path d="M' + mg.offset + ' ' + (LANE_RH.top - 2) + ' V' + (LANE_LH.top + LANE_LH.height + 2) + '" stroke="rgba(120,96,70,.12)" stroke-width=".6"/>');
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
      holeMarkup.push('<rect x="' + startX.toFixed(2) + '" y="' + y.toFixed(2) + '" width="' + w.toFixed(2) + '" height="' + HOLE_H + '" rx="' + (HOLE_H / 2).toFixed(2) + '" class="wr-hole" data-wr-hole="' + ev.id + '"/>');
    });
    holesSvg.innerHTML = holeMarkup.join('');
    var holeEls = holesSvg.querySelectorAll('.wr-hole');
    for (var hi = 0; hi < holeEls.length; hi++) {
      var hid = holeEls[hi].getAttribute('data-wr-hole');
      if (state.eventsById[hid]) state.eventsById[hid].holeEl = holeEls[hi];
    }

    // Hitboxes for hover/click note inspection (at true rendered notehead positions)
    var hitsSvg = document.createElementNS(ns, 'svg');
    hitsSvg.setAttribute('class', 'wr-hits-svg');
    hitsSvg.setAttribute('width', String(worldW));
    hitsSvg.setAttribute('height', String(TAPE_H));
    hitsSvg.setAttribute('viewBox', '0 0 ' + worldW + ' ' + TAPE_H);
    hitsSvg.setAttribute('aria-hidden', 'true');
    var hitMarkup = [];
    SCORE.events.forEach(function (ev) {
      var g = state.eventsById[ev.id];
      if (!g) return;
      hitMarkup.push('<rect x="' + (g.x - 11).toFixed(2) + '" y="' + (g.y - 10).toFixed(2) + '" width="22" height="20" rx="5" class="wr-note-hit" data-wr-hit="' + ev.id + '"/>');
    });
    hitsSvg.innerHTML = hitMarkup.join('');

    // End plate
    var endPlate = document.createElement('div');
    endPlate.className = 'wr-tape-end';
    endPlate.style.left = (musicEndX + 20) + 'px';
    endPlate.style.width = (cfg.endPad - 40) + 'px';
    endPlate.innerHTML = `<img src="assets/winter-ribbon/graphics/ribbon-crest.svg" alt=""><b>Fin</b><span>A Ribbon of Winterlight</span><em>for the two of us, always</em>`;

    state.world.innerHTML = '';
    state.contentSig = '';
    state.world.style.width = worldW + 'px';
    fragments.forEach(function (f) { state.world.appendChild(f); });
    state.world.appendChild(holesSvg);
    state.world.appendChild(hitsSvg);
    state.world.appendChild(endPlate);
    buildGarland();
    state.hitsSvg = hitsSvg;

    // layout read head
    var readX = Math.round(vw * (cfg.compact ? 0.42 : 0.34));
    state.readX = readX;
    state.machine.style.setProperty('--wr-reader-left', (vpLeftInMachine + readX).toFixed(1) + 'px');
    state.layoutReady = true;
    state.lastBuildMs = Math.round((asm.elapsedMs || 0) + (performance.now() - asm.t0));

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

  function renderTape() {
    if (!VF) { setStatus('乐谱未能载入，请刷新页面。', true); return; }
    var vw = state.viewport.clientWidth;
    if (!vw) return; // hidden; will render when visible
    state.renderToken = (state.renderToken || 0) + 1; // cancel any progressive warm-up
    state.warmInProgress = false;
    var asm = createTapeAssembly(layoutConfig(vw));
    while (renderNextMeasure(asm)) {}
    var vpRect = state.viewport.getBoundingClientRect();
    var mRect = state.machine.getBoundingClientRect();
    var vpLeftInMachine = vpRect.left - mRect.left;
    finalizeTapeAssembly(asm, vw, vpLeftInMachine);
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
  // Visual update (only tiny active-set diffs and changed labels per frame)
  // ------------------------------------------------------------------
  function collectActive(posEighth, showActive) {
    var ids = {}, midis = {}, events = [];
    if (!showActive || !state.activeByEighth) return { events: events, ids: ids, midis: midis };
    var slot = Math.floor(clamp(posEighth, 0, SCORE.meta.totalEighths - 1e-6));
    var list = state.activeByEighth[slot] || [];
    for (var i = 0; i < list.length; i++) {
      var ev = list[i];
      events.push(ev);
      ids[ev.id] = true;
      midis[ev.midi] = true;
    }
    return { events: events, ids: ids, midis: midis };
  }

  function applyActiveVisual(nextIds, nextMidis) {
    var prevIds = state.activeSet;
    var id;
    for (id in prevIds) {
      if (nextIds[id]) continue;
      var g = state.eventsById[id];
      if (g) {
        if (g.noteEl) g.noteEl.classList.remove('is-active');
        if (g.holeEl) g.holeEl.classList.remove('is-active');
      }
    }
    for (id in nextIds) {
      if (prevIds[id]) continue;
      var g2 = state.eventsById[id];
      if (g2) {
        if (g2.noteEl) g2.noteEl.classList.add('is-active');
        if (g2.holeEl) g2.holeEl.classList.add('is-active');
      }
    }
    // keyboard diff
    var prevMidis = state.activeMidis;
    var midi;
    for (midi in prevMidis) {
      if (nextMidis[midi]) continue;
      var offEls = state.keyElsByMidi[Number(midi)] || [];
      for (var a = 0; a < offEls.length; a++) offEls[a].classList.remove('is-active');
    }
    for (midi in nextMidis) {
      if (prevMidis[midi]) continue;
      var onEls = state.keyElsByMidi[Number(midi)] || [];
      for (var b = 0; b < onEls.length; b++) onEls[b].classList.add('is-active');
    }
    state.activeSet = nextIds;
    state.activeMidis = nextMidis;
    return nextIds;
  }

  function durationLabel(d) {
    return d === 1 ? '八分音符' : d === 2 ? '四分音符' : d === 3 ? '附点四分音符' : d + ' 个八分音符';
  }
  function sectionLabelZh(sec) {
    var shortName = String(sec.name || '').split('·')[0].trim();
    return (sec.label === 'Coda' ? '尾声' : sec.label + ' 段') + ' · ' + shortName;
  }

  function updateReadingPlaque(activeEvents, showActive) {
    var ui = state.ui;
    if (!ui || !ui.currentNote || !ui.currentSub) return;
    var noteText, subText;
    if (!showActive) {
      if (state.status === 'ended') {
        noteText = 'Fin';
        subText = 'A Ribbon of Winterlight';
      } else {
        noteText = '—';
        subText = 'G 大调 · 6/8 · 待播放';
      }
    } else if (!activeEvents.length) {
      noteText = '—';
      subText = '休止';
    } else {
      var rh = null, lh = null;
      for (var i = 0; i < activeEvents.length; i++) {
        var e = activeEvents[i];
        if (e.voice === 'RH' && (!rh || e.startEighth > rh.startEighth)) rh = e;
        else if (e.voice === 'LH' && (!lh || e.startEighth > lh.startEighth)) lh = e;
      }
      var main = rh || lh;
      var sol = SOLFEGE[main.pitch[0]] + (main.pitch.indexOf('#') >= 0 ? '♯' : '');
      noteText = main.pitch + ' · ' + sol;
      subText = '第 ' + pad2(main.measure) + ' 小节 · ' + (main.voice === 'RH' ? '右手' : '左手') + ' · ' + durationLabel(main.durationEighths) + (rh && lh ? ' · 左手 ' + lh.pitch : '');
    }
    if (state.lastUi.plaqueNote !== noteText) {
      ui.currentNote.textContent = noteText;
      state.lastUi.plaqueNote = noteText;
    }
    if (state.lastUi.plaqueSub !== subText) {
      ui.currentSub.textContent = subText;
      state.lastUi.plaqueSub = subText;
    }
  }

  function updateVisual(advanceStatus) {
    if (!state.layoutReady) return;
    if (!state.ui) cacheUI();
    var ui = state.ui;
    var last = state.lastUi;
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
    var playing = state.status === 'playing';
    if (last.playingClass !== playing) {
      state.machine.classList.toggle('is-playing', playing);
      last.playingClass = playing;
    }

    var active = collectActive(posEighth, showActive);
    applyActiveVisual(active.ids, active.midis);
    updateReadingPlaque(active.events, showActive);

    // progress & counters (string-compared so unchanged labels are not rewritten)
    if (ui.progress && document.activeElement !== ui.progress) {
      var progVal = clamp(posSec, 0, END_SECONDS).toFixed(2);
      if (last.progVal !== progVal) { ui.progress.value = progVal; last.progVal = progVal; }
    }
    var timeText = formatTime(posSec);
    if (ui.timeNow && last.timeText !== timeText) { ui.timeNow.textContent = timeText; last.timeText = timeText; }
    var measureNum = clamp(Math.floor(posEighth / 6) + 1, 1, SCORE.meta.measures);
    var sec = SCORE.sections.find(function (s) { return measureNum >= s.startMeasure && measureNum <= s.endMeasure; }) || SCORE.sections[0];
    var secText = sectionLabelZh(sec);
    if (ui.sectionNow && last.secText !== secText) { ui.sectionNow.textContent = secText; last.secText = secText; }
    var barText = '第 ' + measureNum + ' / ' + SCORE.meta.measures + ' 小节';
    if (ui.barNow && last.barText !== barText) { ui.barNow.textContent = barText; last.barText = barText; }
    var chordSlot = (state.chordBySlot && state.chordBySlot[Math.min(Math.floor(posEighth), SCORE.meta.totalEighths - 1)]) || '';
    var chordText = (state.status === 'playing' || (state.status === 'paused' && state.started)) ? chordSlot : 'G 大调 · 6/8 · 待播放';
    if (ui.chordNow && last.chordText !== chordText) { ui.chordNow.textContent = chordText; last.chordText = chordText; }
    if (last.sectionId !== sec.id) {
      last.sectionId = sec.id;
      for (var i = 0; i < ui.sectionLabels.length; i++) {
        var el = ui.sectionLabels[i];
        el.classList.toggle('is-current', el.getAttribute('data-section-label') === sec.id);
      }
      if (state.scene) state.scene.setAttribute('data-section', sec.id);
    }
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
        if (state.status === 'loading') playLabel.textContent = '正在准备…';
        else if (state.status === 'playing') playLabel.textContent = '暂停';
        else if (state.status === 'ended') playLabel.textContent = '重播';
        else playLabel.textContent = '播放';
      }
      playBtn.setAttribute('aria-label', state.status === 'playing' ? '暂停' : state.status === 'ended' ? '从头重播' : state.status === 'loading' ? '正在准备…' : '播放《冬日微光》');
    }
    if (muteBtn) {
      muteBtn.setAttribute('aria-pressed', state.muted ? 'true' : 'false');
      muteBtn.textContent = state.muted ? '声音 关' : '声音 开';
      muteBtn.setAttribute('aria-label', state.muted ? '取消静音' : '静音');
    }
  }

  // ------------------------------------------------------------------
  // Audio: Web Audio sampler + lookahead scheduler on one timeline
  // ------------------------------------------------------------------
  function ensureAudioContext() {
    if (audio.ctx) return audio.ctx;
    var Ctx = window.AudioContext || window.webkitAudioContext;
    var ctx = TP ? TP.ensureRunning() : (Ctx ? new Ctx() : null);
    if (!ctx) { state.useSynth = true; state.samplesLoaded = true; return null; }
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

  function syncSharedSamples() {
    if (!TP) return;
    var ts = TP.getState();
    audio.buffers = TP.buffers();
    if (ts.samplesLoaded) {
      state.samplesLoaded = true;
      state.useSynth = ts.useSynth;
    }
  }

  function loadSamples() {
    syncSharedSamples();
    if (state.samplesLoaded) return Promise.resolve();
    if (audio.loadingPromise) return audio.loadingPromise;
    var ctx = audio.ctx;
    if (!ctx) { state.useSynth = true; state.samplesLoaded = true; return Promise.resolve(); }
    if (TP) {
      var lastShown = -1;
      audio.loadingPromise = TP.loadSamples(function (info) {
        if (info.loaded === lastShown) return;
        lastShown = info.loaded;
        if (state.status === 'loading' || state.status === 'idle') {
          setStatus('正在准备… ' + info.loaded + ' / ' + info.total);
        }
      }).then(function (loadedCount) {
        var ts = TP.getState();
        audio.buffers = TP.buffers();
        state.samplesLoaded = true;
        state.useSynth = ts.useSynth;
        audio.loadingPromise = null;
        if (state.useSynth) {
          setStatus('轻音色模式', false);
          return false;
        }
        setStatus('点击播放', false);
        return true;
      });
      return audio.loadingPromise;
    }
    var loaded = 0;
    function loadOne(s, attempt) {
      return fetch(BASE + 'samples/' + s.file, { cache: 'force-cache' })
        .then(function (res) { if (!res.ok) throw new Error('HTTP ' + res.status); return res.arrayBuffer(); })
        .then(function (arr) { return new Promise(function (resolve, reject) { ctx.decodeAudioData(arr, resolve, reject); }); })
        .then(function (buf) {
          audio.buffers[s.midi] = buf;
          loaded++;
          setStatus('正在准备… ' + loaded + ' / ' + SAMPLE_NOTES.length);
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
        setStatus('轻音色模式', false);
        return false;
      }
      if (loaded < SAMPLE_NOTES.length) {
        setStatus('点击播放', false);
      } else {
        setStatus('点击播放', false);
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
    stopAllSources();
    updateVisual(false);
    updateButtons();
    setStatus('点击播放', false);
  }

  function pausePlayback() {
    if (state.status !== 'playing') return;
    state.positionSec = getCurrentPosition();
    state.status = 'paused';
    clearInterval(state.schedulerTimer); state.schedulerTimer = 0;
    cancelAnimationFrame(state.rafId);
    state.resumePending = false;
    stopAllSources();
    updateVisual(false);
    updateButtons();
    setStatus('点击播放', false);
  }

  async function playPlayback() {
    if (state.status === 'loading') return;
    if (state.status === 'playing') { pausePlayback(); return; }
    if (!state.layoutReady) { try { ensureLayout(); } catch (e) {} }
    if (state.status === 'ended' || state.positionSec >= END_SECONDS - 0.03) {
      state.positionSec = 0;
    }
    state.resumePending = false;
    state.started = true;
    syncSharedSamples();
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
      setStatus('正在准备…', false);
      await loadSamples();
      if (state.status !== 'loading') return; // left the page / seeked during loading
    }
    ensureAudioContext();
    if (audio.ctx) {
      try { if (audio.ctx.state === 'suspended') await audio.ctx.resume(); } catch (e) {}
    }
    // Always (re)schedule from the saved position. The shared AudioContext keeps
    // running between scenes, so we never rely on a frozen context clock.
    stopAllSources();
    audio.playStartCtxTime = audio.ctx ? audio.ctx.currentTime - state.positionSec : 0;
    scheduleFrom(state.positionSec);
    state.status = 'playing';
    updateButtons();
    setStatus(state.useSynth ? '轻音色模式' : '正在演奏', false);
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
      setStatus('点击播放', false);
      return;
    }
    if (wasPlaying) {
      if (audio.ctx) {
        audio.playStartCtxTime = audio.ctx.currentTime - sec;
        scheduleFrom(sec);
        if (audio.ctx.state === 'suspended') {
          try { var pr = audio.ctx.resume(); if (pr && pr.catch) pr.catch(function () {}); } catch (e) {}
        }
      } else {
        scheduleFrom(sec);
      }
      state.status = 'playing';
      updateButtons();
      setStatus(state.useSynth ? '轻音色模式' : '正在演奏', false);
      startScheduler();
      startRaf();
    } else {
      state.status = 'paused';
      if (audio.ctx) {
        audio.playStartCtxTime = audio.ctx.currentTime - sec;
        scheduleFrom(sec);
      } else {
        scheduleFrom(sec);
      }
      updateVisual(false);
      updateButtons();
      if (!opts.silent) setStatus('点击播放', false);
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
    syncSharedSamples();
    ensureAudioContext();
    if (audio.ctx && audio.ctx.state === 'suspended') {
      try { var rr = audio.ctx.resume(); if (rr && rr.catch) rr.catch(function () {}); } catch (e) {}
    }
    if (!state.samplesLoaded && !state.useSynth) {
      state.status = 'loading'; updateButtons(); setStatus('正在准备…', false);
      await loadSamples();
      if (state.status !== 'loading') return; // left the page during loading
    }
    ensureAudioContext();
    if (audio.ctx && audio.ctx.state === 'suspended') { try { await audio.ctx.resume(); } catch (e) {} }
    state.positionSec = 0;
    state.status = 'playing';
    stopAllSources();
    if (audio.ctx) audio.playStartCtxTime = audio.ctx.currentTime;
    scheduleFrom(0);
    updateButtons();
    setStatus(state.useSynth ? '轻音色模式' : '正在演奏', false);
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
      setStatus('点击播放', false);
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
        setStatus('试听 ' + g.event.pitch + ' · ' + SOLFEGE[g.event.pitch[0]] + (g.event.pitch.indexOf('#') >= 0 ? '♯' : '') + ' · 第 ' + g.event.measure + ' 小节 · 点击播放继续', false);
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
        setStatus('纸卷绘制失败，请刷新页面。', true);
        return false;
      }
    }
    return true;
  }

  // Pre-render the paper roll while the visitor is still on the tree map so the
  // first visit to chapter 06 is instant. Temporarily lays the hidden view out
  // in-flow (invisible, same task) so the measured width matches the real view.
  function measureRibbonViewport() {
    if (state.viewport && state.viewport.clientWidth > 0) {
      var vp = state.viewport.getBoundingClientRect();
      var mc = state.machine.getBoundingClientRect();
      return { vw: state.viewport.clientWidth, vpLeft: vp.left - mc.left };
    }
    var view = document.querySelector('.tou-view-ribbon');
    if (!view) return null;
    var wasHidden = view.hasAttribute('hidden');
    var prevStyle = view.getAttribute('style') || '';
    view.removeAttribute('hidden');
    // In-flow but invisible for one synchronous layout so the width and scrollbar
    // match what the real visible view will have.
    view.style.cssText = 'display:block;visibility:hidden;pointer-events:none;';
    var out = null;
    try {
      if (state.viewport && state.viewport.clientWidth > 0) {
        var vpr = state.viewport.getBoundingClientRect();
        var mcr = state.machine.getBoundingClientRect();
        out = { vw: state.viewport.clientWidth, vpLeft: vpr.left - mcr.left };
      }
    } catch (e) { out = null; }
    view.style.cssText = prevStyle;
    if (wasHidden) view.setAttribute('hidden', '');
    return out;
  }

  function warmLayout() {
    if (document.body.getAttribute('data-active-page') !== 'christmas') return false;
    if (!state.built) buildDOM();
    if (state.layoutReady) {
      refreshPhotoGarland();
      return true;
    }
    var view = document.querySelector('.tou-view-ribbon');
    if (!view) return false;
    if (view.classList.contains('is-active')) return ensureLayout();
    if (state.warmInProgress) return true;
    var page = document.getElementById('page-christmas');
    if (page && !page.classList.contains('active') && !page.classList.contains('visible')) return false;
    if (!VF) return false;
    var measured = measureRibbonViewport();
    if (!measured || !measured.vw) return false;

    state.warmInProgress = true;
    var token = state.renderToken = (state.renderToken || 0) + 1;
    var asm = createTapeAssembly(layoutConfig(measured.vw));

    function step(deadline) {
      if (token !== state.renderToken) { state.warmInProgress = false; return; }
      var started = performance.now();
      if (deadline && !deadline.didTimeout) {
        var didOne = false;
        while (asm.nextIndex < SCORE.measures.length && performance.now() - started < 9) {
          if (didOne && deadline.timeRemaining && deadline.timeRemaining() < 3) break;
          renderNextMeasure(asm);
          didOne = true;
        }
      } else {
        for (var n = 0; n < 2 && asm.nextIndex < SCORE.measures.length; n++) renderNextMeasure(asm);
      }
      asm.elapsedMs += performance.now() - started;
      if (token !== state.renderToken) { state.warmInProgress = false; return; }
      if (asm.nextIndex < SCORE.measures.length) {
        if (window.requestIdleCallback) window.requestIdleCallback(step, { timeout: 140 });
        else setTimeout(function () { step(null); }, 16);
        return;
      }
      state.warmInProgress = false;
      try {
        finalizeTapeAssembly(asm, measured.vw, measured.vpLeft);
      } catch (e) {
        console.warn('Winter Ribbon warm render failed', e);
      }
    }

    if (window.requestIdleCallback) window.requestIdleCallback(step, { timeout: 140 });
    else setTimeout(function () { step(null); }, 16);
    return true;
  }

  window.WinterRibbon = {
    sceneName: 'The Winter Ribbon',
    init: function () { if (!state.built) buildDOM(); },
    ensureLayout: ensureLayout,
    warm: warmLayout,
    pause: function () { pauseIfPlaying(); },
    isPlaying: function () { return state.status === 'playing'; },
    play: function () { return playPlayback(); },
    getState: function () {
      var stats = state.garlandStats || { hangingPhotos: 0, hangingWishes: 0, flatWishes: 0 };
      return {
        status: state.status, positionSec: state.status === 'playing' ? getCurrentPosition() : state.positionSec, layoutReady: state.layoutReady,
        samplesLoaded: state.samplesLoaded, samplesBuffered: Object.keys(audio.buffers).length, sourcesActive: audio.sources.size, useSynth: state.useSynth,
        activeNote: (document.getElementById('wrCurrentNote') || {}).textContent,
        currentBar: (document.getElementById('wrBarNow') || {}).textContent,
        totalSeconds: SCORE.meta.totalSeconds, endSeconds: END_SECONDS,
        photoOrnaments: state.photoGarland ? state.photoGarland.querySelectorAll('.wr-photo-orn').length : 0,
        hangingPhotos: stats.hangingPhotos || 0,
        hangingWishes: stats.hangingWishes || 0,
        flatWishes: stats.flatWishes || 0,
        wishSlips: state.photoGarland ? state.photoGarland.querySelectorAll('.wr-wish-slip').length : 0
      };
    },
    refreshPhotos: refreshPhotoGarland,
    refreshContent: refreshPhotoGarland,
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
