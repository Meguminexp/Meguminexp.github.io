#!/usr/bin/env node
/**
 * Visual + functional verification for The Winter Ribbon (headless Chrome CDP).
 * Usage: node tools/winter_ribbon_test.mjs [outDir] [baseUrl]
 */
import { spawn } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { setTimeout as sleep } from 'node:timers/promises';
import path from 'node:path';

const outDir = process.argv[2] || '.refine-backup/wr';
const base = process.argv[3] || 'http://127.0.0.1:8000/index.html';
mkdirSync(outDir, { recursive: true });
const CHROME = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const PORT = 9337;
const chrome = spawn(CHROME, [
  '--headless=new', `--remote-debugging-port=${PORT}`, `--user-data-dir=/tmp/wr-chrome-${Date.now()}`,
  '--no-first-run', '--no-default-browser-check', '--disable-gpu', '--hide-scrollbars',
  '--force-color-profile=srgb', '--autoplay-policy=no-user-gesture-required',
  '--mute-audio', 'about:blank'
], { stdio: 'ignore' });

async function waitJson(url, tries = 80) {
  for (let i = 0; i < tries; i++) {
    try { const r = await fetch(url); if (r.ok) return await r.json(); } catch (e) {}
    await sleep(150);
  }
  throw new Error('Chrome CDP not available');
}
class CDP {
  constructor(wsUrl) {
    this.ws = new WebSocket(wsUrl); this.id = 0; this.pending = new Map(); this.handlers = new Map();
    this.ready = new Promise((res, rej) => { this.ws.onopen = res; this.ws.onerror = rej; });
    this.ws.onmessage = (ev) => {
      const m = JSON.parse(ev.data);
      if (m.id && this.pending.has(m.id)) {
        const { res, rej } = this.pending.get(m.id); this.pending.delete(m.id);
        m.error ? rej(new Error(JSON.stringify(m.error))) : res(m.result);
      } else if (m.method) (this.handlers.get(m.method) || []).forEach(fn => fn(m.params));
    };
  }
  send(method, params = {}) { const id = ++this.id; return new Promise((res, rej) => { this.pending.set(id, { res, rej }); this.ws.send(JSON.stringify({ id, method, params })); }); }
  on(method, fn) { if (!this.handlers.has(method)) this.handlers.set(method, []); this.handlers.get(method).push(fn); }
  once(method) { return new Promise(res => { const fn = (p) => { const arr = this.handlers.get(method) || []; this.handlers.set(method, arr.filter(f => f !== fn)); res(p); }; this.on(method, fn); }); }
  async evaluate(expression) { const r = await this.send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true }); if (r.exceptionDetails) throw new Error(r.exceptionDetails.text + ' ' + (r.exceptionDetails.exception?.description || '')); return r.result.value; }
  async screenshot(file, fullPage = false) {
    const params = { format: 'png' };
    if (fullPage) {
      const metrics = await this.send('Page.getLayoutMetrics'); const cs = metrics.cssContentSize;
      params.clip = { x: 0, y: 0, width: Math.ceil(cs.width), height: Math.ceil(cs.height), scale: 1 };
      params.captureBeyondViewport = true;
    }
    const r = await this.send('Page.captureScreenshot', params);
    writeFileSync(file, Buffer.from(r.data, 'base64'));
  }
}

await waitJson(`http://127.0.0.1:${PORT}/json/version`);
const target = await (await fetch(`http://127.0.0.1:${PORT}/json/new?about:blank`, { method: 'PUT' })).json();
const cdp = new CDP(target.webSocketDebuggerUrl); await cdp.ready;
await cdp.send('Page.enable'); await cdp.send('Runtime.enable');
await cdp.send('Network.enable');
const BLOCKED = ['*firestore.googleapis.com*', '*firebaseio.com*', '*cloudinary.com*'];
await cdp.send('Network.setBlockedURLs', { urls: BLOCKED });
const logs = [];
cdp.on('Runtime.consoleAPICalled', (p) => { if (p.type === 'error' || p.type === 'warning') logs.push(p.type + ': ' + p.args.map(a => a.value || a.description || '').join(' ').slice(0, 400)); });
cdp.on('Runtime.exceptionThrown', (p) => logs.push('exception: ' + (p.exceptionDetails.text || '') + ' ' + (p.exceptionDetails.exception?.description || '').slice(0, 400)));

async function setViewport(width, height, mobile = false) {
  await cdp.send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: mobile ? 2 : 1, mobile });
  if (mobile) await cdp.send('Emulation.setTouchEmulationEnabled', { enabled: true });
}

await setViewport(1440, 900, false);
await cdp.send('Page.navigate', { url: base });
await cdp.once('Page.loadEventFired');
await sleep(1400);
for (let i = 0; i < 80; i++) {
  const ready = await cdp.evaluate(`!!(window.WinterRibbon && window.WINTER_RIBBON_SCORE && window.Vex && window.Vex.Flow && window.TouCarols)`);
  if (ready) break;
  await sleep(150);
}
await cdp.evaluate(`
  window._currentIdentity = { id: 'her', name: '狗狗雅', emoji: '🐶', kaomoji: '₍ᐢ. .ᐢ₎', color: '#f0a0c0' };
  document.getElementById('loginOverlay').classList.add('hidden');
  (() => {
    const mk = (label, c1, c2, kind) => 'data:image/svg+xml;utf8,' + encodeURIComponent(
      '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 420 300"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop stop-color="'+c1+'"/><stop offset="1" stop-color="'+c2+'"/></linearGradient></defs><rect width="420" height="300" fill="url(#g)"/><circle cx="318" cy="76" r="46" fill="rgba(255,255,255,.28)"/>' +
      (kind === 'snow' ? '<g fill="rgba(255,255,255,.5)"><circle cx="60" cy="70" r="4"/><circle cx="130" cy="110" r="3"/><circle cx="220" cy="60" r="4"/><circle cx="280" cy="170" r="3"/><circle cx="350" cy="120" r="4"/><circle cx="90" cy="190" r="3"/></g>' : '') +
      '<path d="M0 232 Q120 172 240 226 T420 200 V300 H0Z" fill="rgba(20,39,31,.32)"/><text x="24" y="48" font-family="Georgia" font-size="26" fill="rgba(255,255,255,.82)">'+label+'</text><text x="24" y="282" font-family="Georgia" font-size="13" fill="rgba(255,255,255,.55)">sample image · for visual review only</text></svg>');
    window.photosData = [
      {id:'p1',src:mk('Suzhou','#d8a56f','#7d4c45'),caption:'苏州的晚风',date:'2025.11.02',location:'苏州',timestamp:1762000000000,author:'her'},
      {id:'p2',src:mk('First snow','#9db7a8','#2f4c3d','snow'),caption:'第一场雪',date:'2025.12.18',location:'南京',timestamp:1762100000000,author:'his'},
      {id:'p3',src:mk('Birthday','#d9b0b8','#8b3440'),caption:'生日的蜡烛',date:'2026.01.09',location:'上海',timestamp:1762200000000,author:'her'},
      {id:'p4',src:mk('By the sea','#b7c3d6','#3b516b'),caption:'海边的星期六',date:'2026.05.20',location:'青岛',timestamp:1762300000000,author:'his'},
      {id:'p5',src:mk('Warm cup','#e2c58f','#8f6d3b'),caption:'一杯热的',date:'2026.06.11',location:'家',timestamp:1762400000000,author:'her'},
      {id:'p6',src:mk('Picnic','#b6c9b0','#4c6a52'),caption:'公园野餐',date:'2026.09.07',location:'杭州',timestamp:1762500000000,author:'his'}
    ];
    if (window.renderChristmasRoom) window.renderChristmasRoom();
  })();
  window.showPage('christmas');
  true
`);
await sleep(1000);
await cdp.evaluate(`window.touShowView('ribbon', {instant:true, noFocus:true, keepScroll:true}); true`);
await sleep(1800);
for (let i = 0; i < 40; i++) {
  const allLoaded = await cdp.evaluate(`(() => { const o = [...document.querySelectorAll('.wr-photo-orn')]; return o.length > 0 && o.every(x => x.classList.contains('is-loaded')); })()`);
  if (allLoaded) break;
  await sleep(100);
}

const state0 = await cdp.evaluate(`(() => {
  const s = window.WinterRibbon.getState();
  const st = window.WinterRibbon._debug;
  return { s, measures: document.querySelectorAll('.wr-measure').length, holes: document.querySelectorAll('.wr-hole').length,
    keys: document.querySelectorAll('.wr-key').length, svgNotes: document.querySelectorAll('.wr-vex-note').length,
    worldW: document.getElementById('wrTapeWorld').style.width, layoutWidth: st.currentLayoutWidth,
    machineH: Math.round(document.querySelector('.wr-machine').getBoundingClientRect().height),
    pageH: Math.round(document.documentElement.scrollHeight), innerW: innerWidth, scrollW: document.documentElement.scrollWidth,
    buildMs: st.lastBuildMs, anchors: st.anchors ? st.anchors.T.length : 0,
    photos: (() => {
      const world = document.getElementById('wrTapeWorld');
      const g = world.querySelector('.wr-photo-garland');
      const orns = [...world.querySelectorAll('.wr-photo-orn')];
      const high = Object.values(st.eventsById).filter(x => x.y < 78).map(x => x.x);
      let minD = 1e9;
      orns.forEach(o => { const x = parseFloat(o.style.left); high.forEach(hx => { const d = Math.abs(hx - x); if (d < minD) minD = d; }); });
      const wr = world.getBoundingClientRect();
      const bounds = orns.map(o => { const b = o.querySelector('.wr-photo-frame').getBoundingClientRect(); return { top: b.top - wr.top, bottom: b.bottom - wr.top }; });
      return { hasGarland: !!g, hasRibbon: !!(g && g.querySelector('.wr-photo-garland-ribbon')), count: orns.length,
        loaded: orns.filter(o => o.classList.contains('is-loaded')).length, broken: orns.filter(o => o.classList.contains('is-broken')).length,
        inWorld: !!g && g.parentNode === world, minObstacleDist: minD === 1e9 ? null : Number(minD.toFixed(1)),
        maxBottom: bounds.length ? Number(Math.max(...bounds.map(b => b.bottom)).toFixed(1)) : null,
        minTop: bounds.length ? Number(Math.min(...bounds.map(b => b.top)).toFixed(1)) : null,
        shapes: [...new Set(orns.map(o => o.className.split(' ').find(c => c.startsWith('wr-photo-orn--'))))].join(',') };
    })(),
    rects: (() => { const r=s=>{const e=document.querySelector(s); if(!e)return null; const b=e.getBoundingClientRect(); return {top:Math.round(b.top+scrollY), h:Math.round(b.height)};}; return {machine:r('.wr-machine'), keyboard:r('.wr-keyboard-wrap'), console:r('.wr-console'), play:r('#wrPlayBtn'), about:r('.wr-about')}; })(),
    align: (() => { let maxAnchor=0, worst=null; window.WINTER_RIBBON_SCORE.events.forEach(ev=>{ const g=st.eventsById[ev.id]; if(!g)return; const xs=st.anchors.X[ev.startEighth]; const d=Math.abs(g.x-xs); if(d>maxAnchor){maxAnchor=d;worst={id:ev.id,voice:ev.voice,bar:ev.measure,x:Number(g.x.toFixed(2)),anchor:Number(xs.toFixed(2))};} }); return {maxAnchorDiff:Number(maxAnchor.toFixed(2)), worst}; })()
};
})()`);
console.log('initial', JSON.stringify(state0));
const photosOk = state0.photos && state0.photos.hasGarland && state0.photos.hasRibbon && state0.photos.count === 24 &&
  state0.photos.loaded === 24 && state0.photos.broken === 0 && state0.photos.inWorld &&
  state0.photos.maxBottom <= 76 && state0.photos.minTop >= 8 &&
  (state0.photos.minObstacleDist === null || state0.photos.minObstacleDist >= 39) &&
  state0.photos.shapes.split(',').length === 3;
console.log('photoGarland', JSON.stringify({ ok: photosOk, ...state0.photos }));
await cdp.evaluate(`window.scrollTo(0,0); true`);
await sleep(200);
await cdp.screenshot(path.join(outDir, 'wr-desktop-main.png'), false);
await cdp.screenshot(path.join(outDir, 'wr-desktop-full.png'), true);
// capture machine area
const machineBox = await cdp.evaluate(`(() => { const r=document.querySelector('.wr-machine').getBoundingClientRect(); return {x:Math.max(0,r.left-20), y:r.top+window.scrollY-20, w:r.width+40, h:r.height+150}; })()`);
const shotMachine = await cdp.send('Page.captureScreenshot', { format: 'png', clip: { x: machineBox.x, y: machineBox.y, width: machineBox.w, height: machineBox.h, scale: 1 }, captureBeyondViewport: true });
writeFileSync(path.join(outDir, 'wr-desktop-machine.png'), Buffer.from(shotMachine.data, 'base64'));

// photo garland refresh hook follows window.photosData updates
const photoRefresh = await cdp.evaluate(`(async () => {
  const before = document.querySelectorAll('.wr-photo-orn').length;
  const saved = window.photosData.slice();
  window.photosData = saved.slice(0, 3);
  window.WinterRibbon.refreshPhotos();
  await new Promise(r => setTimeout(r, 180));
  const after = document.querySelectorAll('.wr-photo-orn').length;
  window.photosData = saved;
  window.WinterRibbon.refreshPhotos();
  await new Promise(r => setTimeout(r, 320));
  const restored = document.querySelectorAll('.wr-photo-orn').length;
  const restoredLoaded = [...document.querySelectorAll('.wr-photo-orn.is-loaded')].length;
  return { before, after, restored, restoredLoaded, garlandCopies: document.querySelectorAll('.wr-photo-garland').length };
})()`);
console.log('photoRefresh', JSON.stringify(photoRefresh));

// wish material: hanging wish tags + flat wax-sealed slips (not all hung on the ribbon)
const wishGarland = await cdp.evaluate(`(async () => {
  const savedWishes = (window.appData && window.appData.wishes) || [];
  window.appData = window.appData || {};
  window.appData.wishes = [
    { id: 'tw1', text: '一起看第一场雪', completed: false, author: 'her' },
    { id: 'tw2', text: '去海边等一次日出', completed: true, author: 'his' },
    { id: 'tw3', text: '养一只粘人的小猫', completed: false, author: 'her' },
    { id: 'tw4', text: '喝遍街角的奶茶店', completed: true, author: 'his' },
    { id: 'tw5', text: '在冬天拍一张合照', completed: false, author: 'her' }
  ];
  window.WinterRibbon.refreshPhotos();
  await new Promise(r => setTimeout(r, 350));
  const world = document.getElementById('wrTapeWorld');
  const g = world.querySelector('.wr-photo-garland');
  const orns = [...world.querySelectorAll('.wr-photo-orn')];
  const tags = [...world.querySelectorAll('.wr-photo-orn--wish')];
  const slips = [...world.querySelectorAll('.wr-wish-slip')];
  const wr = world.getBoundingClientRect();
  const bounds = orns.map(o => o.querySelector('.wr-photo-frame')).map(e => { const b = e.getBoundingClientRect(); return { top: b.top - wr.top, bottom: b.bottom - wr.top }; });
  const slipRects = slips.map(s => { const b = s.getBoundingClientRect(); return { left: b.left - wr.left, right: b.right - wr.left, top: b.top - wr.top, bottom: b.bottom - wr.top }; }).sort((a, b) => a.left - b.left);
  let slipOverlap = false;
  for (let i = 1; i < slipRects.length; i++) if (slipRects[i].left < slipRects[i - 1].right - 1) slipOverlap = true;
  const out = {
    hangingPhotos: orns.filter(o => !o.classList.contains('wr-photo-orn--wish')).length,
    hangingWishes: tags.length,
    flatWishes: slips.length,
    doneTags: tags.filter(t => t.classList.contains('is-done')).length,
    doneSlips: slips.filter(s => s.classList.contains('is-done')).length,
    tagTexts: tags.map(t => t.querySelector('.wr-wish-tag-text').textContent),
    slipTexts: slips.map(s => s.querySelector('.wr-wish-slip-text').textContent),
    maxBottom: Math.max(...bounds.map(b => b.bottom)),
    minTop: Math.min(...bounds.map(b => b.top)),
    slipMaxBottom: slipRects.length ? Math.max(...slipRects.map(b => b.bottom)) : 0,
    slipMinTop: slipRects.length ? Math.min(...slipRects.map(b => b.top)) : 0,
    slipOverlap,
    slipMinCenterGap: slipRects.length > 1 ? Math.min(...slipRects.slice(1).map((b, i) => ((b.left + b.right) / 2) - ((slipRects[i].left + slipRects[i].right) / 2))) : 999,
    garlandCopies: document.querySelectorAll('.wr-photo-garland').length,
    state: window.WinterRibbon.getState()
  };
  window.appData.wishes = savedWishes;
  window.WinterRibbon.refreshPhotos();
  await new Promise(r => setTimeout(r, 250));
  out.restoredNoWishes = document.querySelectorAll('.wr-photo-orn--wish').length === 0 && document.querySelectorAll('.wr-wish-slip').length === 0;
  return out;
})()`);
console.log('wishGarland', JSON.stringify(wishGarland));

// ---- functional playback checks ----
const playRes = await cdp.evaluate(`(async () => {
  document.getElementById('wrPlayBtn').click();
  for (let i=0;i<160;i++) { await new Promise(r=>setTimeout(r,100)); const s=window.WinterRibbon.getState(); if (s.status==='playing' && s.samplesLoaded) break; }
  await new Promise(r=>setTimeout(r,1800));
  const st = window.WinterRibbon.getState();
  return { status: st.status, samplesLoaded: st.samplesLoaded, useSynth: st.useSynth, pos: st.positionSec,
    activeNotes: document.querySelectorAll('.wr-vex-note.is-active').length,
    activeHoles: document.querySelectorAll('.wr-hole.is-active').length,
    activeKeys: document.querySelectorAll('.wr-key.is-active').length,
    note: st.activeNote, bar: st.currentBar,
    label: document.getElementById('wrPlayLabel').textContent,
    worldTransform: document.getElementById('wrTapeWorld').style.transform,
    statusText: document.getElementById('wrStatus').textContent };
})()`);
console.log('playing', JSON.stringify(playRes));
await cdp.screenshot(path.join(outDir, 'wr-desktop-playing.png'), false);

const pauseRes = await cdp.evaluate(`(async () => {
  document.getElementById('wrPlayBtn').click();
  await new Promise(r=>setTimeout(r,400));
  const a = window.WinterRibbon.getState();
  await new Promise(r=>setTimeout(r,500));
  const b = window.WinterRibbon.getState();
  return { status: a.status, posA: a.positionSec, posB: b.positionSec, label: document.getElementById('wrPlayLabel').textContent };
})()`);
console.log('paused', JSON.stringify(pauseRes));
const resumeRes = await cdp.evaluate(`(async () => {
  document.getElementById('wrPlayBtn').click();
  await new Promise(r=>setTimeout(r,900));
  const s = window.WinterRibbon.getState();
  return { status: s.status, pos: s.positionSec, label: document.getElementById('wrPlayLabel').textContent };
})()`);
console.log('resumed', JSON.stringify(resumeRes));
await cdp.evaluate(`document.getElementById('wrPlayBtn').click(); true`); // pause again
await sleep(400);
const seekRes = await cdp.evaluate(`(async () => {
  window.WinterRibbon.seekToEighth(102); // bar 18 (A')
  await new Promise(r=>setTimeout(r,250));
  let s = window.WinterRibbon.getState();
  const bar = s.currentBar;
  const section = document.getElementById('wrSectionNow').textContent;
  const chord = document.getElementById('wrChordNow').textContent;
  const trans = document.getElementById('wrTapeWorld').style.transform;
  return { status: s.status, bar, section, chord, trans, pos: s.positionSec };
})()`);
console.log('seek', JSON.stringify(seekRes));
// hover a note via hitbox center -> tooltip
const tipRes = await cdp.evaluate(`(async () => {
  const hit = document.querySelector('.wr-note-hit');
  const r = hit.getBoundingClientRect();
  const ev = new PointerEvent('pointermove', { bubbles: true, clientX: r.left + r.width/2, clientY: r.top + r.height/2 });
  hit.dispatchEvent(ev);
  await new Promise(r=>setTimeout(r,100));
  return { tip: document.getElementById('wrNoteTip').textContent, visible: document.getElementById('wrNoteTip').classList.contains('is-visible') };
})()`);
console.log('tooltip', JSON.stringify(tipRes));
// restart
const restartRes = await cdp.evaluate(`(async () => {
  document.getElementById('wrRestartBtn').click();
  await new Promise(r=>setTimeout(r,1200));
  const s = window.WinterRibbon.getState();
  return { status: s.status, pos: s.positionSec, label: document.getElementById('wrPlayLabel').textContent };
})()`);
console.log('restart', JSON.stringify(restartRes));
await cdp.evaluate(`document.getElementById('wrPlayBtn').click(); true`); await sleep(400);

// ---- seek while playing + read-head sync + progress input ----
const seekPlayRes = await cdp.evaluate(`(async () => {
  window.WinterRibbon.seekToEighth(0);
  document.getElementById('wrPlayBtn').click();
  await new Promise(r=>setTimeout(r,500));
  const prog = document.getElementById('wrProgress');
  prog.value = '20.00';
  prog.dispatchEvent(new Event('input', { bubbles: true }));
  await new Promise(r=>setTimeout(r,500));
  const s = window.WinterRibbon.getState();
  const activeNote = document.querySelector('.wr-vex-note.is-active');
  const nh = activeNote ? activeNote.querySelector('.vf-notehead') : null;
  const line = document.querySelector('.wr-read-line').getBoundingClientRect();
  const nr = nh ? nh.getBoundingClientRect() : null;
  const activeHole = document.querySelector('.wr-hole.is-active');
  const hr = activeHole ? activeHole.getBoundingClientRect() : null;
  const activeKey = document.querySelector('.wr-key.is-active');
  document.getElementById('wrPlayBtn').click();
  await new Promise(r=>setTimeout(r,300));
  const after = window.WinterRibbon.getState();
  const lineX = line.x + line.width/2;
  const nhX = nr ? nr.x + nr.width/2 : null;
  const holeEnd = hr ? hr.x + hr.width : null;
  return { duringStatus: s.status, posAfterSeek: s.positionSec, bar: s.currentBar, note: s.activeNote,
    activeNoteId: activeNote ? activeNote.getAttribute('data-wr-note') : null,
    noteheadToHoleStartPx: (nr && hr) ? Number((nhX - hr.x).toFixed(2)) : null,
    holeCoversReadLine: hr ? (lineX >= hr.x - 2 && lineX <= holeEnd + 2) : false,
    readLineToHoleStartPx: hr ? Number((lineX - hr.x).toFixed(2)) : null,
    activeKeyMidi: activeKey ? activeKey.getAttribute('data-midi') : null,
    pausedStatus: after.status, pausedPosA: after.positionSec,
    noteHoleAligned: (nr && hr) ? Math.abs(nhX - hr.x) < 3 : false };
})()`);
console.log('seekPlay', JSON.stringify(seekPlayRes));

// ---- mute + volume ----
const mixRes = await cdp.evaluate(`(async () => {
  const mute = document.getElementById('wrMuteBtn');
  mute.click();
  const muted = { pressed: mute.getAttribute('aria-pressed'), text: mute.textContent, stateMuted: window.WinterRibbon._debug.muted };
  mute.click();
  const unmuted = { pressed: mute.getAttribute('aria-pressed'), text: mute.textContent, stateMuted: window.WinterRibbon._debug.muted };
  const vol = document.getElementById('wrVolume');
  vol.value = '0.35';
  vol.dispatchEvent(new Event('input', { bubbles: true }));
  return { muted, unmuted, volume: window.WinterRibbon._debug.volume };
})()`);
console.log('mix', JSON.stringify(mixRes));

// ---- natural end via progress bar + Replay ----
const endRes = await cdp.evaluate(`(async () => {
  const prog = document.getElementById('wrProgress');
  const end = window.WinterRibbon.getState().endSeconds;
  prog.value = (end - 1.1).toFixed(2);
  prog.dispatchEvent(new Event('input', { bubbles: true }));
  prog.dispatchEvent(new Event('change', { bubbles: true }));
  document.getElementById('wrPlayBtn').click();
  await new Promise(r=>setTimeout(r,1900));
  const s = window.WinterRibbon.getState();
  const st = window.WinterRibbon._debug;
  const ended = {
    status: s.status, pos: s.positionSec, label: document.getElementById('wrPlayLabel').textContent,
    note: s.activeNote, bar: s.currentBar, statusText: document.getElementById('wrStatus').textContent,
    timeNow: document.getElementById('wrTimeNow').textContent, timeTotal: document.getElementById('wrTimeTotal').textContent,
    progressMax: prog.max, progressValue: prog.value,
    activeNotes: document.querySelectorAll('.wr-vex-note.is-active').length,
    activeHoles: document.querySelectorAll('.wr-hole.is-active').length,
    activeKeys: document.querySelectorAll('.wr-key.is-active').length,
    rafRunning: st.status === 'playing'
  };
  document.getElementById('wrPlayBtn').click(); // Replay
  await new Promise(r=>setTimeout(r,700));
  const r = window.WinterRibbon.getState();
  const replay = { status: r.status, pos: r.positionSec, label: document.getElementById('wrPlayLabel').textContent };
  document.getElementById('wrPlayBtn').click();
  await new Promise(r=>setTimeout(r,300));
  return { ended, replay, endLabelOk: ended.label === 'Replay', endTimeOk: ended.timeNow === ended.timeTotal, endProgressOk: Math.abs(parseFloat(ended.progressValue) - parseFloat(ended.progressMax)) < 0.02 };
})()`);
console.log('end', JSON.stringify(endRes));

// ---- reduced motion ----
const rmRes = await cdp.evaluate(`(() => {
  const bg = document.querySelector('.wr-bg');
  const node = document.querySelector('.tou-node-music');
  const play = document.getElementById('wrPlayBtn');
  return {
    bgAnim: bg ? getComputedStyle(bg, '::after').animationName : null,
    nodeAnim: node ? getComputedStyle(node, '::before').animationName : null,
    playTransition: getComputedStyle(play).transitionDuration
  };
})()`);
console.log('reducedMotionBase', JSON.stringify(rmRes));
await cdp.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] });
await sleep(250);
const rmRes2 = await cdp.evaluate(`(() => {
  const bg = document.querySelector('.wr-bg');
  const node = document.querySelector('.tou-node-music');
  const play = document.getElementById('wrPlayBtn');
  return {
    bgAnim: bg ? getComputedStyle(bg, '::after').animationName : null,
    nodeAnim: node ? getComputedStyle(node, '::before').animationName : null,
    playTransition: getComputedStyle(play).transitionDuration
  };
})()`);
console.log('reducedMotion', JSON.stringify(rmRes2));
await cdp.send('Emulation.setEmulatedMedia', { features: [] });

// mobile capture (restart from the top so the clef and first note are visible)
await cdp.evaluate(`window.WinterRibbon.seekToEighth(0); true`);
await sleep(150);
await setViewport(390, 844, true);
await sleep(500);
await cdp.evaluate(`window.scrollTo(0,0); true`);
await sleep(300);
await cdp.screenshot(path.join(outDir, 'wr-mobile-main.png'), false);
await cdp.screenshot(path.join(outDir, 'wr-mobile-full.png'), true);
const mobileState = await cdp.evaluate(`(() => {
  const s = window.WinterRibbon.getState();
  const st = window.WinterRibbon._debug;
  const vp = document.getElementById('wrTapeViewport').getBoundingClientRect();
  return { layoutWidth: st.currentLayoutWidth, worldW: document.getElementById('wrTapeWorld').style.width,
    scrollW: document.documentElement.scrollWidth, innerW: innerWidth, vpH: Math.round(vp.height),
    measures: document.querySelectorAll('.wr-measure').length, holes: document.querySelectorAll('.wr-hole').length,
    state: s, navVar: getComputedStyle(document.documentElement).getPropertyValue('--tou-mobile-nav'),
    totalH: Math.round(document.documentElement.scrollHeight) };
})()`);
console.log('mobile', JSON.stringify(mobileState));
const mobileCopy = await cdp.evaluate(`(() => ({
  cols: getComputedStyle(document.querySelector('.wr-program__list')).gridTemplateColumns.split(' ').length,
  tracks: document.querySelectorAll('.wr-program__item').length,
  overflow: document.documentElement.scrollWidth - innerWidth,
  peekVisible: (() => { const p = document.querySelector('.wr-program #hpMelodyMount'); if (!p) return false; const r = p.getBoundingClientRect(); return r.width > 0 && r.right <= innerWidth + 1; })()
}))()`);
console.log('mobileCopy', JSON.stringify(mobileCopy));
if (!(mobileCopy.cols === 1 && mobileCopy.tracks === 6 && mobileCopy.overflow <= 0)) copyExtra.push({ reason: 'mobile-program-single-column', mobileCopy });

const wrBroken = await cdp.evaluate(`[...document.querySelectorAll('#winterRibbonRoot img')].filter(i => { const r=i.getBoundingClientRect(); return (r.width||r.height) && (!i.complete || i.naturalWidth===0); }).map(i => ({src:i.getAttribute('src'), cls:i.className}))`);
console.log('wrBrokenImages', JSON.stringify(wrBroken));
// mobile play briefly
const mobilePlay = await cdp.evaluate(`(async () => {
  window.WinterRibbon.seekToEighth(0);
  document.getElementById('wrPlayBtn').click();
  await new Promise(r=>setTimeout(r,1200));
  const s = window.WinterRibbon.getState();
  document.getElementById('wrPlayBtn').click();
  return { status: s.status, pos: s.positionSec, note: s.activeNote, activeHoles: document.querySelectorAll('.wr-hole.is-active').length };
})()`);
console.log('mobilePlay', JSON.stringify(mobilePlay));

// ---- fallback synth + loading cancellation (sample downloads blocked) ----
await setViewport(1440, 900, false);
await cdp.send('Network.setBlockedURLs', { urls: [...BLOCKED, '*samples/*.mp3'] });
await cdp.send('Page.navigate', { url: base });
await cdp.once('Page.loadEventFired');
await sleep(1300);
await cdp.evaluate(`
  window._currentIdentity = { id: 'her', name: '狗狗雅', emoji: '🐶', kaomoji: '₍ᐢ. .ᐢ₎', color: '#f0a0c0' };
  document.getElementById('loginOverlay').classList.add('hidden');
  window.showPage('christmas');
  true
`);
await sleep(900);
await cdp.evaluate(`window.touShowView('ribbon', {instant:true, noFocus:true, keepScroll:true}); true`);
await sleep(900);
const cancelRes = await cdp.evaluate(`(async () => {
  document.getElementById('wrPlayBtn').click();
  await new Promise(r=>setTimeout(r,120));
  const loading = window.WinterRibbon.getState().status;
  window.touShowView('main', {instant:true, noFocus:true, keepScroll:true});
  await new Promise(r=>setTimeout(r,3400));
  const s = window.WinterRibbon.getState();
  return { loading, statusAfterLeave: s.status, samplesLoaded: s.samplesLoaded, useSynth: s.useSynth };
})()`);
console.log('loadingCancel', JSON.stringify(cancelRes));
const synthRes = await cdp.evaluate(`(async () => {
  window.touShowView('ribbon', {instant:true, noFocus:true, keepScroll:true});
  await new Promise(r=>setTimeout(r,400));
  document.getElementById('wrPlayBtn').click();
  for (let i=0;i<120;i++) { await new Promise(r=>setTimeout(r,100)); const s=window.WinterRibbon.getState(); if (s.status==='playing' && s.samplesLoaded) break; }
  await new Promise(r=>setTimeout(r,900));
  const s = window.WinterRibbon.getState();
  const out = { status: s.status, samplesLoaded: s.samplesLoaded, samplesBuffered: s.samplesBuffered, useSynth: s.useSynth,
    pos: s.positionSec, activeNotes: document.querySelectorAll('.wr-vex-note.is-active').length,
    statusText: document.getElementById('wrStatus').textContent, label: document.getElementById('wrPlayLabel').textContent };
  document.getElementById('wrPlayBtn').click();
  return out;
})()`);
console.log('synthFallback', JSON.stringify(synthRes));
await cdp.send('Network.setBlockedURLs', { urls: BLOCKED });

// ---- copy, controls and programme booklet (Chinese-first redesign) ----
const copyRes = await cdp.evaluate(`(() => {
  const q = (s) => document.querySelector(s);
  const txt = (s) => (q(s)?.textContent || '').replace(/\\s+/g, ' ').trim();
  const tracks = Array.from(document.querySelectorAll('.wr-program__item')).map(li => ({
    no: li.querySelector('.wr-program__no')?.textContent.trim(),
    zh: li.querySelector('.wr-program__zh')?.textContent.trim(),
    en: li.querySelector('.wr-program__en')?.textContent.trim(),
    zhPoem: li.querySelector('.wr-program__poem:not(.wr-program__poem--en)')?.innerText.replace(/\\s+/g, ' ').trim(),
    enPoem: li.querySelector('.wr-program__poem--en')?.innerText.replace(/\\s+/g, ' ').trim()
  }));
  const meta = Array.from(document.querySelectorAll('.wr-meta span')).map(e => e.textContent.replace(/\\s+/g, ' ').trim());
  const statusNow = txt('#wrStatus');
  return {
    kicker: txt('.wr-header .tou-kicker'), title: txt('.wr-title'), titleZh: txt('.wr-title-zh'),
    hasSubtitle: !!q('.wr-subtitle'), hasAboutP: !!q('.wr-about p:not(.wr-credits)'),
    credits: txt('.wr-credits'), meta,
    playLabel: txt('#wrPlayLabel'), restart: txt('#wrRestartBtn'), mute: txt('#wrMuteBtn'), vol: txt('.wr-vol span'),
    progressLabel: q('#wrProgress')?.getAttribute('aria-label'),
    statusNow, sectionNow: txt('#wrSectionNow'), barNow: txt('#wrBarNow'), chordNow: txt('#wrChordNow'),
    programTitle: txt('.wr-program__title'), programCount: tracks.length, tracks,
    programCols: getComputedStyle(q('.wr-program__list')).gridTemplateColumns.split(' ').length,
    programPeekInBooklet: !!q('.wr-program #hpMelodyMount'), docOverflow: document.documentElement.scrollWidth - innerWidth
  };
})()`);
console.log('copyRes', JSON.stringify(copyRes).slice(0, 1600));
const expectedTracks = [
  ['01', '雪景球圆舞曲', 'Snowglobe Waltz',
    '雪落进玻璃球里，小灯还亮着。 我们轻轻转一圈，旧时光也跟着转回来。',
    'Snow settles in the glass while the little lights stay on. One gentle turn, and all our yesterdays turn back with us.'],
  ['02', '黄铜胡桃夹子', 'The Brass Nutcracker',
    '黄铜小兵守在柜子前，替我们记得每一件完成的小事。 发条拧紧一点，就有一枚纪念章轻轻点头。',
    'A little brass soldier keeps watch over our cabinet of small wins. One turn of the key, and another keepsake nods.'],
  ['03', '星光丝带', 'Ribbons of Starlight',
    '把还没说出口的心愿系在丝带上，交给窗外的星。 风经过的时候，它们会替我们小声许愿。',
    'We tie our half-spoken wishes to ribbons and hand them to the stars. When the wind passes, it whispers them back for us.'],
  ['04', '肉桂与雪', 'Cinnamon & Snow',
    '炉火很小，奶茶很暖，窗外的雪下得不急不缓。 肉桂香漫开的时候，冬天就有了可以停靠的地方。',
    'The hearth is small, the tea is warm, and the snow outside takes its time. When cinnamon fills the room, winter finally has somewhere to rest.'],
  ['05', '烛光来信', 'A Letter by Candlelight',
    '烛火靠在纸页边上，我们写下那些当面说不出口的话。 字迹很轻，却没有一句会走散。',
    'A candle leans close to the page while we write what is hard to say aloud. The ink is light, but not one word will go astray.'],
  ['06', '冬日微光', 'A Ribbon of Winterlight',
    '长长的纸带卷过冬夜，每一个小孔都藏着一声琴音。 当它们连成一条光，冬天便慢慢亮了起来。',
    'A long paper ribbon rolls through the winter night; every tiny hole holds a piano note. When they join into one line of light, the whole winter begins to glow.']
];
const copyOk = copyRes.kicker === '原创圣诞钢琴圆舞曲' && copyRes.title === 'The Winter Ribbon' && copyRes.titleZh === '冬日微光' &&
  !copyRes.hasSubtitle && !copyRes.hasAboutP &&
  copyRes.credits === '素材与许可：钢琴采样 Salamander Grand Piano V3（Alexander Holm，CC BY 3.0，已节选与移调）· 记谱 VexFlow / Bravura' &&
  copyRes.meta.join(' | ') === 'G 大调 | 6/8 | ♩ = 92 | 32 小节 | 约 1:04 | A–B–A′–Coda' &&
  copyRes.programTitle === '曲目册' && copyRes.programCount === 6 && copyRes.programCols === 2 && copyRes.programPeekInBooklet;
const tracksOk = expectedTracks.every((t, i) => {
  const a = copyRes.tracks[i] || {};
  return a.no === t[0] && a.zh === t[1] && a.en === t[2] && a.zhPoem.replace(/\s+/g, ' ').trim() === t[3] && a.enPoem.replace(/\s+/g, ' ').trim() === t[4];
});
const copyExtra = [];
if (!copyOk) copyExtra.push({ reason: 'copy-meta-credits-program', copy: { kicker: copyRes.kicker, meta: copyRes.meta, credits: copyRes.credits, programTitle: copyRes.programTitle, programCount: copyRes.programCount, programCols: copyRes.programCols, hasSubtitle: copyRes.hasSubtitle, hasAboutP: copyRes.hasAboutP } });
if (!tracksOk) copyExtra.push({ reason: 'six-track-titles-poems', tracks: copyRes.tracks });
if (!(playRes.label === '暂停' && pauseRes.label === '播放' && resumeRes.label === '暂停' && restartRes.label === '暂停' && seekRes.section === 'A′ 段 · 重现' && seekRes.bar === '第 18 / 32 小节')) copyExtra.push({ reason: 'control-labels-after-playback', playRes, pauseRes, resumeRes, restartRes, seekRes });
if (!(endRes.ended.label === '重播' && endRes.ended.statusText === '点击播放' && endRes.replay.label === '暂停')) copyExtra.push({ reason: 'end-labels', end: endRes });
if (!(mixRes.muted.text === '声音 关' && mixRes.unmuted.text === '声音 开')) copyExtra.push({ reason: 'sound-toggle-labels', mix: mixRes });
if (!(synthRes.statusText === '轻音色模式' && synthRes.label === '暂停')) copyExtra.push({ reason: 'synth-fallback-label', synthRes });

console.log('logs', JSON.stringify(logs.slice(0, 20)));
const extraFailures = [];
if (!photosOk) extraFailures.push('photo garland initial');
if (!(photoRefresh.before === 24 && photoRefresh.after === 9 && photoRefresh.restored === 24 && photoRefresh.restoredLoaded === 24 && photoRefresh.garlandCopies === 1)) extraFailures.push('photo garland refresh');
if (!(wishGarland.hangingPhotos > 0 && wishGarland.hangingWishes >= 2 && wishGarland.flatWishes >= 2 && wishGarland.doneTags >= 1 && wishGarland.doneSlips >= 1 &&
  wishGarland.tagTexts.every(t => t.length > 0) && wishGarland.slipTexts.every(t => t.length > 0) &&
  wishGarland.maxBottom <= 76 && wishGarland.minTop >= 8 && wishGarland.slipMinTop >= 250 && wishGarland.slipMaxBottom <= 306 &&
  !wishGarland.slipOverlap && wishGarland.slipMinCenterGap >= 140 && wishGarland.garlandCopies === 1 && wishGarland.restoredNoWishes)) extraFailures.push('wish garland forms');
if (copyExtra.length) extraFailures.push(...copyExtra.map(e => JSON.stringify(e).slice(0, 400)));
if (extraFailures.length) console.log('EXTRA FAILURES', JSON.stringify(extraFailures));
cdp.ws.close(); chrome.kill();
process.exit(0);
