#!/usr/bin/env node
/**
 * Chapter carols functional verification (real Chrome via CDP).
 * Uses real mouse events so user-activation gating is exercised.
 * Usage: node tools/tree_carols_test.mjs [outDir] [baseUrl]
 */
import { spawn } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { setTimeout as sleep } from 'node:timers/promises';
import path from 'node:path';

const outDir = process.argv[2] || '.refine-backup/carols';
const base = process.argv[3] || 'http://127.0.0.1:8000/index.html';
mkdirSync(outDir, { recursive: true });

const CHROME = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const PORT = 9338;
const chrome = spawn(CHROME, [
  '--headless=new', `--remote-debugging-port=${PORT}`, `--user-data-dir=/tmp/tou-carols-${Date.now()}`,
  '--no-first-run', '--no-default-browser-check', '--disable-gpu', '--hide-scrollbars',
  '--force-color-profile=srgb', '--mute-audio', 'about:blank'
], { stdio: 'ignore' });
function cleanup() { try { chrome.kill(); } catch (e) {} }
process.on('uncaughtException', (e) => { console.error(e); cleanup(); process.exit(1); });
process.on('unhandledRejection', (e) => { console.error(e); cleanup(); process.exit(1); });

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
  async evaluate(expression) {
    const r = await this.send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
    if (r.exceptionDetails) throw new Error(r.exceptionDetails.text + ' ' + (r.exceptionDetails.exception?.description || ''));
    return r.result.value;
  }
  async screenshot(file, fullPage = false) {
    const params = { format: 'png' };
    if (fullPage) {
      const metrics = await this.send('Page.getLayoutMetrics');
      const cs = metrics.cssContentSize;
      params.clip = { x: 0, y: 0, width: Math.ceil(cs.width), height: Math.ceil(cs.height), scale: 1 };
      params.captureBeyondViewport = true;
    }
    const r = await this.send('Page.captureScreenshot', params);
    writeFileSync(file, Buffer.from(r.data, 'base64'));
  }
}

await waitJson(`http://127.0.0.1:${PORT}/json/version`);
const target = await (await fetch(`http://127.0.0.1:${PORT}/json/new?about:blank`, { method: 'PUT' })).json();
const cdp = new CDP(target.webSocketDebuggerUrl);
await cdp.ready;
await cdp.send('Page.enable');
await cdp.send('Runtime.enable');
await cdp.send('Network.enable');
const BLOCKED = ['*firestore.googleapis.com*', '*firebaseio.com*', '*cloudinary.com*'];
await cdp.send('Network.setBlockedURLs', { urls: BLOCKED });
const logs = [];
cdp.on('Runtime.consoleAPICalled', (p) => {
  if (p.type === 'error' || p.type === 'warning') logs.push(p.type + ': ' + p.args.map(a => a.value || a.description || '').join(' ').slice(0, 300));
});
cdp.on('Runtime.exceptionThrown', (p) => logs.push('exception: ' + (p.exceptionDetails.text || '') + ' ' + (p.exceptionDetails.exception?.description || '').slice(0, 300)));

const results = [];
function check(name, cond, detail) {
  results.push({ name, pass: !!cond, detail });
  console.log((cond ? 'PASS  ' : 'FAIL  ') + name + (cond ? '' : ' :: ' + JSON.stringify(detail)));
}

async function setViewport(width, height, mobile = false) {
  await cdp.send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: mobile ? 2 : 1, mobile });
  if (mobile) await cdp.send('Emulation.setTouchEmulationEnabled', { enabled: false });
}

async function realClick(selector) {
  const pt = await cdp.evaluate(`(() => {
    const el = document.querySelector(${JSON.stringify(selector)});
    if (!el) return null;
    el.scrollIntoView({ block: 'center', inline: 'center', behavior: 'instant' });
    const r = el.getBoundingClientRect();
    return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
  })()`);
  if (!pt) throw new Error('click target not found: ' + selector);
  await sleep(90);
  const pt2 = await cdp.evaluate(`(() => {
    const el = document.querySelector(${JSON.stringify(selector)});
    if (!el) return null;
    const r = el.getBoundingClientRect();
    return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
  })()`);
  if (!pt2) throw new Error('click target vanished: ' + selector);
  await cdp.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: pt2.x, y: pt2.y });
  await cdp.send('Input.dispatchMouseEvent', { type: 'mousePressed', x: pt2.x, y: pt2.y, button: 'left', clickCount: 1 });
  await cdp.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: pt2.x, y: pt2.y, button: 'left', clickCount: 1 });
}

async function waitFor(expr, timeoutMs = 6000) {
  const t0 = Date.now();
  let last = null;
  while (Date.now() - t0 < timeoutMs) {
    try {
      last = await cdp.evaluate(`(() => { try { return (${expr}); } catch (e) { return null; } })()`);
      if (last) return last;
    } catch (e) {}
    await sleep(100);
  }
  return last;
}

async function musicSnapshot() {
  return cdp.evaluate(`(() => {
    const st = window._touState || {};
    const dock = document.getElementById('touMusicDock');
    const dr = dock ? dock.getBoundingClientRect() : null;
    const cs = window.TouCarols ? window.TouCarols.getState() : null;
    const wr = window.WinterRibbon ? window.WinterRibbon.getState() : null;
    const snd = document.getElementById('touSoundBtn');
    return {
      view: st.view, page: document.body.getAttribute('data-active-page'), activeView: document.querySelector('.tou-view.is-active')?.dataset.touView,
      soundOn: st.soundOn, musicUnlocked: !!st.musicUnlocked, musicKey: st.musicKey,
      carols: cs, ribbon: wr,
      debug: window.TouCarols ? (() => { const d = window.TouCarols._debug; return { ctxT: d.audio.ctx ? Number(d.audio.ctx.currentTime.toFixed(3)) : null, start: Number((d.state.playStartCtxTime || 0).toFixed(3)) }; })() : null,
      dock: dock ? { hidden: dock.hidden, playing: dock.classList.contains('is-playing'), off: dock.classList.contains('is-off'),
        title: document.getElementById('touMusicTitle')?.textContent, sub: document.getElementById('touMusicSub')?.textContent,
        rect: dr ? { left: Math.round(dr.left), right: Math.round(dr.right), top: Math.round(dr.top), bottom: Math.round(dr.bottom), width: Math.round(dr.width) } : null,
        pressed: dock.querySelector('[data-tou-music-toggle]')?.getAttribute('aria-pressed') } : null,
      soundBtn: snd ? { text: snd.textContent, pressed: snd.getAttribute('aria-pressed') } : null,
      photos: (window.photosData || []).length, milks: (window.milkteaData || []).length,
      samplePhotos: (window.photosData || []).every(p => String(p.src || '').startsWith('data:image/svg+xml')),
      overflowX: document.documentElement.scrollWidth > innerWidth, scrollW: document.documentElement.scrollWidth, innerW: innerWidth
    };
  })()`);
}

const sampleSetup = String.raw`(() => {
      window.__touCarolsApplySample = function () {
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
      window.appData.wishes = [
        {id:'w1',text:'一起去看一次真正的极光',completed:false,author:'her',createdAt:1},
        {id:'w2',text:'把阳台种满薄荷和迷迭香',completed:true,author:'his',createdAt:2},
        {id:'w3',text:'学会做对方最喜欢的那道菜',completed:false,author:'his',createdAt:3},
        {id:'w4',text:'去一次冬天的北海道',completed:false,author:'her',createdAt:4},
        {id:'w5',text:'养一只橘色的小猫',completed:true,author:'her',createdAt:5},
        {id:'w6',text:'一起跑完一场半程马拉松',completed:false,author:'his',createdAt:6},
        {id:'w7',text:'拍一组十周年纪念照',completed:false,author:'her',createdAt:7}
      ];
      window.appData.messages = [
        {id:'m1',author:'her',text:'今天路过花店，看到一束很像你的洋桔梗，就买回来了。',remark:'给羊羊金',color:'#f3d9a4',date:'2026/12/15',createdAt:1765800000000},
        {id:'m2',author:'his',text:'冰箱里的布丁我偷吃了一口，剩下的都留给你。',remark:'',color:'#f3d9a4',date:'2026/12/12',createdAt:1765500000000}
      ];
      window.milkteaData = [
        {id:'t1',name:'芋泥波波奶茶',sweet:'半糖',ice:'热饮',taste:'绵密、Q弹',star:5,date:'2026.12.10',author:'her',note:'很暖'},
        {id:'t2',name:'桂花酒酿奶绿',sweet:'少糖',ice:'温饮',taste:'清爽',star:4,date:'2026.12.08',author:'his',note:''},
        {id:'t3',name:'黑糖珍珠鲜奶',sweet:'七分糖',ice:'少冰',taste:'香浓',star:5,date:'2026.12.02',author:'her',note:''},
        {id:'t4',name:'茉莉奶白',sweet:'无糖',ice:'去冰',taste:'清甜',star:4,date:'2026.11.28',author:'his',note:''},
        {id:'t5',name:'抹茶拿铁',sweet:'少糖',ice:'热饮',taste:'微苦',star:5,date:'2026.11.22',author:'her',note:''}
      ];
      window.appData.achievements = (window.appData.achievements || []).map((a, i) => {
        const copy = {...a, completed: i % 7 === 2, date: i % 7 === 2 ? '2026.10.1' : ''};
        delete copy.author;
        return copy;
      });
      };
      window.__touCarolsApplySample();
    })()`;

async function bootPage(opts = {}) {
  const settle = !!opts.settle;
  await cdp.send('Page.navigate', { url: base });
  await cdp.once('Page.loadEventFired');
  await sleep(settle ? 11300 : (opts.waitMs || 1500));
  const loginScript = `
    window._currentIdentity = { id: 'her', name: '狗狗雅', emoji: '🐶', kaomoji: '₍ᐢ. .ᐢ₎', color: '#f0a0c0' };
    document.getElementById('loginOverlay').classList.add('hidden');
  ` + (settle ? sampleSetup : '') + `
    window.showPage('christmas');
    if (window.renderChristmasRoom) window.renderChristmasRoom();
    true
  `;
  await cdp.evaluate(loginScript);
  await sleep(950);
  await waitFor(`window.TouCarols && window.WinterRibbon && document.readyState === 'complete'`, 6000);
}

// ---------------------------------------------------------------------------
await setViewport(1440, 900, false);
await bootPage({ settle: true });

// 1) score data
const scoreRes = await cdp.evaluate(`(() => {
  const S = window.TOU_CAROLS_SCORE;
  const exp = { canopy: 'Snowglobe Waltz', cabinet: 'The Brass Nutcracker', wishes: 'Ribbons of Starlight', tea: 'Cinnamon & Snow', letter: 'A Letter by Candlelight' };
  const cues = S ? S.order.map(k => { const c = S.cues[k]; return { key: k, title: c.title, bars: c.measures, totalSeconds: c.totalSeconds, loop: c.loop, events: c.events.length, counts: c.eventCounts, okTitle: c.title === exp[k] }; }) : null;
  return { order: S?.order, cues, hasMainMeta: !!(S?.meta?.mainTheme), mainTitle: S?.meta?.mainTheme?.title };
})()`);
check('score: 5 original carols with data, titles and main theme metadata',
  scoreRes.order && scoreRes.order.join(',') === 'canopy,cabinet,wishes,tea,letter' &&
  scoreRes.cues.every(c => c.okTitle && c.loop && c.bars >= 12 && c.events > 120 && c.totalSeconds > 20) && scoreRes.hasMainMeta && scoreRes.mainTitle === 'A Ribbon of Winterlight',
  scoreRes);

// 2) initial main tree: silent until navigation
let s0 = await musicSnapshot();
check('initial: main tree silent, music defaults on, dock hidden, nothing unlocked',
  s0.activeView === 'main' && s0.carols.status === 'idle' && s0.soundOn === true && s0.musicUnlocked === false &&
  s0.dock.hidden === true && s0.soundBtn.text === '音乐 · 开' && s0.soundBtn.pressed === 'true',
  s0);

// 3) real click into chapter 01 → autoplay Snowglobe Waltz
await realClick('.tou-index-item[data-tou-goto="canopy"]');
const startedCanopy = await waitFor(`window.TouCarols && window.TouCarols.getState().status === 'playing' && window.TouCarols.getState().samplesLoaded && window.TouCarols.getState().positionSec > 0.05`, 8000);
await sleep(800);
let c1 = await musicSnapshot();
check('chapter 01 click: snowglobe waltz autoplays with piano samples and dock',
  !!startedCanopy && c1.activeView === 'canopy' && c1.carols.key === 'canopy' && c1.carols.status === 'playing' &&
  c1.carols.title === 'Snowglobe Waltz' && c1.carols.useSynth === false && c1.carols.samplesBuffered === 17 &&
  c1.carols.positionSec > 0.4 && c1.carols.sourcesActive > 0 && c1.dock.hidden === false &&
  c1.dock.playing === true && c1.dock.title === '雪景球圆舞曲' && c1.dock.sub === '点按静音' && c1.musicKey === 'canopy' &&
  c1.photos === 6 && c1.samplePhotos === true, 
  c1);
await cdp.screenshot(path.join(outDir, 'canopy-desktop-playing.png'));

// 4) every chapter switches its cue (back to tree, then real click)
const expected = {
  cabinet: 'The Brass Nutcracker', wishes: 'Ribbons of Starlight', tea: 'Cinnamon & Snow', letter: 'A Letter by Candlelight'
};
const expectedZh = {
  cabinet: '黄铜胡桃夹子', wishes: '星光丝带', tea: '肉桂与雪', letter: '烛光来信'
};
for (const [view, title] of Object.entries(expected)) {
  await realClick('.tou-view.is-active .tou-back');
  await sleep(320);
  const mainSnap = await musicSnapshot();
  const stoppedOk = mainSnap.activeView === 'main' && mainSnap.carols.status === 'idle' && mainSnap.carols.key === null && mainSnap.dock.hidden === true;
  await realClick(`.tou-index-item[data-tou-goto="${view}"]`);
  await sleep(750);
  const snap = await musicSnapshot();
  check(`chapter ${view}: click plays "${title}" and returning to tree stops music`,
    stoppedOk && snap.activeView === view && snap.carols.key === view && snap.carols.status === 'playing' &&
    snap.carols.title === title && snap.carols.useSynth === false && snap.dock.hidden === false &&
    snap.dock.playing === true && snap.dock.title === expectedZh[view] && snap.dock.sub === '点按静音' && snap.musicKey === view,
    { stoppedOk, snap });
  if (view === 'cabinet' || view === 'wishes' || view === 'tea' || view === 'letter') {
    await cdp.screenshot(path.join(outDir, `${view}-desktop-playing.png`));
  }
}

// 5) daily feature pages stay silent — music belongs to The Tree of Us only
await realClick('.tou-view.is-active .tou-back');
await sleep(320);
await realClick('.tou-index-item[data-tou-goto="wishes"]');
await sleep(650);
const wishBefore = await musicSnapshot();
await realClick('.tou-view-wishes [data-tou-page="wishes"]');
await sleep(950);
const wishAfter = await musicSnapshot();
check('leaving The Tree of Us for the Wish Conservatory stops the carol and hides the dock',
  wishBefore.activeView === 'wishes' && wishBefore.carols.status === 'playing' &&
  wishAfter.page === 'wishes' && wishAfter.carols.status === 'idle' && wishAfter.carols.key === null &&
  wishAfter.musicKey === null && wishAfter.dock.hidden === true,
  { before: wishBefore.carols, after: wishAfter.carols, musicKey: wishAfter.musicKey, dock: wishAfter.dock, page: wishAfter.page });
await cdp.evaluate(`window.__touCarolsApplySample && window.__touCarolsApplySample(); window.renderChristmasRoom && window.renderChristmasRoom(); if (window.loadWishes) window.loadWishes(); true`);
await sleep(350);
await cdp.screenshot(path.join(outDir, 'wishes-page-desktop-silent.png'));

for (const pg of ['achievements', 'milktea', 'messages', 'photos', 'home']) {
  await realClick(`.nav-item[data-page="${pg}"]`);
  await sleep(850);
  const snap = await musicSnapshot();
  const onTree = await cdp.evaluate(`document.body.getAttribute('data-active-page') === 'christmas'`);
  check(`daily page ${pg}: never autoplays music and shows no dock`,
    snap.page === pg && onTree === false && snap.carols.status === 'idle' && snap.carols.key === null &&
    snap.carols.title === null && snap.musicKey === null && snap.dock.hidden === true,
    snap);
}

// 6) back to tree, mute → no autoplay → dock resume / mute
await realClick('.nav-item[data-page="christmas"]');
await sleep(700);
const backMain = await musicSnapshot();
await realClick('#touSoundBtn');
const mutedSnap = await musicSnapshot();
await realClick('.tou-index-item[data-tou-goto="wishes"]');
await sleep(600);
const mutedChapter = await musicSnapshot();
check('muted main: entering a chapter keeps it silent and shows dock as off',
  backMain.activeView === 'main' && backMain.carols.status === 'idle' && mutedSnap.soundOn === false && mutedSnap.soundBtn.text === '音乐 · 关' &&
  mutedChapter.activeView === 'wishes' && mutedChapter.carols.status === 'idle' && mutedChapter.carols.key === null &&
  mutedChapter.musicKey === 'wishes' && mutedChapter.dock.hidden === false && mutedChapter.dock.off === true &&
  mutedChapter.dock.title === '星光丝带' && mutedChapter.dock.sub === '音乐关闭 · 点按播放' && mutedChapter.dock.pressed === 'false',
  { backMain: backMain.activeView, mutedSnap: mutedSnap.soundBtn, mutedChapter });

await realClick('#touMusicDock [data-tou-music-toggle]');
const resumed = await waitFor(`window.TouCarols.getState().status === 'playing'`, 3000);
await sleep(500);
const resumedSnap = await musicSnapshot();
check('dock tap: resumes the current chapter carol and updates label',
  !!resumed && resumedSnap.soundOn === true && resumedSnap.carols.key === 'wishes' && resumedSnap.carols.status === 'playing' &&
  resumedSnap.dock.playing === true && resumedSnap.dock.title === '星光丝带' && resumedSnap.dock.sub === '点按静音' && resumedSnap.dock.pressed === 'true',
  resumedSnap);
await realClick('#touMusicDock [data-tou-music-toggle]');
await sleep(350);
const offAgain = await musicSnapshot();
await realClick('#touMusicDock [data-tou-music-toggle]');
const onAgain = await waitFor(`window.TouCarols.getState().status === 'playing'`, 3000);
await sleep(400);
const onAgainSnap = await musicSnapshot();
check('dock mute / unmute cycles cleanly',
  offAgain.soundOn === false && offAgain.carols.status === 'idle' && offAgain.dock.off === true &&
  !!onAgain && onAgainSnap.soundOn === true && onAgainSnap.carols.status === 'playing' && onAgainSnap.dock.playing === true,
  { offAgain: offAgain.carols, onAgain: onAgainSnap.carols });

// 7) chapter 06 is manual: entering stays silent/idle, Play starts it, leaving pauses
await realClick('.tou-view.is-active .tou-back');
await sleep(350);
await realClick('.tou-index-item[data-tou-goto="ribbon"]');
const ribbonEntered = await waitFor(`window.WinterRibbon && document.querySelector('.tou-view-ribbon.is-active') && window.WinterRibbon.getState().layoutReady`, 5000);
await sleep(700);
const ribbonSnap = await musicSnapshot();
check('chapter 06 click: enters with The Winter Ribbon idle (manual Play only), carols stop, dock hidden',
  !!ribbonEntered && ribbonSnap.activeView === 'ribbon' && ribbonSnap.ribbon.status === 'idle' &&
  ribbonSnap.carols.status === 'idle' && ribbonSnap.carols.key === null && ribbonSnap.dock.hidden === true && ribbonSnap.musicKey === 'ribbon',
  ribbonSnap);
await sleep(600);
const ribbonStillIdle = await cdp.evaluate(`window.WinterRibbon.getState().status`);
check('chapter 06 stays idle until the visitor presses Play', ribbonStillIdle === 'idle', { status: ribbonStillIdle });
await realClick('#wrPlayBtn');
const ribbonStarted = await waitFor(`window.WinterRibbon.getState().status === 'playing'`, 7000);
await sleep(700);
const ribbonPlaySnap = await musicSnapshot();
check('chapter 06 manual Play: paper-roll theme starts with samples, carols stay stopped',
  !!ribbonStarted && ribbonPlaySnap.activeView === 'ribbon' && ribbonPlaySnap.ribbon.status === 'playing' &&
  ribbonPlaySnap.carols.status === 'idle' && ribbonPlaySnap.dock.hidden === true && ribbonPlaySnap.ribbon.positionSec > 0.3,
  ribbonPlaySnap);
await cdp.screenshot(path.join(outDir, 'ribbon-desktop-playing.png'));
await realClick('.tou-view-ribbon .tou-back');
await sleep(500);
const ribbonLeft = await musicSnapshot();
check('leave ribbon: paper-roll theme pauses and tree stays silent', ribbonLeft.activeView === 'main' && ribbonLeft.ribbon.status === 'paused' && ribbonLeft.carols.status === 'idle' && ribbonLeft.dock.hidden === true, ribbonLeft);

// 8) mobile-width dock / no overflow (desktop input mode so trusted mouse coordinates map 1:1)
await setViewport(390, 844, false);
await sleep(450);
await realClick('.tou-index-item[data-tou-goto="canopy"]');
const mobilePlaying = await waitFor(`window.TouCarols.getState().status === 'playing'`, 3000);
await sleep(650);
const mobileSnap = await musicSnapshot();
const dockOk = mobileSnap.dock.rect && mobileSnap.dock.rect.left >= 0 && mobileSnap.dock.rect.right <= mobileSnap.innerW &&
  mobileSnap.dock.rect.bottom <= 844 && mobileSnap.dock.rect.top >= 0;
check('mobile 390: chapter carol autoplays, dock fits viewport, no horizontal overflow',
  !!mobilePlaying && mobileSnap.carols.status === 'playing' && mobileSnap.carols.key === 'canopy' &&
  mobileSnap.dock.hidden === false && mobileSnap.dock.playing === true && dockOk && !mobileSnap.overflowX,
  mobileSnap);
await cdp.screenshot(path.join(outDir, 'canopy-mobile-playing.png'));

// 9) fallback synth with sample downloads blocked (fresh page)
await setViewport(1440, 900, false);
await sleep(250);
await cdp.send('Network.setBlockedURLs', { urls: [...BLOCKED, '*samples/*.mp3'] });
await bootPage({ waitMs: 1500 });
await realClick('.tou-index-item[data-tou-goto="wishes"]');
const fallbackStarted = await waitFor(`window.TouCarols.getState().status === 'playing' && window.TouCarols.getState().samplesLoaded`, 10000);
await sleep(750);
const fallbackSnap = await musicSnapshot();
check('blocked samples: quiet additive synth fallback still autoplays the wish carol',
  !!fallbackStarted && fallbackSnap.carols.key === 'wishes' && fallbackSnap.carols.status === 'playing' &&
  fallbackSnap.carols.useSynth === true && fallbackSnap.carols.samplesBuffered === 0 &&
  fallbackSnap.dock.playing === true && fallbackSnap.dock.title === '星光丝带' && fallbackSnap.dock.sub === '轻音色模式 · 点按静音',
  fallbackSnap);
await cdp.send('Network.setBlockedURLs', { urls: BLOCKED });

const errors = logs.filter(l => l.startsWith('exception') || l.startsWith('error')).filter(l => !l.includes('Firestore'));
check('no JS exceptions or non-Firestore errors', errors.length === 0, errors);
const allPassed = results.every(r => r.pass);
writeFileSync(path.join(outDir, 'carols-report.json'), JSON.stringify({ date: new Date().toISOString(), passed: results.filter(r => r.pass).length, total: results.length, results, logs: logs.slice(0, 8) }, null, 2));
console.log(`\n${results.filter(r => r.pass).length}/${results.length} checks passed`);
console.log('logs', JSON.stringify(logs.slice(0, 4)));
cdp.ws.close();
chrome.kill();
process.exit(allPassed ? 0 : 1);
