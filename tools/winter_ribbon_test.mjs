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
  window.showPage('christmas');
  true
`);
await sleep(1000);
await cdp.evaluate(`window.touShowView('ribbon', {instant:true, noFocus:true, keepScroll:true}); true`);
await sleep(1800);

const state0 = await cdp.evaluate(`(() => {
  const s = window.WinterRibbon.getState();
  const st = window.WinterRibbon._debug;
  return { s, measures: document.querySelectorAll('.wr-measure').length, holes: document.querySelectorAll('.wr-hole').length,
    keys: document.querySelectorAll('.wr-key').length, svgNotes: document.querySelectorAll('.wr-vex-note').length,
    worldW: document.getElementById('wrTapeWorld').style.width, layoutWidth: st.currentLayoutWidth,
    machineH: Math.round(document.querySelector('.wr-machine').getBoundingClientRect().height),
    pageH: Math.round(document.documentElement.scrollHeight), innerW: innerWidth, scrollW: document.documentElement.scrollWidth,
    buildMs: st.lastBuildMs, anchors: st.anchors ? st.anchors.T.length : 0,
    rects: (() => { const r=s=>{const e=document.querySelector(s); if(!e)return null; const b=e.getBoundingClientRect(); return {top:Math.round(b.top+scrollY), h:Math.round(b.height)};}; return {machine:r('.wr-machine'), keyboard:r('.wr-keyboard-wrap'), console:r('.wr-console'), play:r('#wrPlayBtn'), about:r('.wr-about')}; })(),
    align: (() => { let maxAnchor=0, worst=null; window.WINTER_RIBBON_SCORE.events.forEach(ev=>{ const g=st.eventsById[ev.id]; if(!g)return; const xs=st.anchors.X[ev.startEighth]; const d=Math.abs(g.x-xs); if(d>maxAnchor){maxAnchor=d;worst={id:ev.id,voice:ev.voice,bar:ev.measure,x:Number(g.x.toFixed(2)),anchor:Number(xs.toFixed(2))};} }); return {maxAnchorDiff:Number(maxAnchor.toFixed(2)), worst}; })()
};
})()`);
console.log('initial', JSON.stringify(state0));
await cdp.evaluate(`window.scrollTo(0,0); true`);
await sleep(200);
await cdp.screenshot(path.join(outDir, 'wr-desktop-main.png'), false);
await cdp.screenshot(path.join(outDir, 'wr-desktop-full.png'), true);
// capture machine area
const machineBox = await cdp.evaluate(`(() => { const r=document.querySelector('.wr-machine').getBoundingClientRect(); return {x:Math.max(0,r.left-20), y:r.top+window.scrollY-20, w:r.width+40, h:r.height+150}; })()`);
const shotMachine = await cdp.send('Page.captureScreenshot', { format: 'png', clip: { x: machineBox.x, y: machineBox.y, width: machineBox.w, height: machineBox.h, scale: 1 }, captureBeyondViewport: true });
writeFileSync(path.join(outDir, 'wr-desktop-machine.png'), Buffer.from(shotMachine.data, 'base64'));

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

console.log('logs', JSON.stringify(logs.slice(0, 20)));
cdp.ws.close(); chrome.kill();
process.exit(0);
