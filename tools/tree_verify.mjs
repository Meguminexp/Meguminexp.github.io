#!/usr/bin/env node
/**
 * The Tree of Us — functional + responsive verification (local headless Chrome).
 * Runtime-only sample data; nothing is written to Firebase.
 */
import { spawn } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { setTimeout as sleep } from 'node:timers/promises';
import path from 'node:path';

const base = process.argv[2] || 'http://127.0.0.1:8000/index.html';
const outDir = process.argv[3] || '.refine-backup/tou';
mkdirSync(outDir, { recursive: true });
const CHROME = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const PORT = 9334;
const chrome = spawn(CHROME, [
  '--headless=new', `--remote-debugging-port=${PORT}`, `--user-data-dir=/tmp/tou-verify-${Date.now()}`,
  '--no-first-run', '--no-default-browser-check', '--disable-gpu', '--hide-scrollbars',
  '--force-color-profile=srgb', 'about:blank'
], { stdio: 'ignore' });

async function waitJson(url, tries = 80) {
  for (let i = 0; i < tries; i++) {
    try { const r = await fetch(url); if (r.ok) return await r.json(); } catch (e) {}
    await sleep(150);
  }
  throw new Error('CDP unavailable');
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
await cdp.send('Network.setBlockedURLs', { urls: ['*firestore.googleapis.com*', '*firebaseio.com*', '*cloudinary.com*'] });
await cdp.send('Emulation.setDeviceMetricsOverride', { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false });
await cdp.send('Page.navigate', { url: base });
await cdp.once('Page.loadEventFired');
await sleep(11500);

const setupExpr = String.raw`
(async () => {
  window._currentIdentity = { id: 'her', name: '狗狗雅', emoji: '🐶', kaomoji: '₍ᐢ. .ᐢ₎', color: '#f0a0c0' };
  document.getElementById('loginOverlay').classList.add('hidden');
  await new Promise(r => setTimeout(r, 350));
  const mk = (label,c1,c2) => 'data:image/svg+xml;utf8,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 420 300"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop stop-color="'+c1+'"/><stop offset="1" stop-color="'+c2+'"/></linearGradient></defs><rect width="420" height="300" fill="url(#g)"/><circle cx="318" cy="76" r="46" fill="rgba(255,255,255,.28)"/><path d="M0 232 Q120 172 240 226 T420 200 V300 H0Z" fill="rgba(20,39,31,.32)"/><text x="24" y="48" font-family="Georgia" font-size="26" fill="rgba(255,255,255,.82)">'+label+'</text><text x="24" y="282" font-family="Georgia" font-size="13" fill="rgba(255,255,255,.55)">sample</text></svg>');
  window.__touApplySample = () => {
    window.photosData = [
      {id:'p1',src:mk('Suzhou','#d8a56f','#7d4c45'),caption:'苏州的晚风',date:'2025.11.02',location:'苏州',timestamp:1762000000000,author:'her'},
      {id:'p2',src:mk('First snow','#9db7a8','#2f4c3d'),caption:'第一场雪',date:'2025.12.18',location:'南京',timestamp:1762100000000,author:'his'},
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
    window.appData.achievements = window.appData.achievements.map((a,i) => {
      const copy = {...a, completed: i%7===2, date: i%7===2 ? '2026.10.1' : ''};
      delete copy.author;
      return copy;
    });
  };
  window.__touApplySample();
  window.showPage('christmas');
  await new Promise(r => setTimeout(r, 1700));
  return true;
})()
`;
await cdp.evaluate(setupExpr);

const results = [];
function check(name, cond, detail) { results.push({ name, pass: !!cond, detail: detail === undefined ? '' : detail }); }

// 1) main tree render + counts
let v = await cdp.evaluate(`(() => {
  const q = s => document.querySelector(s);
  const counts = {};
  document.querySelectorAll('[data-tou-count]').forEach(e => counts[e.dataset.touCount] = e.textContent);
  return {
    activeView: q('.tou-view.is-active')?.dataset.touView,
    page: document.body.getAttribute('data-active-page'),
    counts,
    photoNodes: document.querySelectorAll('#touZoneCanopy .tou-node').length,
    keepNodes: document.querySelectorAll('#touZoneCabinet .tou-node').length,
    wishNodes: document.querySelectorAll('#touZoneWishes .tou-node').length,
    teaText: q('.tou-node-tea')?.textContent.trim(),
    letterImg: q('.tou-node-letter img')?.getAttribute('src'),
    days: q('#touDaysOfUs')?.textContent,
    start: q('#touStartDate')?.textContent,
    title: q('.tou-title')?.textContent.replace(/\\s+/g,' ').trim(),
    overflowX: document.documentElement.scrollWidth > innerWidth,
    pageHeight: Math.round(document.documentElement.scrollHeight), vh: innerHeight
  };
})()`);
check('tree: opens on main view', v.activeView === 'main' && v.page === 'christmas', v);
check('tree: real counts wired', v.counts.photos === '6' && v.counts.wishes === '7' && v.counts.milktea === '5' && v.counts.messages === '2' && v.counts.achievements === '17/121', v.counts);
check('tree: ornament nodes built', v.photoNodes === 6 && v.keepNodes === 5 && v.wishNodes === 5, {p:v.photoNodes,k:v.keepNodes,w:v.wishNodes});
check('tree: base tea/letter nodes real data', /5 cups/.test(v.teaText||'') && /closed-envelope/.test(v.letterImg||''), {tea:v.teaText,img:v.letterImg});
check('tree: real start date + days on trunk', v.start === '2025.10.11' && /\d+ days of us/.test(v.days||''), {start:v.start,days:v.days});
check('tree: main stage fits viewport 1440x900 without x-overflow', v.pageHeight === 900 && !v.overflowX, {pageHeight:v.pageHeight, vh:v.vh});

// 2) hover tooltip + zone highlight
v = await cdp.evaluate(`(async () => {
  const node = document.querySelector('.tou-zone[data-zone="canopy"] .tou-node');
  node.dispatchEvent(new PointerEvent('pointerover', {bubbles:true}));
  await new Promise(r=>setTimeout(r,80));
  const shown = {vis: document.getElementById('touTip').classList.contains('is-visible'), title: document.getElementById('touTipTitle').textContent, focus: document.getElementById('touStage').classList.contains('has-focus'), zone: document.querySelector('.tou-zone[data-zone="canopy"]').classList.contains('is-focus')};
  node.dispatchEvent(new PointerEvent('pointerout', {bubbles:true, relatedTarget:document.body}));
  await new Promise(r=>setTimeout(r,80));
  return {shown, hiddenAfter: !document.getElementById('touTip').classList.contains('is-visible')};
})()`);
check('tree: hover ornament illuminates zone + contextual tip', v.shown.vis && v.shown.title === 'The Canopy' && v.shown.focus && v.shown.zone && v.hiddenAfter, v);

// 3) index nav -> branch -> back
v = await cdp.evaluate(`(async () => {
  document.querySelector('.tou-index-item[data-tou-goto="wishes"]').click();
  await new Promise(r=>setTimeout(r,700));
  const active = document.querySelector('.tou-view.is-active')?.dataset.touView;
  const heading = document.querySelector('.tou-view.is-active h2')?.textContent;
  const ribbons = document.querySelectorAll('.tou-view-wishes .wish-ribbon').length;
  document.querySelector('.tou-view-wishes .tou-back').click();
  await new Promise(r=>setTimeout(r,500));
  return {active, heading, ribbons, backView: document.querySelector('.tou-view.is-active')?.dataset.touView};
})()`);
check('nav: chapter index opens Wish Ribbons and back returns to tree', v.active === 'wishes' && v.heading === 'The Wish Ribbons' && v.ribbons === 7 && v.backView === 'main', v);

// 4) canopy photo opens existing modal
v = await cdp.evaluate(`(async () => {
  document.querySelector('.tou-index-item[data-tou-goto="canopy"]').click();
  await new Promise(r=>setTimeout(r,700));
  const orns = document.querySelectorAll('.tou-view-canopy .mem-orn').length;
  const btn = document.querySelector('.tou-view-canopy .mem-orn-btn');
  const img = btn.querySelector('img');
  btn.click();
  await new Promise(r=>setTimeout(r,200));
  const modal = document.getElementById('photoModal').classList.contains('show');
  const pmImg = document.getElementById('pmImg').src;
  const title = document.getElementById('pmTitle').textContent;
  window.closePhotoModal();
  return {view: document.querySelector('.tou-view.is-active')?.dataset.touView, orns, modal, sameImg: pmImg === img.src, title};
})()`);
check('canopy: 6 real ornaments, click opens full photo modal', v.view === 'canopy' && v.orns === 6 && v.modal && v.sameImg, v);

// 5) cabinet filters + manual completion via existing rules (re-render)
v = await cdp.evaluate(`(async () => {
  document.querySelector('.tou-view-canopy .tou-back').click();
  await new Promise(r=>setTimeout(r,400));
  document.querySelector('.tou-index-item[data-tou-goto="cabinet"]').click();
  await new Promise(r=>setTimeout(r,700));
  const view = document.querySelector('.tou-view.is-active')?.dataset.touView;
  const allCards = document.querySelectorAll('.tou-keep').length;
  document.querySelector('[data-tou-cab-filter="challenge"]').click();
  await new Promise(r=>setTimeout(r,250));
  const groups = [...document.querySelectorAll('.tou-cabinet-group')].map(g=>g.dataset.cat);
  document.querySelector('[data-tou-cab-filter="all"]').click();
  await new Promise(r=>setTimeout(r,250));
  const locked = document.querySelector('.tou-keep.is-locked');
  const title = locked.getAttribute('data-tou-ach');
  locked.click();
  await new Promise(r=>setTimeout(r,350));
  const after = [...document.querySelectorAll('.tou-keep')].find(e=>e.getAttribute('data-tou-ach')===title);
  const doneClass = after && after.classList.contains('is-done');
  const dataDone = window.appData.achievements.find(a=>a.title===title)?.completed;
  if (after) after.click();
  await new Promise(r=>setTimeout(r,350));
  const restored = [...document.querySelectorAll('.tou-keep')].find(e=>e.getAttribute('data-tou-ach')===title);
  return {view, allCards, groups, title, doneClass, dataDone, restoredLocked: restored && restored.classList.contains('is-locked')};
})()`);
check('cabinet: shows all 121 achievements + category filter', v.view === 'cabinet' && v.allCards === 121 && v.groups.length === 1 && v.groups[0] === 'challenge', v);
check('cabinet: manual completion toggles + re-renders (restored)', v.doneClass && v.dataDone === true && v.restoredLocked === true, v);

// 6) tea hearth + detail modal
v = await cdp.evaluate(`(async () => {
  document.querySelector('.tou-view-cabinet .tou-back').click();
  await new Promise(r=>setTimeout(r,400));
  document.querySelector('.tou-node-tea').click();
  await new Promise(r=>setTimeout(r,700));
  const view = document.querySelector('.tou-view.is-active')?.dataset.touView;
  const total = document.getElementById('touTeaTotal').textContent;
  const avg = document.getElementById('touTeaAvg').textContent;
  const recs = [...document.querySelectorAll('.tou-tea-record')].map(e=>e.querySelector('.tou-tea-record-name').textContent);
  document.querySelector('.tou-tea-record').click();
  await new Promise(r=>setTimeout(r,250));
  const modal = document.getElementById('mtModal').classList.contains('show');
  const mmName = document.getElementById('mmName').textContent;
  window.closeMtModal();
  return {view, total, avg, recs, modal, mmName};
})()`);
check('tea hearth: real stats + recent records + original detail modal', v.view === 'tea' && v.total === '5' && v.avg === '4.6★' && v.recs.length === 3 && v.modal && v.mmName === '抹茶拿铁', v);

// 7) letter nook latest note
v = await cdp.evaluate(`(async () => {
  window.__touApplySample();
  window.renderChristmasRoom();
  await new Promise(r=>setTimeout(r,150));
  document.querySelector('.tou-view-tea .tou-back').click();
  await new Promise(r=>setTimeout(r,400));
  document.querySelector('.tou-node-letter').click();
  await new Promise(r=>setTimeout(r,700));
  const view = document.querySelector('.tou-view.is-active')?.dataset.touView;
  const body = document.querySelector('.tou-letter-sheet-body')?.textContent || '';
  const meta = document.getElementById('touLetterMeta').textContent;
  return {view, hasLatest: body.includes('洋桔梗'), meta};
})()`);
check('letter nook: shows latest real note (no fabrication)', v.view === 'letter' && v.hasLatest && v.meta.includes('2026/12/15'), v);

// 8) wish toggle wiring + sound toggle + star
v = await cdp.evaluate(`(async () => {
  document.querySelector('.tou-view-letter .tou-back').click();
  await new Promise(r=>setTimeout(r,400));
  document.querySelector('.tou-index-item[data-tou-goto="wishes"]').click();
  await new Promise(r=>setTimeout(r,650));
  const orig = window.toggleWish; let called = null;
  window.toggleWish = (i) => { called = i; };
  const btn = document.querySelector('.wish-tag-toggle');
  const idxAttr = Number(btn.getAttribute('data-tou-wish-toggle'));
  btn.click();
  window.toggleWish = orig;
  document.querySelector('.tou-view-wishes .tou-back').click();
  await new Promise(r=>setTimeout(r,400));
  const snd = document.getElementById('touSoundBtn');
  const defaultOn = snd.getAttribute('aria-pressed') === 'true' && snd.textContent.includes('Music') && snd.textContent.includes('On');
  snd.click();
  const off = snd.getAttribute('aria-pressed') === 'false' && snd.textContent.includes('Off');
  snd.click();
  const onAgain = snd.getAttribute('aria-pressed') === 'true' && snd.textContent.includes('On');
  document.querySelector('[data-tou-star]').click();
  await new Promise(r=>setTimeout(r,60));
  const glint = document.querySelector('.tou-title').classList.contains('is-glint');
  return {called, idxAttr, defaultOn, off, onAgain, glint};
})()`);
check('wishes: toggle wired to original toggleWish(index)', v.called === v.idxAttr, v);
check('main: chapter music defaults on, toggles; star feedback', v.defaultOn && v.off && v.onAgain && v.glint, v);

// 9) existing functional pages render with sample data and modals work
v = await cdp.evaluate(`(async () => {
  window.__touApplySample();
  window.loadWishes(); window.loadAchievements(); window.loadMilkTea();
  window.showPage('wishes');
  await new Promise(r=>setTimeout(r,950));
  const wish = {seeds: document.querySelectorAll('.wish-seed').length, blooms: document.querySelectorAll('.wish-bloom').length, total: document.getElementById('wishTotal').textContent};
  window.showPage('milktea');
  await new Promise(r=>setTimeout(r,950));
  const mt = {
    cards: document.querySelectorAll('.mt-card').length,
    total: document.getElementById('mtHeroTotal').textContent,
    avg: document.getElementById('mtHeroAvg').textContent,
    pct: document.getElementById('mtHeroPct').textContent,
    fill: document.getElementById('mtProgressFill').style.width,
    btnInCopy: !!document.querySelector('.mt-hero-copy .mt-hero-actions .mt-add-btn'),
    cupImg: !!document.querySelector('.mt-hero-art .mt-hero-cup')
  };
  document.querySelector('.mt-add-btn').click();
  await new Promise(r=>setTimeout(r,180));
  mt.formOpen = document.getElementById('mtFormModal').classList.contains('show');
  window.closeMtForm();
  document.querySelector('.mt-card').click();
  await new Promise(r=>setTimeout(r,180));
  mt.detailOpen = document.getElementById('mtModal').classList.contains('show');
  mt.detailName = document.getElementById('mmName').textContent;
  window.closeMtModal();
  window.showPage('achievements');
  await new Promise(r=>setTimeout(r,950));
  const ach = {groups: document.querySelectorAll('.ach-group').length, cards: document.querySelectorAll('.achievement-card').length, chapters: document.querySelectorAll('.atlas-chapter').length, descs: document.querySelectorAll('.ach-group-desc').length};
  return {wish, mt, ach};
})()`);
check('Wish Conservatory: seed packets + pressed blooms render (5 grow / 2 bloom)', v.wish.seeds === 5 && v.wish.blooms === 2 && v.wish.total === '7', v.wish);
check('Boba Journal: hero/progress/cards/form/detail all work', v.mt.cards === 5 && v.mt.total === '5' && v.mt.avg === '4.6★' && v.mt.fill && v.mt.btnInCopy && v.mt.cupImg && v.mt.formOpen && v.mt.detailOpen && v.mt.detailName === '抹茶拿铁', v.mt);
check('Keepsake Atlas: six chapters + 121 cards + descriptions', v.ach.groups === 6 && v.ach.cards === 121 && v.ach.chapters === 6 && v.ach.descs === 6, v.ach);

// 10) mobile responsiveness
await cdp.send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 2, mobile: true });
await cdp.send('Emulation.setTouchEmulationEnabled', { enabled: true });
await sleep(450);
await cdp.evaluate(`window.__touApplySample(); window.loadWishes(); window.loadAchievements(); window.loadMilkTea(); window.showPage('christmas'); true`);
await sleep(950);
v = await cdp.evaluate(`(async () => {
  const nav = document.querySelector('.nav-container').getBoundingClientRect();
  const navVar = getComputedStyle(document.documentElement).getPropertyValue('--tou-mobile-nav').trim();
  const views = ['main','canopy','cabinet','wishes','tea','letter','ribbon'];
  const report = {};
  for (const name of views) {
    window.touShowView(name, {instant:true, noFocus:true, keepScroll:true});
    await new Promise(r=>setTimeout(r,140));
    window.scrollTo(0,0);
    await new Promise(r=>setTimeout(r,120));
    const bar = document.querySelector('.tou-view.is-active .tou-branch-bar');
    report[name] = {
      overflowX: document.documentElement.scrollWidth > innerWidth,
      scrollW: document.documentElement.scrollWidth, innerW: innerWidth,
      barTop: bar ? Math.round(bar.getBoundingClientRect().top) : null
    };
  }
  window.touShowView('main', {instant:true, noFocus:true, keepScroll:true});
  await new Promise(r=>setTimeout(r,160));
  window.scrollTo(0,0);
  await new Promise(r=>setTimeout(r,120));
  const star = document.querySelector('[data-tou-star]').getBoundingClientRect();
  const nodeWidths = [...document.querySelectorAll('#touStage .tou-node')].map(n => Math.round(n.getBoundingClientRect().width));
  return {navH: Math.round(nav.height), navVar, starTop: Math.round(star.top), starVisible: star.top >= 0 && star.bottom > 0, report, minNodeW: Math.min(...nodeWidths)};
})()`);
const allNoOverflow = Object.values(v.report).every(x => !x.overflowX);
const allBarsClear = ['canopy','cabinet','wishes','tea','letter','ribbon'].every(k => v.report[k].barTop >= v.navH + 2);
check('mobile: no horizontal overflow across all 7 views', allNoOverflow, v.report);
const navVarNum = parseFloat(v.navVar);
check('mobile: fixed nav height applied; branch bars clear the nav', Math.abs(navVarNum - v.navH) <= 2 && allBarsClear, {navH:v.navH,navVar:v.navVar,report:v.report});
check('mobile: star topper visible below nav; ornament touch targets >= 40px', v.starVisible && v.minNodeW >= 40, {starTop:v.starTop,minNodeW:v.minNodeW});

// 11) empty states (no data fabricated)
await cdp.send('Emulation.setDeviceMetricsOverride', { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false });
await sleep(350);
v = await cdp.evaluate(`(async () => {
  window.photosData = []; window.appData.wishes = []; window.appData.messages = [];
  window.milkteaData = []; window.appData.achievements = [];
  window.renderChristmasRoom();
  await new Promise(r=>setTimeout(r,250));
  window.touShowView('main', {instant:true, noFocus:true, keepScroll:true});
  await new Promise(r=>setTimeout(r,250));
  const main = {counts: {}, emptyOrns: document.querySelectorAll('#touZoneCanopy .tou-node-free').length, tea: document.querySelector('.tou-node-tea .tn-count')?.textContent, letter: document.querySelector('.tou-node-letter img')?.getAttribute('src')};
  document.querySelectorAll('[data-tou-count]').forEach(e => main.counts[e.dataset.touCount] = e.textContent);
  const states = {};
  for (const name of ['canopy','cabinet','wishes','tea','letter']) {
    window.touShowView(name, {instant:true, noFocus:true, keepScroll:true});
    await new Promise(r=>setTimeout(r,200));
    states[name] = !!document.querySelector('.tou-view.is-active .tou-empty, .tou-view.is-active .tou-tea-empty, .tou-view.is-active .tou-letter-sheet.is-empty');
  }
  return {main, states};
})()`);
check('empty states: honest empty branches + blank letter, counts zero', v.main.counts.photos === '0' && v.main.counts.wishes === '0' && v.main.counts.messages === '0' && v.main.counts.milktea === '0' && v.main.emptyOrns === 3 && v.main.tea === '0 cups' && /open-envelope/.test(v.main.letter||'') && Object.values(v.states).every(Boolean), v);
await cdp.evaluate(`window.touShowView('main', {instant:true, noFocus:true, keepScroll:true}); window.scrollTo(0,0); true`);
await sleep(250);
await cdp.screenshot(path.join(outDir, 'empty-main.png'), false);

// capture empty branch views too
for (const name of ['canopy','wishes','tea','letter']) {
  await cdp.evaluate(`window.touShowView('${name}', {instant:true, noFocus:true, keepScroll:true}); true`);
  await sleep(300);
  await cdp.screenshot(path.join(outDir, `empty-${name}.png`), false);
}

// 12) appearance fixed to original colour + switcher removed + popups disabled
v = await cdp.evaluate(`(async () => {
  const root = document.documentElement;
  const seasonBefore = root.dataset.season;
  const hasSwitcher = !!document.querySelector('.season-row, .season-btn, [data-season-value]');
  const storedSeason = localStorage.getItem('love_diary_season');
  window.showCatBubble('page', 100);
  await new Promise(r => setTimeout(r, 120));
  const noBubble = !document.getElementById('catBubble').classList.contains('show');
  const noCelebrate = !document.querySelector('#achCelebrateOverlay.show, #easterEggModal.show');
  return { seasonBefore, hasSwitcher, storedSeason, noBubble, noCelebrate };
})()`);
check('appearance fixed to original, switcher removed; popups stay disabled', v.seasonBefore === 'original' && !v.hasSwitcher && v.storedSeason === null && v.noBubble && v.noCelebrate, v);

const passed = results.filter(r => r.pass).length;
console.log(`\n${passed}/${results.length} checks passed`);
for (const r of results) console.log(`${r.pass ? 'PASS' : 'FAIL'}  ${r.name}${r.pass ? '' : '  ' + JSON.stringify(r.detail)}`);
writeFileSync(path.join(outDir, 'verify-report.json'), JSON.stringify({ date: new Date().toISOString(), passed, total: results.length, results }, null, 2));
cdp.ws.close(); chrome.kill();
process.exit(passed === results.length ? 0 : 1);
