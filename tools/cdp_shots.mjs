#!/usr/bin/env node
/**
 * Local visual verification harness (Chrome DevTools Protocol).
 * Usage: node tools/cdp_shots.mjs <outDir> [baseUrl]
 * Captures The Tree of Us main + 6 chapter views at desktop (1440x900) and mobile (390x844)
 * using clearly-labelled runtime-only sample data (never written to Firebase).
 */
import { spawn } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { setTimeout as sleep } from 'node:timers/promises';
import path from 'node:path';

const outDir = process.argv[2] || '.refine-backup/tou';
const base = process.argv[3] || 'http://127.0.0.1:8000/index.html';
mkdirSync(outDir, { recursive: true });

const CHROME = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const PORT = 9333;
const profile = `/tmp/tou-chrome-${Date.now()}`;
const chrome = spawn(CHROME, [
  '--headless=new', `--remote-debugging-port=${PORT}`, `--user-data-dir=${profile}`,
  '--no-first-run', '--no-default-browser-check', '--disable-gpu', '--hide-scrollbars',
  '--force-color-profile=srgb', 'about:blank'
], { stdio: 'ignore' });

async function waitJson(url, tries = 80) {
  for (let i = 0; i < tries; i++) {
    try { const r = await fetch(url); if (r.ok) return await r.json(); } catch (e) {}
    await sleep(150);
  }
  throw new Error('Chrome CDP not available: ' + url);
}

class CDP {
  constructor(wsUrl) { this.ws = new WebSocket(wsUrl); this.id = 0; this.pending = new Map(); this.handlers = new Map(); this.ready = new Promise((res, rej) => { this.ws.onopen = res; this.ws.onerror = rej; }); this.ws.onmessage = (ev) => { const m = JSON.parse(ev.data); if (m.id && this.pending.has(m.id)) { const { res, rej } = this.pending.get(m.id); this.pending.delete(m.id); m.error ? rej(new Error(JSON.stringify(m.error))) : res(m.result); } else if (m.method) { (this.handlers.get(m.method) || []).forEach(fn => fn(m.params)); } }; }
  send(method, params = {}) { const id = ++this.id; return new Promise((res, rej) => { this.pending.set(id, { res, rej }); this.ws.send(JSON.stringify({ id, method, params })); }); }
  on(method, fn) { if (!this.handlers.has(method)) this.handlers.set(method, []); this.handlers.get(method).push(fn); }
  once(method) { return new Promise(res => { const fn = (p) => { const arr = this.handlers.get(method) || []; this.handlers.set(method, arr.filter(f => f !== fn)); res(p); }; this.on(method, fn); }); }
  async evaluate(expression) { const r = await this.send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true }); if (r.exceptionDetails) throw new Error(r.exceptionDetails.text + ' ' + (r.exceptionDetails.exception?.description || '')); return r.result.value; }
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

const version = await waitJson(`http://127.0.0.1:${PORT}/json/version`);
const target = await (await fetch(`http://127.0.0.1:${PORT}/json/new?about:blank`, { method: 'PUT' })).json();
const cdp = new CDP(target.webSocketDebuggerUrl);
await cdp.ready;
await cdp.send('Page.enable');
await cdp.send('Runtime.enable');
await cdp.send('Log.enable');
await cdp.send('Network.enable');
await cdp.send('Network.setBlockedURLs', { urls: ['*firestore.googleapis.com*', '*firebaseio.com*', '*cloudinary.com*'] });

const profileArgs = { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false };
async function setViewport(width, height, mobile = false) {
  await cdp.send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: mobile ? 2 : 1, mobile });
  if (mobile) await cdp.send('Emulation.setTouchEmulationEnabled', { enabled: true });
}

const sampleData = String.raw`
(() => {
  const q = (s) => document.querySelector(s);
  const mk = (label,c1,c2,kind) => 'data:image/svg+xml;utf8,' + encodeURIComponent(
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 420 300"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop stop-color="'+c1+'"/><stop offset="1" stop-color="'+c2+'"/></linearGradient></defs>'+
    '<rect width="420" height="300" fill="url(#g)"/>'+
    '<circle cx="318" cy="76" r="46" fill="rgba(255,255,255,.28)"/>'+
    (kind==='snow' ? '<g fill="rgba(255,255,255,.5)"><circle cx="60" cy="70" r="4"/><circle cx="130" cy="110" r="3"/><circle cx="220" cy="60" r="4"/><circle cx="280" cy="170" r="3"/><circle cx="350" cy="120" r="4"/><circle cx="90" cy="190" r="3"/></g>' : '')+
    (kind==='sea' ? '<path d="M0 190 Q90 160 180 190 T360 185 T420 190 V300 H0Z" fill="rgba(250,244,232,.25)"/>' : '<path d="M0 232 Q120 172 240 226 T420 200 V300 H0Z" fill="rgba(20,39,31,.32)"/>')+
    '<text x="24" y="48" font-family="Georgia" font-size="26" fill="rgba(255,255,255,.82)">'+label+'</text>'+
    '<text x="24" y="282" font-family="Georgia" font-size="13" fill="rgba(255,255,255,.55)">sample image · for visual review only</text></svg>');
  window.photosData = [
    {id:'p1',src:mk('Suzhou','#d8a56f','#7d4c45'),caption:'苏州的晚风',date:'2025.11.02',location:'苏州',timestamp:1762000000000,author:'her'},
    {id:'p2',src:mk('First snow','#9db7a8','#2f4c3d','snow'),caption:'第一场雪',date:'2025.12.18',location:'南京',timestamp:1762100000000,author:'his'},
    {id:'p3',src:mk('Birthday','#d9b0b8','#8b3440'),caption:'生日的蜡烛',date:'2026.01.09',location:'上海',timestamp:1762200000000,author:'her'},
    {id:'p4',src:mk('By the sea','#b7c3d6','#3b516b','sea'),caption:'海边的星期六',date:'2026.05.20',location:'青岛',timestamp:1762300000000,author:'his'},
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
  window.appData.achievements = window.appData.achievements.map((a,i) => {
    const copy = {...a, completed: i%7===2, date: i%7===2 ? '2026.10.1' : ''};
    delete copy.author;
    return copy;
  });
})();
`;

const loginAndInject = String.raw`
(async () => {
  window._currentIdentity = { id: 'her', name: '狗狗雅', emoji: '🐶', kaomoji: '₍ᐢ. .ᐢ₎', color: '#f0a0c0' };
  document.getElementById('loginOverlay').classList.add('hidden');
  await new Promise(r => setTimeout(r, 300));
  window.__touApplySample = () => { ${sampleData} };
  window.__touApplySample();
  window.showPage('christmas');
  await new Promise(r => setTimeout(r, 1400));
  return { ok: true, view: window._touState && window._touState.view };
})()
`;

// initial load
await setViewport(1440, 900, false);
await cdp.send('Page.navigate', { url: base });
await cdp.once('Page.loadEventFired');
// let Firestore fail/fallback settle so runtime sample data is not overwritten
await sleep(11500);
const res = await cdp.evaluate(loginAndInject);
console.log('login/inject:', JSON.stringify(res));

const views = ['main', 'canopy', 'cabinet', 'wishes', 'tea', 'letter', 'ribbon'];
for (const v of views) {
  await cdp.evaluate(`window.touShowView('${v}', {instant:true, noFocus:true, keepScroll:true}); true`);
  await sleep(750);
  await cdp.screenshot(path.join(outDir, `desktop-${v}-view.png`), false);
  if (v !== 'main' && v !== 'cabinet') {
    await cdp.screenshot(path.join(outDir, `desktop-${v}-full.png`), true);
  }
  const h = await cdp.evaluate(`Math.max(document.documentElement.scrollHeight, innerHeight)`);
  console.log(`desktop ${v} pageHeight=${h}`);
}

// related functional pages (desktop)
for (const pg of ['wishes', 'achievements', 'milktea']) {
  await cdp.evaluate(`window.__touApplySample(); if(window.loadWishes)loadWishes(); if(window.loadAchievements)loadAchievements(); if(window.loadMilkTea)loadMilkTea(); window.showPage('${pg}'); true`);
  await sleep(950);
  await cdp.evaluate(`window.scrollTo(0,0); true`);
  await sleep(250);
  await cdp.screenshot(path.join(outDir, `desktop-page-${pg}.png`), false);
  await cdp.screenshot(path.join(outDir, `desktop-page-${pg}-full.png`), true);
  const ph = await cdp.evaluate(`Math.max(document.documentElement.scrollHeight, innerHeight)`);
  console.log(`desktop page ${pg} pageHeight=${ph}`);
}

// mobile checks
await setViewport(390, 844, true);
await sleep(400);
await cdp.evaluate(`window.__touApplySample(); window.showPage('christmas'); true`);
await sleep(900);
for (const v of views) {
  await cdp.evaluate(`window.touShowView('${v}', {instant:true, noFocus:true, keepScroll:true}); true`);
  await sleep(120);
  await cdp.evaluate(`window.scrollTo(0,0); document.documentElement.scrollTop=0; document.body.scrollTop=0; true`);
  await sleep(450);
  await cdp.screenshot(path.join(outDir, `mobile-${v}.png`), false);
  const meta = await cdp.evaluate(`(() => { const bar=document.querySelector('.tou-view.is-active .tou-branch-bar'); const h2=document.querySelector('.tou-view.is-active h2'); const r=e=>e?Math.round(e.getBoundingClientRect().top):null; return {sw: document.documentElement.scrollWidth, cw: innerWidth, sh: document.documentElement.scrollHeight, sy: Math.round(scrollY), navVar: getComputedStyle(document.documentElement).getPropertyValue('--tou-mobile-nav'), barTop:r(bar), h2Top:r(h2), navH: Math.round(document.querySelector('.nav-container').getBoundingClientRect().height)}; })()`);
  console.log(`mobile ${v}`, JSON.stringify(meta));
}
// mobile related pages
for (const pg of ['wishes', 'achievements', 'milktea']) {
  await cdp.evaluate(`window.__touApplySample(); if(window.loadWishes)loadWishes(); if(window.loadAchievements)loadAchievements(); if(window.loadMilkTea)loadMilkTea(); window.showPage('${pg}'); true`);
  await sleep(950);
  await cdp.evaluate(`window.scrollTo(0,0); true`);
  await sleep(250);
  await cdp.screenshot(path.join(outDir, `mobile-page-${pg}.png`), false);
  const pm = await cdp.evaluate(`({sw: document.documentElement.scrollWidth, cw: innerWidth})`);
  console.log(`mobile page ${pg}`, JSON.stringify(pm));
}

// full-page mobile main & branch samples
await cdp.evaluate(`window.__touApplySample(); window.showPage('christmas'); true`);
await sleep(700);
await cdp.evaluate(`window.scrollTo(0,0); true`);
await sleep(300);
await cdp.screenshot(path.join(outDir, 'mobile-main-full.png'), true);

const errors = await cdp.evaluate(`(window.__touErrors || []).slice(0,10)`);
console.log('errors:', JSON.stringify(errors));
cdp.ws.close();
chrome.kill();
console.log('done ->', outDir);
process.exit(0);
