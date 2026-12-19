#!/usr/bin/env node
/**
 * Functional + visual verification for The Little Holiday Post (real Chrome via CDP).
 *
 * Usage: node tools/holiday_post_test.mjs [outDir] [baseUrl]
 * Default outDir: docs/holiday-post/screenshots
 *
 * Firestore / Cloudinary network calls are blocked so the test runs offline and
 * never writes to the couple's real database. The offline path (per-recipient
 * localStorage backup) is therefore the live persistence path under test; the
 * Firestore adapter's online path is the same read/merge logic with server
 * snapshots and a single issue transaction.
 */
import { spawn } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { setTimeout as sleep } from 'node:timers/promises';
import path from 'node:path';

const outDir = process.argv[2] || 'docs/holiday-post/screenshots';
const base = process.argv[3] || 'http://127.0.0.1:8000/index.html';
mkdirSync(outDir, { recursive: true });

const CHROME = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const BLOCKED = ['*firestore.googleapis.com*', '*firebaseio.com*', '*cloudinary.com*'];
const KNOWN_LOG = [/@firebase\/firestore/, /Could not reach Cloud Firestore/, /WebChannelConnection/, /\[HolidayPost\]/, /Failed to load resource/];

const checks = [];
function check(name, cond, detail) {
  const ok = !!cond;
  checks.push({ name, ok, detail: ok ? undefined : detail });
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${ok ? '' : '  ' + JSON.stringify(detail)}`);
}
function section(title) { console.log('\n— ' + title + ' —'); }

class Session {
  constructor(port) {
    this.port = port;
    this.id = 0;
    this.pending = new Map();
    this.handlers = new Map();
    this.logs = [];
    this.exceptions = [];
    this.chrome = null;
    this.ws = null;
  }
  async launch() {
    this.profile = `/tmp/hp-test-chrome-${this.port}-${Date.now()}`;
    this.chrome = spawn(CHROME, [
      '--headless=new', `--remote-debugging-port=${this.port}`, `--user-data-dir=${this.profile}`,
      '--no-first-run', '--no-default-browser-check', '--disable-gpu', '--hide-scrollbars',
      '--force-color-profile=srgb', '--autoplay-policy=user-gesture-required', '--mute-audio', 'about:blank'
    ], { stdio: 'ignore' });
    let version = null;
    for (let i = 0; i < 90 && !version; i++) {
      try { const r = await fetch(`http://127.0.0.1:${this.port}/json/version`); if (r.ok) version = await r.json(); } catch (e) {}
      if (!version) await sleep(150);
    }
    if (!version) throw new Error('Chrome CDP did not start');
    const target = await (await fetch(`http://127.0.0.1:${this.port}/json/new?about:blank`, { method: 'PUT' })).json();
    this.ws = new WebSocket(target.webSocketDebuggerUrl);
    await new Promise((res, rej) => { this.ws.onopen = res; this.ws.onerror = rej; });
    this.ws.onmessage = (ev) => {
      const m = JSON.parse(ev.data);
      if (m.id && this.pending.has(m.id)) {
        const { res, rej } = this.pending.get(m.id); this.pending.delete(m.id);
        m.error ? rej(new Error(JSON.stringify(m.error))) : res(m.result);
      } else if (m.method) {
        (this.handlers.get(m.method) || []).forEach(fn => fn(m.params));
      }
    };
    this.on('Runtime.consoleAPICalled', (p) => {
      if (p.type === 'error' || p.type === 'warning') {
        this.logs.push(p.type + ': ' + p.args.map(a => a.value || a.description || '').join(' ').slice(0, 320));
      }
    });
    this.on('Runtime.exceptionThrown', (p) => {
      this.exceptions.push((p.exceptionDetails.text || '') + ' ' + (p.exceptionDetails.exception?.description || '').slice(0, 500));
    });
    await this.send('Page.enable'); await this.send('Runtime.enable');
    await this.send('Network.enable'); await this.send('Log.enable');
    await this.send('Network.setBlockedURLs', { urls: BLOCKED });
    this.send('Network.setCacheDisabled', { cacheDisabled: true }).catch(() => {});
    await this.send('Page.bringToFront');
    await this.send('Emulation.setFocusEmulationEnabled', { enabled: true }).catch(() => {});
  }
  send(method, params = {}) {
    const id = ++this.id;
    return new Promise((res, rej) => {
      this.pending.set(id, { res, rej });
      this.ws.send(JSON.stringify({ id, method, params }));
    });
  }
  on(method, fn) { if (!this.handlers.has(method)) this.handlers.set(method, []); this.handlers.get(method).push(fn); }
  once(method) { return new Promise(res => { const fn = (p) => { this.handlers.set(method, (this.handlers.get(method) || []).filter(f => f !== fn)); res(p); }; this.on(method, fn); }); }
  async eval(expression) {
    const r = await this.send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
    if (r.exceptionDetails) throw new Error(r.exceptionDetails.text + ' ' + (r.exceptionDetails.exception?.description || ''));
    return r.result.value;
  }
  async waitFor(expr, timeout = 6000, step = 80) {
    const start = Date.now();
    while (Date.now() - start < timeout) {
      try { if (await this.eval(expr)) return true; } catch (e) {}
      await sleep(step);
    }
    return false;
  }
  async viewport(width, height, mobile = false, dpr = 1) {
    await this.send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: mobile ? dpr : 1, mobile });
    await this.send('Emulation.setTouchEmulationEnabled', { enabled: !!mobile });
  }
  async goto(url = base) {
    await this.send('Page.navigate', { url });
    await this.send('Page.bringToFront');
    await this.once('Page.loadEventFired');
    await this.waitFor(`!!(window.HolidayPost && window.LoveDiaryCloud && window.WinterRibbon && window.TouCarols)`, 15000);
    await sleep(250);
  }
  async shot(file, fullPage = false) {
    const params = { format: 'png' };
    if (fullPage) {
      const m = await this.send('Page.getLayoutMetrics');
      const cs = m.cssContentSize;
      params.clip = { x: 0, y: 0, width: Math.ceil(cs.width), height: Math.ceil(cs.height), scale: 1 };
      params.captureBeyondViewport = true;
    }
    const r = await this.send('Page.captureScreenshot', params);
    writeFileSync(path.join(outDir, file), Buffer.from(r.data, 'base64'));
  }
  async press(key, opts = {}) {
    const map = { Enter: { code: 'Enter', vk: 13, text: '\r' }, Escape: { code: 'Escape', vk: 27, text: '' }, Tab: { code: 'Tab', vk: 9, text: '' } };
    const k = map[key] || { code: key, vk: opts.vk || 0, text: '' };
    await this.send('Input.dispatchKeyEvent', { type: 'rawKeyDown', key, code: k.code, windowsVirtualKeyCode: k.vk, nativeVirtualKeyCode: k.vk, modifiers: opts.shift ? 8 : 0 });
    if (k.text) await this.send('Input.dispatchKeyEvent', { type: 'char', key, text: k.text, modifiers: opts.shift ? 8 : 0 });
    await this.send('Input.dispatchKeyEvent', { type: 'keyUp', key, code: k.code, windowsVirtualKeyCode: k.vk, nativeVirtualKeyCode: k.vk, modifiers: opts.shift ? 8 : 0 });
  }
  async close() { try { this.ws.close(); } catch (e) {} try { this.chrome.kill(); } catch (e) {} }
}

async function click(s, selector) {
  return s.eval(`(() => { const el = document.querySelector(${JSON.stringify(selector)}); if (!el) return false; el.click(); return true; })()`);
}
async function clickText(s, selector, text) {
  return s.eval(`(() => { const el = Array.from(document.querySelectorAll(${JSON.stringify(selector)})).find(e => (e.textContent||'').includes(${JSON.stringify(text)})); if (!el) return false; el.click(); return true; })()`);
}
async function clickAt(s, x, y) {
  await mouseEvent(s, 'mouseMoved', x, y);
  await mouseEvent(s, 'mousePressed', x, y, 1);
  await mouseEvent(s, 'mouseReleased', x, y, 0);
}
async function realClick(s, selector, opts = {}) {
  const ok = await s.eval(`(() => { const el = document.querySelector(${JSON.stringify(selector)}); if (!el) return false; el.scrollIntoView({ block: 'center', inline: 'nearest', behavior: 'instant' }); return true; })()`);
  if (!ok) return false;
  await sleep(80);
  const p = await s.eval(`(() => { const el = document.querySelector(${JSON.stringify(selector)}); if (!el) return null; const r = el.getBoundingClientRect(); if (!r.width || !r.height) return null; return { x: r.left + r.width / 2, y: ${opts.bottom ? 'r.bottom - 8' : 'r.top + r.height / 2'} }; })()`);
  if (!p) return false;
  await clickAt(s, p.x, p.y, opts);
  return true;
}
async function touchTap(s, selector, opts = {}) {
  const ok = await s.eval(`(() => { const el = document.querySelector(${JSON.stringify(selector)}); if (!el) return false; el.scrollIntoView({ block: 'center', inline: 'nearest', behavior: 'instant' }); return true; })()`);
  if (!ok) return false;
  await sleep(80);
  const p = await s.eval(`(() => { const el = document.querySelector(${JSON.stringify(selector)}); if (!el) return null; const r = el.getBoundingClientRect(); if (!r.width || !r.height) return null; return { x: r.left + r.width / 2, y: ${opts.bottom ? 'r.bottom - 8' : 'r.top + r.height / 2'} }; })()`);
  if (!p) return false;
  await s.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: p.x, y: p.y, id: 1, radiusX: 8, radiusY: 8, force: 1 }] });
  await sleep(60);
  await s.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  return true;
}
async function login(s, id, pw) {
  const ok = await s.eval(`(() => { window.selectLoginIdentity(${JSON.stringify(id)}); document.getElementById('loginPwInput').value=${JSON.stringify(pw)}; window.submitLogin(); return true; })()`);
  await s.waitFor(`window._currentIdentity && window._currentIdentity.id === ${JSON.stringify(id)}`, 5000);
  await sleep(450);
  return ok;
}
const sampleDataScript = String.raw`
(() => {
  const mk = (label, c1, c2) => 'data:image/svg+xml;utf8,' + encodeURIComponent(
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 420 300"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop stop-color="' + c1 + '"/><stop offset="1" stop-color="' + c2 + '"/></linearGradient></defs><rect width="420" height="300" fill="url(#g)"/><circle cx="318" cy="76" r="46" fill="rgba(255,255,255,.28)"/><path d="M0 232 Q120 172 240 226 T420 200 V300 H0Z" fill="rgba(20,39,31,.32)"/><text x="24" y="48" font-family="Georgia" font-size="26" fill="rgba(255,255,255,.82)">' + label + '</text></svg>');
  window.photosData = [
    { id: 'p1', src: mk('Suzhou', '#d8a56f', '#7d4c45'), caption: '互相的礼物 · 苏州的晚风', date: '2025.11.02', location: '苏州', note: '沿着河边慢慢走，风里有一点桂花味。', timestamp: 1762000000000, author: 'her' },
    { id: 'p2', src: mk('First snow', '#9db7a8', '#2f4c3d'), caption: '第一场雪', date: '2025.12.18', location: '南京', note: '', timestamp: 1762100000000, author: 'his' },
    { id: 'p3', src: mk('Birthday', '#d9b0b8', '#8b3440'), caption: '生日的蜡烛', date: '2026.01.09', location: '上海', note: '', timestamp: 1762200000000, author: 'her' },
    { id: 'p4', src: mk('By the sea', '#b7c3d6', '#3b516b'), caption: '互相的礼物 · 海边的星期六', date: '2026.05.20', location: '青岛', note: '', timestamp: 1762300000000, author: 'his' }
  ];
  window.appData.wishes = [
    { id: 'w1', text: '一起去看一次真正的极光', completed: false, author: 'her', createdAt: 1 },
    { id: 'w2', text: '把阳台种满薄荷和迷迭香', completed: true, author: 'his', createdAt: 2 },
    { id: 'w3', text: '学会做对方最喜欢的那道菜', completed: false, author: 'his', createdAt: 3 },
    { id: 'w4', text: '去一次冬天的北海道', completed: false, author: 'her', createdAt: 4 },
    { id: 'w5', text: '养一只橘色的小猫', completed: true, author: 'her', createdAt: 5 },
    { id: 'w6', text: '一起跑完一场半程马拉松', completed: false, author: 'his', createdAt: 6 },
    { id: 'w7', text: '拍一组十周年纪念照', completed: false, author: 'her', createdAt: 7 }
  ];
  window.appData.messages = [
    { id: 'm1', author: 'her', text: '今天路过花店，看到一束很像你的洋桔梗，就买回来了。', remark: '给羊羊金', color: '#f3d9a4', date: '2026/12/15', createdAt: 1765800000000 },
    { id: 'm2', author: 'his', text: '冰箱里的布丁我偷吃了一口，剩下的都留给你。', remark: '', color: '#f3d9a4', date: '2026/12/12', createdAt: 1765500000000 }
  ];
  window.milkteaData = [
    { id: 't1', name: '芋泥波波奶茶', sweet: '半糖', ice: '热饮', taste: '绵密、Q弹', star: 5, date: '2026.12.10', author: 'her', note: '很暖' },
    { id: 't2', name: '桂花酒酿奶绿', sweet: '少糖', ice: '温饮', taste: '清爽', star: 4, date: '2026.12.08', author: 'his', note: '' },
    { id: 't3', name: '黑糖珍珠鲜奶', sweet: '七分糖', ice: '少冰', taste: '香浓', star: 5, date: '2026.12.02', author: 'her', note: '' },
    { id: 't4', name: '茉莉奶白', sweet: '无糖', ice: '去冰', taste: '清甜', star: 4, date: '2026.11.28', author: 'his', note: '' },
    { id: 't5', name: '抹茶拿铁', sweet: '少糖', ice: '热饮', taste: '微苦', star: 5, date: '2026.11.22', author: 'her', note: '' }
  ];
  window.loadWishes(); window.loadMilkTea();
  return true;
})()`;


// In-page fake Firestore adapter used only in the cloud-adapter simulation below.
// It implements the exact surface holiday-post.js consumes (doc/collection/onSnapshot/setDoc/runTransaction),
// and keeps its tiny store in sessionStorage so it survives a page reload.
const mockCloudSource = String.raw`
window.__installMockCloud = function () {
  const KEY = '__hp_mock_cloud_store_v1';
  const load = () => { try { return JSON.parse(sessionStorage.getItem(KEY) || '{"stamps":{},"coupon":null}'); } catch (e) { return { stamps: {}, coupon: null }; } };
  const listeners = { stamps: new Set(), coupon: new Set() };
  window.__mockCloud = load();
  const persist = () => { try { sessionStorage.setItem(KEY, JSON.stringify(window.__mockCloud)); } catch (e) {} };
  const stampsSnap = () => ({ metadata: { fromCache: false }, docs: Object.entries(window.__mockCloud.stamps).map(([id, v]) => ({ id, data: () => Object.assign({}, v) })) });
  const couponSnap = () => ({ metadata: { fromCache: false }, exists: () => !!window.__mockCloud.coupon, data: () => window.__mockCloud.coupon ? Object.assign({}, window.__mockCloud.coupon) : undefined });
  const notify = (type) => setTimeout(() => {
    if (type === 'stamps') { for (const fn of Array.from(listeners.stamps)) { try { fn(stampsSnap()); } catch (e) {} } }
    else { for (const fn of Array.from(listeners.coupon)) { try { fn(couponSnap()); } catch (e) {} } }
  }, 10);
  window.__mockNotify = (type) => { persist(); notify(type); };
  return {
    db: { mock: true },
    doc(db, ...parts) { return { kind: 'doc', path: parts.join('/') }; },
    collection(db, ...parts) { return { kind: 'col', path: parts.join('/') }; },
    onSnapshot(ref, next) {
      const type = ref.kind === 'col' ? 'stamps' : 'coupon';
      listeners[type].add(next);
      setTimeout(() => { try { next(type === 'stamps' ? stampsSnap() : couponSnap()); } catch (e) {} }, 5);
      return () => listeners[type].delete(next);
    },
    setDoc(ref, data) {
      if (ref.path.indexOf('/coupons/') !== -1) {
        window.__mockCloud.coupon = Object.assign({}, window.__mockCloud.coupon || {}, data);
        persist(); notify('coupon');
        return Promise.resolve();
      }
      const id = ref.path.split('/').pop();
      window.__mockCloud.stamps[id] = Object.assign({}, window.__mockCloud.stamps[id] || {}, data);
      persist(); notify('stamps');
      return Promise.resolve();
    },
    runTransaction(db, fn) {
      const tx = {
        get: async () => ({ exists: () => !!window.__mockCloud.coupon, data: () => window.__mockCloud.coupon ? Object.assign({}, window.__mockCloud.coupon) : undefined }),
        set: (ref, data) => { window.__mockCloud.coupon = JSON.parse(JSON.stringify(data)); }
      };
      return Promise.resolve(fn(tx)).then((res) => { persist(); notify('coupon'); return res; });
    }
  };
};
`;

const fitCheckScript = (faceSel) => `(() => {
  const face = document.querySelector(${JSON.stringify(faceSel)});
  if (!face) return { bad: [{ reason: 'no face' }], rect: null };
  const fr = face.getBoundingClientRect();
  const bad = [];
  face.querySelectorAll('*').forEach(el => {
    if (el.children.length) return;
    if (el.closest('.hp-cert__sprig, .hp-cert__gift-sprig, .hp-postmark, .hp-cert__seal, .hp-cert__spine, .hp-scratch__glint, .hp-scratch__spark, .hp-scratch__crumb, .hp-scratch__dust, .hp-scratch__foil, .hp-sr')) return;
    const cs = getComputedStyle(el);
    if (cs.display === 'none' || cs.visibility === 'hidden') return;
    const r = el.getBoundingClientRect();
    if (r.width < 0.5 || r.height < 0.5) return;
    if (r.left < fr.left - 1.5 || r.right > fr.right + 1.5 || r.top < fr.top - 1.5 || r.bottom > fr.bottom + 1.5) {
      bad.push({ cls: String(el.className.baseVal || el.className), text: (el.textContent || '').trim().slice(0, 22), r: [r.left, r.top, r.right, r.bottom].map(Math.round), f: [fr.left, fr.top, fr.right, fr.bottom].map(Math.round) });
    }
  });
  return { bad: bad.slice(0, 12), rect: [fr.left, fr.top, fr.width, fr.height].map(Math.round) };
})()`;

const overflowScript = `({
  doc: document.documentElement.scrollWidth - window.innerWidth,
  body: document.body.scrollWidth - window.innerWidth,
  vp: (() => { const v = document.getElementById('hpViewport'); return v ? v.scrollWidth - v.clientWidth : 0; })()
})`;


// ---- scratch-off helpers (real pointer / touch input through CDP) ----
async function mouseEvent(s, type, x, y, buttons = 0) {
  await s.send('Input.dispatchMouseEvent', {
    type, x, y,
    button: (type === 'mouseMoved' && !buttons) ? 'none' : 'left',
    buttons, clickCount: type === 'mouseMoved' ? 0 : 1
  });
}
function scratchGesturePoints(rect, rows) {
  const pts = [];
  rows.forEach((fy, idx) => {
    const xs = idx % 2 === 0 ? [0.08, 0.3, 0.52, 0.74, 0.92] : [0.92, 0.74, 0.52, 0.3, 0.08];
    xs.forEach((fx, k) => {
      pts.push({ x: rect.x + rect.w * fx, y: rect.y + rect.h * fy + Math.sin((idx + 1) * (k + 1) * 1.1) * 3 });
    });
  });
  return pts;
}
async function scratchRect(s) {
  return s.eval(`(() => { const c = document.querySelector('#hpScratch .hp-scratch__foil'); if (!c) return null; const r = c.getBoundingClientRect(); return { x: r.left, y: r.top, w: r.width, h: r.height }; })()`);
}
async function scratchByMouse(s, rect, rows, opts = {}) {
  const pts = scratchGesturePoints(rect, rows);
  await mouseEvent(s, 'mouseMoved', pts[0].x, pts[0].y);
  await mouseEvent(s, 'mousePressed', pts[0].x, pts[0].y, 1);
  for (const p of pts) { await mouseEvent(s, 'mouseMoved', p.x, p.y, 1); await sleep(opts.step || 9); }
  const last = pts[pts.length - 1];
  await mouseEvent(s, 'mouseReleased', last.x, last.y, 0);
  await sleep(opts.settle || 130);
}
async function scratchByTouch(s, rect, rows, opts = {}) {
  const pts = scratchGesturePoints(rect, rows);
  await s.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: pts[0].x, y: pts[0].y, id: 1, radiusX: 8, radiusY: 8, force: 1 }] });
  for (const p of pts) {
    await s.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: p.x, y: p.y, id: 1, radiusX: 8, radiusY: 8, force: 1 }] });
    await sleep(opts.step || 12);
  }
  const last = pts[pts.length - 1];
  await s.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await sleep(opts.settle || 160);
}
async function foilClearFraction(s) {
  return s.eval(`(() => {
    const c = document.querySelector('#hpScratch .hp-scratch__foil'); if (!c) return -1;
    const g = c.getContext('2d'); const d = g.getImageData(0, 0, c.width, c.height).data;
    const step = Math.max(4, Math.round(c.width / 90)); let total = 0, clear = 0;
    for (let y = step; y < c.height - step; y += step) for (let x = step; x < c.width - step; x += step) { total++; if (d[(y * c.width + x) * 4 + 3] < 72) clear++; }
    return total ? clear / total : -1;
  })()`);
}

const DESK = { port: 9361 };
const MOB = { port: 9362 };
const CLOUD = { port: 9363 };
let desktop, mobile, cloudSim;
let referenceAfterReload = '';

try {
  // =========================================================================
  // DESKTOP PASS — recipient (her), full collection → passport → letter → certificate
  // =========================================================================
  section('Desktop: login & helper state');
  desktop = new Session(DESK.port);
  await desktop.launch();
  await desktop.viewport(1440, 900, false);
  await desktop.goto();
  const pre = await desktop.eval(`({ cfg: !!window.HOLIDAY_GIFT_CONFIG, hp: !!window.HolidayPost, overlay: !!document.getElementById('hpOverlay'), navHidden: document.getElementById('hpNavEntry').hidden })`);
  check('module, config and overlay root are present', pre.cfg && pre.hp && pre.overlay);
  check('nav entry is hidden before the recipient logs in', pre.navHidden === true);
  check('first identity state is null before login', (await desktop.eval(`window._currentIdentity === null || window._currentIdentity === undefined`)));

  await login(desktop, 'her', '0927521');
  const logged = await desktop.waitFor(`!document.getElementById('hpNavEntry').hidden`, 4000);
  check('logging in as the recipient reveals the quiet nav entry', logged);
  const nav0 = await desktop.eval(`({ label: document.querySelector('#hpNavEntry .hp-nav-label').textContent, countHidden: document.querySelector('#hpNavCount').hidden, hasReady: document.getElementById('hpNavEntry').classList.contains('is-ready'), footprint: document.getElementById('hpNavEntry').getBoundingClientRect().width })`);
  check('nav entry starts as 节日邮局 without a large task badge', nav0.label === '节日邮局' && nav0.countHidden === true && !nav0.hasReady, nav0);
  await desktop.waitFor(`HolidayPost.getSnapshot().sync !== 'connecting'`, 6000);
  const sync0 = await desktop.eval(`HolidayPost.getSnapshot().sync`);
  check('blocked Firestore falls back to per-device persistence', sync0 === 'local', sync0);
  check('snapshot starts with zero seals and no coupon', (await desktop.eval(`(() => { const s = HolidayPost.getSnapshot(); return Object.keys(s.stamps).length === 0 && s.coupon === null; })()`)));

  section('Desktop: empty passport (0 / 5) + keyboard open/close');
  await desktop.eval(`document.getElementById('hpNavEntry').focus()`);
  await desktop.press('Enter');
  await desktop.waitFor(`HolidayPost.getSnapshot().overlay.open === true`, 2000);
  await sleep(500);
  const pass0 = await desktop.eval(`({
    open: HolidayPost.getSnapshot().overlay.open, stage: HolidayPost.getSnapshot().overlay.stage,
    heading: document.getElementById('hpPassportTitle')?.textContent,
    eyebrow: document.querySelector('.hp-passport__masthead .hp-eyebrow')?.textContent,
    hasSub: !!document.querySelector('.hp-passport__sub'),
    slots: document.querySelectorAll('#hpPassport .hp-slot').length,
    collected: document.querySelectorAll('#hpPassport .hp-slot.is-collected').length,
    emptyNames: document.querySelectorAll('#hpPassport .hp-slot:not(.is-collected) .hp-slot__name').length,
    slotNos: Array.from(document.querySelectorAll('#hpPassport .hp-slot__no')).map(e => e.textContent),
    ghosts: document.querySelectorAll('#hpPassport .hp-slot__ghost').length,
    progress: document.querySelector('.hp-star-count')?.textContent,
    starEn: document.querySelector('.hp-star-en')?.textContent,
    chartTitle: document.querySelector('.hp-chart-title')?.textContent,
    goBtn: !!document.getElementById('hpGoPostOffice'),
    completeLine: !!document.querySelector('.hp-complete-line'),
    syncLabel: document.getElementById('hpSyncNote')?.textContent,
    syncTitle: document.getElementById('hpSyncNote')?.getAttribute('title'),
    syncAria: document.getElementById('hpSyncNote')?.getAttribute('aria-label'),
    running: !!document.querySelector('#hpPassport .hp-page__running'),
    chartStatus: !!document.getElementById('hpChartStatus'),
    active: document.activeElement?.id
  })`);
  check('nav keyboard Enter opens the passport', pass0.open && pass0.stage === 'passport', pass0);
  check('passport shows 节日邮册, THE LITTLE HOLIDAY POST and 冬日星图 without the old subtitle', pass0.heading === '节日邮册' && pass0.eyebrow === 'THE LITTLE HOLIDAY POST' && !pass0.hasSub && pass0.starEn === 'THE WINTER STAR' && pass0.chartTitle === '冬日星图', pass0);
  check('empty passport shows five embossed slots numbered 01–05 only', pass0.slots === 5 && pass0.collected === 0 && pass0.emptyNames === 0 && pass0.ghosts === 5 && pass0.slotNos.join(' ') === '01 02 03 04 05' && !pass0.running && !pass0.chartStatus, pass0);
  check('empty passport progress reads 0 / 5 and withholds the post office button', pass0.progress === '0 / 5' && pass0.goBtn === false && pass0.completeLine === false, pass0);
  check('offline sync is shown as a small corner badge 本机保存 with details only in title/aria', pass0.syncLabel === '本机保存' && /本机/.test(pass0.syncTitle || '') && /同步状态：本机保存/.test(pass0.syncAria || ''), pass0);
  check('printing is never possible before the certificate exists', (await click(desktop, '#hpPrintBtn')) === false);
  await desktop.shot('desktop-01-passport-0of5.png');

  // focus trap sanity
  await desktop.eval(`document.getElementById('hpClose').focus()`);
  for (let i = 0; i < 8; i++) await desktop.press('Tab');
  check('Tab stays trapped inside the open dialog', await desktop.eval(`!!document.activeElement.closest('#hpOverlay')`));
  await desktop.press('Escape');
  await desktop.waitFor(`HolidayPost.getSnapshot().overlay.open === false`, 1500);
  await desktop.waitFor(`document.getElementById('hpOverlay').hidden === true`, 1500);
  await sleep(420);
  const afterEsc = await desktop.eval(`({ hidden: document.getElementById('hpOverlay').hidden, focus: document.activeElement?.id, locked: document.documentElement.classList.contains('hp-lock') })`);
  check('Escape closes the passport, unlocks scroll and returns focus to the nav entry', afterEsc.hidden && afterEsc.focus === 'hpNavEntry' && !afterEsc.locked, afterEsc);

  await desktop.eval(sampleDataScript);
  await sleep(300);
  const originals = await desktop.eval(`({
    wishes: JSON.stringify(window.appData.wishes), milktea: JSON.stringify(window.milkteaData),
    achs: JSON.stringify(window.appData.achievements.map(a => [a.title, !!a.completed])),
    photos: JSON.stringify(window.photosData)
  })`);
  const originalCounts = await desktop.eval(`({
    wishes: window.appData.wishes.length, bloom: window.appData.wishes.filter(w => w.completed).length,
    milktea: window.milkteaData.length, starSum: window.milkteaData.reduce((s,t) => s + (Number(t.star)||0), 0),
    achLen: window.appData.achievements.length, achDone: window.appData.achievements.filter(a => a.completed).length
  })`);

  section('Desktop: Memory — flip the earliest “互相的礼物” photo and collect on its back');
  await desktop.eval(`window.showPage('photos')`);
  await sleep(1400);
  await desktop.eval(`window.openPhotoModal(1)`);
  await sleep(450);
  const memPlain = await desktop.eval(`({ eligible: document.getElementById('hpPhotoStage').classList.contains('hp-photo-memory'), flipVisible: document.getElementById('hpPhotoFlip').getBoundingClientRect().width > 1, backHidden: document.getElementById('hpPhotoBack').hidden, sealShown: (() => { const b = document.querySelector('#hpPhotoMount .hp-seal'); return !!(b && b.getBoundingClientRect().width > 1); })() })`);
  check('an ordinary photo has no corner flip and no Memory seal', !memPlain.eligible && !memPlain.flipVisible && memPlain.backHidden && !memPlain.sealShown, memPlain);
  await desktop.eval(`window.closePhotoModal()`); await sleep(300);
  await desktop.eval(`window.openPhotoModal(3)`);
  await sleep(450);
  const memLater = await desktop.eval(`({ eligible: document.getElementById('hpPhotoStage').classList.contains('hp-photo-memory'), flipVisible: document.getElementById('hpPhotoFlip').getBoundingClientRect().width > 1, backHidden: document.getElementById('hpPhotoBack').hidden })`);
  check('when two photos share the title only the earliest one is interactive', !memLater.eligible && !memLater.flipVisible && memLater.backHidden, memLater);
  await desktop.eval(`window.closePhotoModal()`); await sleep(300);

  await desktop.eval(`window.openPhotoModal(0)`);
  await sleep(650);
  const memFront = await desktop.eval(`(() => {
    const fl = document.getElementById('hpPhotoFlip'); const fr = fl.getBoundingClientRect(); const st = document.getElementById('hpPhotoStage').getBoundingClientRect();
    return {
      eligible: document.getElementById('hpPhotoStage').classList.contains('hp-photo-memory'),
      flipVisible: fr.width > 1 && fr.height > 1 && !fl.hidden,
      cornerVisible: getComputedStyle(fl.querySelector('.hp-corner')).display !== 'none',
      cornerInLowerRight: fr.left > st.left + st.width * 0.5 && fr.top > st.top + st.height * 0.5,
      flipLabel: fl.getAttribute('aria-label'),
      backHidden: document.getElementById('hpPhotoBack').hidden,
      sealShown: (() => { const b = document.querySelector('#hpPhotoMount .hp-seal'); return !!(b && b.getBoundingClientRect().width > 1); })(),
      title: document.getElementById('pmTitle').textContent, note: document.getElementById('pmNote').textContent,
      modalOpen: document.getElementById('photoModal').classList.contains('show')
    };
  })()`);
  check('opening the earliest “互相的礼物” photo tucks a curled corner at the lower right; no seal is exposed yet', memFront.eligible && memFront.flipVisible && memFront.cornerVisible && memFront.cornerInLowerRight && memFront.flipLabel === '翻到照片背面' && memFront.backHidden && !memFront.sealShown && memFront.modalOpen, memFront);
  await desktop.shot('desktop-02-memory-corner.png');

  // real mouse click on the curled corner flips only the photo
  const cornerOk = await realClick(desktop, '#hpPhotoFlip'); await sleep(650);
  const memBack = await desktop.eval(`(() => {
    const st = document.getElementById('hpPhotoStage'); const sr = st.getBoundingClientRect();
    const b = document.querySelector('#hpPhotoMount .hp-seal'); const br = b ? b.getBoundingClientRect() : null;
    return {
      flipped: st.classList.contains('is-flipped'), backHidden: document.getElementById('hpPhotoBack').hidden,
      flipHidden: document.getElementById('hpPhotoFlip').hidden, flipVisible: document.getElementById('hpPhotoFlip').getBoundingClientRect().width > 1,
      sealLabel: b && b.getAttribute('aria-label'), sealText: b ? b.innerText.replace(/\s+/g, ' ').trim() : null,
      sealVisible: !!br && br.width > 1 && br.height > 1,
      sealInsidePhoto: !!br && br.left >= sr.left - 1 && br.right <= sr.right + 1 && br.top >= sr.top - 1 && br.bottom <= sr.bottom + 1,
      title: document.getElementById('pmTitle').textContent, note: document.getElementById('pmNote').textContent,
      rightVisible: getComputedStyle(document.querySelector('.pm-right')).display !== 'none',
      overlayOpen: HolidayPost.getSnapshot().overlay.open
    };
  })()`);
  check('clicking the photo corner flips only the photo itself; the right-hand info stays put', cornerOk && memBack.flipped && !memBack.backHidden && memBack.flipHidden && !memBack.flipVisible && memBack.title === memFront.title && memBack.note === memFront.note && memBack.rightVisible && !memBack.overlayOpen, memBack);
  check('the photo back carries only the bare A Little Memory seal as a collect button', memBack.sealVisible && memBack.sealInsidePhoto && memBack.sealLabel === '收集记忆邮戳' && memBack.sealText === '', memBack);
  await desktop.shot('desktop-03-memory-back.png');

  // keyboard activation on the bare seal
  await desktop.eval(`document.querySelector('#hpPhotoMount .hp-seal').focus()`);
  await desktop.press('Enter');
  await desktop.waitFor(`HolidayPost.getSnapshot().stamps.memory > 0`, 1500);
  await sleep(230);
  await desktop.shot('desktop-04-memory-stamping.png');
  const memMid = await desktop.eval(`({ open: HolidayPost.getSnapshot().overlay.open, navCount: document.getElementById('hpNavCount').textContent, navHidden: document.getElementById('hpNavCount').hidden, stamping: document.querySelector('#hpPhotoMount .hp-seal')?.classList.contains('is-stamping'), photoModal: document.getElementById('photoModal').classList.contains('show'), flipped: document.getElementById('hpPhotoStage').classList.contains('is-flipped') })`);
  check('the seal counts only after an explicit Enter press; no overlay, jump or unflip interrupts', /^1 \/ 5$/.test(memMid.navCount) && !memMid.navHidden && memMid.open === false && memMid.photoModal === true && memMid.flipped === true, memMid);
  await sleep(750);
  const memAfter = await desktop.eval(`(() => { const b = document.querySelector('#hpPhotoMount .hp-seal'); return { cls: b.className, text: b.innerText.replace(/\s+/g, ' ').trim(), ariaDisabled: b.getAttribute('aria-disabled'), ariaLabel: b.getAttribute('aria-label'), photoTitle: document.getElementById('pmTitle').textContent }; })()`);
  check('Memory seal settles as collected, disabled and text-free', /is-collected/.test(memAfter.cls) && memAfter.text === '' && memAfter.ariaDisabled === 'true' && memAfter.ariaLabel === '记忆邮戳已收集', memAfter);
  const stampValue = await desktop.eval(`HolidayPost.getSnapshot().stamps.memory`);
  await click(desktop, '#hpPhotoMount .hp-seal');
  await sleep(200);
  check('clicking an already collected seal never adds a second count', (await desktop.eval(`HolidayPost.getSnapshot().stamps.memory`)) === stampValue && (await desktop.eval(`document.getElementById('hpNavCount').textContent`)) === '1 / 5');
  await click(desktop, '#hpPhotoFlipBack'); await sleep(600);
  const memBackToFront = await desktop.eval(`({ flipped: document.getElementById('hpPhotoStage').classList.contains('is-flipped'), backHidden: document.getElementById('hpPhotoBack').hidden, flipVisible: !document.getElementById('hpPhotoFlip').hidden, title: document.getElementById('pmTitle').textContent, sealCollected: document.querySelector('#hpPhotoMount .hp-seal')?.classList.contains('is-collected') })`);
  check('flipping back returns the photo while keeping the stamp collected and the info untouched', !memBackToFront.flipped && memBackToFront.backHidden && memBackToFront.flipVisible && memBackToFront.title === memFront.title && memBackToFront.sealCollected, memBackToFront);
  await desktop.eval(`window.closePhotoModal()`);
  await sleep(350);

  section('Desktop: Wish — flip the conservatory paper tag to its back');
  await desktop.eval(`window.showPage('wishes')`);
  await sleep(1400);
  const wishTag = await desktop.eval(`(() => {
    const t = document.getElementById('hpWishFlip'); const tr = t.getBoundingClientRect(); const c = t.closest('.wish-cover-art').getBoundingClientRect();
    return { tagName: t.tagName, visible: tr.width > 1 && tr.height > 1 && !t.hidden, disabled: t.disabled, ariaLabel: t.getAttribute('aria-label'),
      cornerShown: getComputedStyle(t.querySelector('.hp-corner')).display !== 'none',
      insideCard: tr.left >= c.left - 1 && tr.right <= c.right + 1 && tr.bottom <= c.bottom + 1,
      backHidden: document.getElementById('hpWishBack').hidden,
      sealShown: (() => { const b = document.querySelector('#hpWishMount .hp-seal'); return !!(b && b.getBoundingClientRect().width > 1); })() };
  })()`);
  check('with existing wishes the cover label is an enabled paper tag with a curled edge; no seal is exposed yet', wishTag.tagName === 'BUTTON' && wishTag.visible && !wishTag.disabled && wishTag.ariaLabel === '翻看标签背面' && wishTag.cornerShown && wishTag.insideCard && wishTag.backHidden && !wishTag.sealShown, wishTag);
  await desktop.shot('desktop-05-wish-tag.png');
  const wishClickOk = await realClick(desktop, '#hpWishFlip'); await sleep(700);
  const wishBack = await desktop.eval(`(() => { const b = document.querySelector('#hpWishMount .hp-seal'); const r = b ? b.getBoundingClientRect() : null; const p = document.querySelector('.wish-cover-art').getBoundingClientRect(); return { backHidden: document.getElementById('hpWishBack').hidden, tagHidden: document.getElementById('hpWishFlip').hidden, sealLabel: b && b.getAttribute('aria-label'), sealShown: !!r && r.width > 1, sealInsideCard: !!r && r.left >= p.left - 1 && r.right <= p.right + 1 && r.bottom <= p.bottom + 1 }; })()`);
  check('clicking the paper tag flips it to a small back showing only the bare Wish seal', wishClickOk && !wishBack.backHidden && wishBack.tagHidden && wishBack.sealShown && wishBack.sealInsideCard && wishBack.sealLabel === '收集心愿邮戳', wishBack);
  await desktop.shot('desktop-06-wish-back.png');
  await click(desktop, '#hpWishMount .hp-seal');
  await desktop.waitFor(`HolidayPost.getSnapshot().stamps.wish > 0`, 1500);
  await sleep(850);
  check('Wish seal collects once and nav reads 2 / 5', (await desktop.eval(`document.getElementById('hpNavCount').textContent`)) === '2 / 5' && (await desktop.eval(`HolidayPost.getSnapshot().overlay.open`)) === false && (await desktop.eval(`document.querySelector('#hpWishMount .hp-seal').classList.contains('is-collected') && document.querySelector('#hpWishMount .hp-seal').getAttribute('aria-label') === '心愿邮戳已收集'`)));
  await click(desktop, '#hpWishFlipBack'); await sleep(550);
  check('the tag flips back to its label after collecting', await desktop.eval(`document.getElementById('hpWishBack').hidden && !document.getElementById('hpWishFlip').hidden && !document.getElementById('hpWishFlip').disabled`));
  // no wishes → the tag stays visible but disabled, and no seal exists
  await desktop.eval(`(() => { window.__savedWishes = window.appData.wishes; window.appData.wishes = []; window.loadWishes(); })()`);
  await sleep(220);
  const wishHidden = await desktop.eval(`(() => { const t = document.getElementById('hpWishFlip'); return { tagVisible: t.getBoundingClientRect().width > 1, disabled: t.disabled, cornerShown: getComputedStyle(t.querySelector('.hp-corner')).display !== 'none', backHidden: document.getElementById('hpWishBack').hidden, mountHidden: document.getElementById('hpWishMount').hidden, htmlLen: document.getElementById('hpWishMount').innerHTML.length }; })()`);
  check('with no existing wishes the label stops being interactive and the Wish seal stays quietly away', wishHidden.tagVisible && wishHidden.disabled && !wishHidden.cornerShown && wishHidden.backHidden && wishHidden.mountHidden && wishHidden.htmlLen === 0, wishHidden);
  await desktop.eval(`(() => { window.appData.wishes = window.__savedWishes; window.loadWishes(); })()`);
  await sleep(260);
  check('restoring wishes re-enables the tag and brings the collected seal back without recounting', await desktop.eval(`(() => { const t = document.getElementById('hpWishFlip'); const b = document.querySelector('#hpWishMount .hp-seal'); return !t.disabled && getComputedStyle(t.querySelector('.hp-corner')).display !== 'none' && !!b && b.classList.contains('is-collected') && document.getElementById('hpNavCount').textContent === '2 / 5'; })()`));
  check('wish records are byte-for-byte untouched', (await desktop.eval(`JSON.stringify(window.appData.wishes)`)) === originals.wishes);

  section('Desktop: Little Ritual — pull the coaster tucked under the tasting slip');
  await desktop.eval(`window.showPage('milktea')`);
  await sleep(1400);
  await desktop.eval(`window.openMtDetail(0)`);
  await sleep(800);
  const ritual0 = await desktop.eval(`(() => {
    const mount = document.getElementById('hpMilkTeaMount'); const m = document.querySelector('.mt-modal-box'); const c = mount.querySelector('.hp-coaster'); const cpr = mount.getBoundingClientRect(); const mr = m.getBoundingClientRect(); const pull = mount.querySelector('#hpCoasterPull');
    return { exists: !!c, inBox: mount.parentElement === m, inBody: !!mount.closest('.mt-modal-body'), out: c && c.classList.contains('is-out'),
      pullLabel: pull && pull.getAttribute('aria-label'), pullVisible: !!pull && pull.getBoundingClientRect().width > 1,
      arcVisible: Math.round(Math.max(0, cpr.bottom - mr.bottom)), total: document.getElementById('mtStatTotal').textContent, name: document.getElementById('mmName').textContent,
      stampWrapHidden: mount.querySelector('.hp-coaster__stamp').hidden,
      sealShown: (() => { const b = mount.querySelector('.hp-seal'); return !!(b && b.getBoundingClientRect().width > 1); })() };
  })()`);
  check('opening a milk-tea note shows a coaster arc pressed under the bottom edge of the slip', ritual0.exists && ritual0.inBox && !ritual0.inBody && !ritual0.out && ritual0.pullVisible && ritual0.pullLabel === '抽出杯垫' && ritual0.arcVisible > 4 && ritual0.arcVisible < 40 && ritual0.stampWrapHidden && !ritual0.sealShown && ritual0.name === '芋泥波波奶茶' && ritual0.total === String(originalCounts.milktea), ritual0);
  await desktop.shot('desktop-07-ritual-peek.png');
  const ritualClickOk = await realClick(desktop, '#hpCoasterPull', { bottom: true }); await sleep(750);
  const ritualPulled = await desktop.eval(`(() => {
    const mount = document.getElementById('hpMilkTeaMount'); const c = mount.querySelector('.hp-coaster'); const b = mount.querySelector('.hp-seal'); const r = b ? b.getBoundingClientRect() : null;
    return { out: c.classList.contains('is-out'), pullHidden: document.getElementById('hpCoasterPull').hidden, stampHidden: mount.querySelector('.hp-coaster__stamp').hidden,
      sealLabel: b && b.getAttribute('aria-label'), sealShown: !!r && r.width > 1 && r.height > 1,
      sealInViewport: !!r && r.left >= 0 && r.right <= innerWidth + 1 && r.top >= 0 && r.bottom <= innerHeight + 1,
      total: document.getElementById('mtStatTotal').textContent, name: document.getElementById('mmName').textContent };
  })()`);
  check('clicking the exposed arc pulls the coaster out with only the bare Ritual seal on its front', ritualClickOk && ritualPulled.out && ritualPulled.pullHidden && !ritualPulled.stampHidden && ritualPulled.sealShown && ritualPulled.sealInViewport && ritualPulled.sealLabel === '收集日常邮戳' && ritualPulled.name === '芋泥波波奶茶' && ritualPulled.total === String(originalCounts.milktea), ritualPulled);
  await desktop.shot('desktop-08-ritual-pulled.png');
  await click(desktop, '#hpMilkTeaMount .hp-seal');
  await desktop.waitFor(`HolidayPost.getSnapshot().stamps.ritual > 0`, 1500);
  await sleep(850);
  const ritualAfter = await desktop.eval(`({ count: document.getElementById('hpNavCount').textContent, modalOpen: document.getElementById('mtModal').classList.contains('show'), total: document.getElementById('mtStatTotal').textContent, avg: document.getElementById('mtStatAvgStar').textContent, milktea: JSON.stringify(window.milkteaData), sealCollected: document.querySelector('#hpMilkTeaMount .hp-seal').classList.contains('is-collected'), sealLabel: document.querySelector('#hpMilkTeaMount .hp-seal').getAttribute('aria-label') })`);
  check('Ritual seal collects once, nav reads 3 / 5, and the tasting note stays open and untouched', ritualAfter.count === '3 / 5' && ritualAfter.modalOpen && ritualAfter.total === String(originalCounts.milktea) && ritualAfter.milktea === originals.milktea && ritualAfter.sealCollected && ritualAfter.sealLabel === '日常邮戳已收集', { ...ritualAfter, milktea: undefined });
  await desktop.eval(`window.closeMtModal()`);
  await sleep(420);

  section('Desktop: passport at 3 / 5');
  await click(desktop, '#hpNavEntry');
  await desktop.waitFor(`HolidayPost.getSnapshot().overlay.open && HolidayPost.getSnapshot().overlay.stage === 'passport'`, 2000);
  await sleep(520);
  const pass3 = await desktop.eval(`({
    collectedNames: Array.from(document.querySelectorAll('#hpPassport .hp-slot.is-collected .hp-slot__name')).map(e => e.textContent),
    collectedNos: Array.from(document.querySelectorAll('#hpPassport .hp-slot.is-collected .hp-slot__no')).map(e => e.textContent),
    litEdges: document.querySelectorAll('.hp-chart__edge-lit.is-on').length,
    onNodes: document.querySelectorAll('.hp-chart__node.is-on').length,
    totalEdges: document.querySelectorAll('.hp-chart__edge-lit').length,
    progress: document.querySelector('.hp-star-count').textContent,
    goBtn: !!document.getElementById('hpGoPostOffice'),
    completeLine: !!document.querySelector('.hp-complete-line'),
    rightHasOldCopy: /Every line has found its place|Your little collection|Go to the little post office|Back to our little world/i.test(document.querySelector('.hp-page--right').textContent)
  })`);
  check('3 / 5 passport lists 01 记忆, 02 心愿, 03 日常 and lights three star lines', pass3.progress === '3 / 5' && pass3.collectedNos.join(',') === '01,02,03' && pass3.collectedNames.join('|') === '记忆|心愿|日常' && pass3.litEdges === 3 && pass3.onNodes === 3 && pass3.totalEdges === 5 && !pass3.rightHasOldCopy, pass3);
  check('3 / 5 passport does not offer the post office yet', pass3.goBtn === false && pass3.completeLine === false);
  await desktop.shot('desktop-09-passport-3of5.png');
  await click(desktop, '#hpClose');
  await desktop.waitFor(`HolidayPost.getSnapshot().overlay.open === false`, 1500);
  await sleep(350);

  section('Desktop: Keepsake — pull the perforated edge from behind the atlas frame');
  await desktop.eval(`window.showPage('achievements')`);
  await sleep(1500);
  const keep0 = await desktop.eval(`(() => {
    const mount = document.getElementById('hpKeepsakeMount'); const pull = mount.querySelector('.hp-peek__pull'); const art = mount.closest('.atlas-cover-art').getBoundingClientRect();
    const pr = pull ? pull.getBoundingClientRect() : null;
    return { mountHidden: mount.hidden, pullExists: !!pull, pullLabel: pull && pull.getAttribute('aria-label'), pullVisible: !!pr && pr.width > 1 && pr.height > 1,
      insideCover: !!pr && pr.left >= art.left - 1 && pr.right <= art.right + 1 && pr.top >= art.top - 1 && pr.bottom <= art.bottom + 1,
      teethShown: !!pull && !!pull.querySelector('.hp-teeth') && getComputedStyle(pull.querySelector('.hp-teeth')).display !== 'none',
      stampHidden: mount.querySelector('.hp-peek__stamp').hidden,
      sealShown: (() => { const b = mount.querySelector('.hp-seal'); return !!(b && b.getBoundingClientRect().width > 1); })() };
  })()`);
  check('browsing achievements shows only a perforated stamp edge peeking from behind the atlas frame', !keep0.mountHidden && keep0.pullExists && keep0.pullVisible && keep0.pullLabel === '抽出珍藏邮戳' && keep0.insideCover && keep0.teethShown && keep0.stampHidden && !keep0.sealShown, keep0);
  await desktop.eval(`document.activeElement && document.activeElement.blur && document.activeElement.blur()`);
  await sleep(120);
  await desktop.shot('desktop-10-keepsake-peek.png');
  const keepClickOk = await realClick(desktop, '#hpKeepsakeMount .hp-peek__pull'); await sleep(700);
  const keepOpen = await desktop.eval(`(() => { const mount = document.getElementById('hpKeepsakeMount'); const b = mount.querySelector('.hp-seal'); const r = b ? b.getBoundingClientRect() : null; return { out: mount.querySelector('.hp-peek').classList.contains('is-out'), pullHidden: mount.querySelector('.hp-peek__pull').hidden, stampHidden: mount.querySelector('.hp-peek__stamp').hidden, sealShown: !!r && r.width > 1 && r.height > 1, sealLabel: b && b.getAttribute('aria-label') }; })()`);
  check('pulling the stamp edge reveals only the bare Keepsake seal', keepClickOk && keepOpen.out && keepOpen.pullHidden && !keepOpen.stampHidden && keepOpen.sealShown && keepOpen.sealLabel === '收集珍藏邮戳', keepOpen);
  await desktop.shot('desktop-11-keepsake-out.png');
  await click(desktop, '#hpKeepsakeMount .hp-seal');
  await desktop.waitFor(`HolidayPost.getSnapshot().stamps.keepsake > 0`, 1500);
  await sleep(850);
  const keepAfter = await desktop.eval(`({ count: document.getElementById('hpNavCount').textContent, open: HolidayPost.getSnapshot().overlay.open, achLen: window.appData.achievements.length, achDone: window.appData.achievements.filter(a => a.completed).length, achs: JSON.stringify(window.appData.achievements.map(a => [a.title, !!a.completed])), sealCollected: document.querySelector('#hpKeepsakeMount .hp-seal').classList.contains('is-collected'), sealLabel: document.querySelector('#hpKeepsakeMount .hp-seal').getAttribute('aria-label') })`);
  check('Keepsake seal collects once and nav reads 4 / 5 without any popup', keepAfter.count === '4 / 5' && keepAfter.open === false && keepAfter.sealCollected && keepAfter.sealLabel === '珍藏邮戳已收集', keepAfter);
  check('achievement count, completion states and data are untouched', keepAfter.achLen === originalCounts.achLen && keepAfter.achDone === originalCounts.achDone && keepAfter.achs === originals.achs, { before: originalCounts.achLen, after: keepAfter.achLen });

  section('Desktop: Melody — pull the stamp edge tucked into the 曲目册');
  await desktop.eval(`window.showPage('christmas')`);
  await sleep(1700);
  const christmasPre = await desktop.eval(`({ view: document.body.getAttribute('data-active-page'), pull: !!document.querySelector('#hpMelodyMount .hp-peek__pull'), mountInProgram: !!document.querySelector('#hpMelodyMount')?.closest('.wr-program'), programTitle: document.querySelector('.wr-program__title')?.textContent, programItems: document.querySelectorAll('.wr-program__item').length, status: window.WinterRibbon.getState().status })`);
  check('The Tree of Us opens normally with the 曲目册 holding six tracks and a tucked stamp edge; no music starts', christmasPre.view === 'christmas' && christmasPre.pull && christmasPre.mountInProgram && christmasPre.programTitle === '曲目册' && christmasPre.programItems === 6 && christmasPre.status !== 'playing', christmasPre);
  await click(desktop, '.tou-index-item--music');
  await desktop.waitFor(`document.querySelector('.tou-view-ribbon')?.classList.contains('is-active') && window.WinterRibbon.getState().layoutReady`, 5000);
  await sleep(1500);
  const ribbon = await desktop.eval(`(() => { const pull = document.querySelector('#hpMelodyMount .hp-peek__pull'); const pr = pull ? pull.getBoundingClientRect() : null; return { ribbonActive: document.querySelector('.tou-view-ribbon')?.classList.contains('is-active'), pullVisible: !!pr && pr.width > 1 && pr.height > 1, pullLabel: pull && pull.getAttribute('aria-label'), stampHidden: document.querySelector('#hpMelodyMount .hp-peek__stamp').hidden, status: window.WinterRibbon.getState().status }; })()`);
  check('entering The Winter Ribbon shows the Melody stamp edge between the booklet pages and starts no music', ribbon.ribbonActive && ribbon.pullVisible && ribbon.pullLabel === '抽出旋律邮戳' && ribbon.stampHidden && ribbon.status !== 'playing', ribbon);
  await desktop.eval(`document.activeElement && document.activeElement.blur && document.activeElement.blur()`);
  await desktop.eval(`(() => { const p = document.querySelector('.wr-program'); window.scrollTo(0, Math.max(0, p.getBoundingClientRect().top + window.scrollY - 96)); })()`);
  await sleep(280);
  await desktop.shot('desktop-12-melody-peek.png');
  const melodyClickOk = await realClick(desktop, '#hpMelodyMount .hp-peek__pull'); await sleep(700);
  const melodyOpen = await desktop.eval(`(() => { const mount = document.getElementById('hpMelodyMount'); const b = mount.querySelector('.hp-seal'); const r = b ? b.getBoundingClientRect() : null; return { out: mount.querySelector('.hp-peek').classList.contains('is-out'), pullHidden: mount.querySelector('.hp-peek__pull').hidden, stampHidden: mount.querySelector('.hp-peek__stamp').hidden, sealShown: !!r && r.width > 1 && r.height > 1, sealLabel: b && b.getAttribute('aria-label'), status: window.WinterRibbon.getState().status }; })()`);
  check('pulling the booklet edge reveals only the bare Melody seal and the music still waits', melodyClickOk && melodyOpen.out && melodyOpen.pullHidden && !melodyOpen.stampHidden && melodyOpen.sealShown && melodyOpen.sealLabel === '收集旋律邮戳' && melodyOpen.status !== 'playing', melodyOpen);
  await desktop.shot('desktop-13-melody-out.png');
  await click(desktop, '#hpMelodyMount .hp-seal');
  await desktop.waitFor(`HolidayPost.getSnapshot().stamps.melody > 0`, 1500);
  await sleep(900);
  const complete = await desktop.eval(`({
    count: Object.keys(HolidayPost.getSnapshot().stamps).length,
    overlayOpen: HolidayPost.getSnapshot().overlay.open,
    label: document.querySelector('#hpNavEntry .hp-nav-label').textContent,
    ready: document.getElementById('hpNavEntry').classList.contains('is-ready'),
    issued: document.getElementById('hpNavEntry').classList.contains('is-issued'),
    countHidden: document.getElementById('hpNavCount').hidden,
    dotShown: getComputedStyle(document.querySelector('#hpNavEntry .hp-nav-dot')).display !== 'none',
    iconSealed: getComputedStyle(document.querySelector('#hpNavEntry .hp-nav-ico__sealed')).display !== 'none',
    melodyCollected: document.querySelector('#hpMelodyMount .hp-seal').classList.contains('is-collected'),
    melodyLabel: document.querySelector('#hpMelodyMount .hp-seal').getAttribute('aria-label'),
    melodyText: document.querySelector('#hpMelodyMount .hp-seal').innerText.replace(/\s+/g, ' ').trim(),
    ribbonStatus: window.WinterRibbon.getState().status,
    coupon: HolidayPost.getSnapshot().coupon,
    anyModal: !!document.querySelector('.mt-modal.show, #photoModal.show')
  })`);
  check('fifth seal completes the set without opening anything automatically', complete.count === 5 && complete.overlayOpen === false && complete.anyModal === false && complete.coupon === null, complete);
  check('nav becomes 有一封新信 with a gold sealed-envelope mark', complete.label === '有一封新信' && complete.ready && !complete.issued && complete.countHidden && complete.dotShown && complete.iconSealed, complete);
  check('the inline seal reflects completion quietly and the music stays stopped', complete.melodyCollected && complete.melodyLabel === '旋律邮戳已收集' && complete.melodyText === '' && complete.ribbonStatus !== 'playing', complete);
  await desktop.eval(`document.activeElement && document.activeElement.blur && document.activeElement.blur()`);
  await sleep(120);
  await desktop.shot('desktop-14-complete-nav.png');

  section('Desktop: complete passport (5 / 5)');
  await click(desktop, '#hpNavEntry');
  await desktop.waitFor(`HolidayPost.getSnapshot().overlay.open === true`, 2000);
  await sleep(500);
  const stageAfterComplete = await desktop.eval(`HolidayPost.getSnapshot().overlay.stage`);
  check('clicking the 有一封新信 entry opens the post office directly', stageAfterComplete === 'postoffice', stageAfterComplete);
  await click(desktop, '#hpLookPassport');
  await desktop.waitFor(`HolidayPost.getSnapshot().overlay.stage === 'passport'`, 1500);
  await sleep(650);
  const pass5 = await desktop.eval(`({
    heading: document.getElementById('hpPassportTitle').textContent,
    eyebrow: document.querySelector('.hp-passport__masthead .hp-eyebrow').textContent,
    collected: document.querySelectorAll('#hpPassport .hp-slot.is-collected').length,
    slots: document.querySelectorAll('#hpPassport .hp-slot').length,
    names: Array.from(document.querySelectorAll('#hpPassport .hp-slot.is-collected .hp-slot__name')).map(e => e.textContent),
    litEdges: document.querySelectorAll('.hp-chart__edge-lit.is-on').length,
    heartComplete: document.querySelector('.hp-chart__heart')?.classList.contains('is-complete'),
    progress: document.querySelector('.hp-star-count').textContent,
    completeLine: document.querySelector('.hp-complete-line')?.textContent,
    goLabel: document.getElementById('hpGoPostOffice')?.textContent.replace(/\s+/g, ' ').trim(),
    syncLabel: document.getElementById('hpSyncNote').textContent,
    oldCopy: /Your little collection is complete|Go to the little post office|Every line has found its place|Back to our little world|Five little seals, one special delivery/i.test(document.getElementById('hpPassport').textContent)
  })`);
  check('5 / 5 passport fills every slot with 01 记忆 through 05 旋律 and completes the five-line star', pass5.heading === '节日邮册' && pass5.eyebrow === 'THE LITTLE HOLIDAY POST' && pass5.collected === 5 && pass5.slots === 5 && pass5.names.join('|') === '记忆|心愿|日常|珍藏|旋律' && pass5.litEdges === 5 && pass5.heartComplete && pass5.progress === '5 / 5' && !pass5.oldCopy, pass5);
  check('complete passport reads 集齐了。 and offers 去邮局 →', pass5.completeLine === '集齐了。' && pass5.goLabel === '去邮局 →', pass5);
  check('sync stays a small badge when complete', pass5.syncLabel === '本机保存', pass5.syncLabel);
  await desktop.shot('desktop-15-passport-5of5.png');
  await click(desktop, '#hpGoPostOffice');
  await desktop.waitFor(`HolidayPost.getSnapshot().overlay.stage === 'postoffice'`, 1500);
  await sleep(650);

  section('Desktop: sealed envelope');
  const env = await desktop.eval(`({
    stage: HolidayPost.getSnapshot().overlay.stage,
    eyebrow: document.querySelector('.hp-po-head .hp-eyebrow').textContent,
    title: document.getElementById('hpPoTitle').textContent,
    hasSub: !!document.querySelector('.hp-po-sub'), hasNote: !!document.getElementById('hpPoNote'),
    sheetTitle: document.querySelector('.hp-env__sheet-title').textContent,
    sheetBrand: !!document.querySelector('.hp-env__sheet-brand'),
    to: document.querySelector('.hp-env__to').textContent,
    from: document.querySelector('.hp-env__from').textContent,
    opening: HolidayPost.getSnapshot().overlay.opening,
    openingClass: document.getElementById('hpEnv').classList.contains('is-opening'),
    button: document.getElementById('hpOpenLetter').textContent.trim(),
    look: document.getElementById('hpLookPassport').textContent.replace(/\s+/g, ' ').trim(),
    coupon: HolidayPost.getSnapshot().coupon
  })`);
  check('unopened envelope reads 有一封新信 / THE LITTLE HOLIDAY POST with 给 狗狗雅 and 羊羊金 寄', env.stage === 'postoffice' && env.eyebrow === 'THE LITTLE HOLIDAY POST' && env.title === '有一封新信' && !env.hasSub && !env.hasNote && env.to === '给 狗狗雅' && env.from === '羊羊金 寄', env);
  check('the inner sheet carries only the crest and A Gift for You', env.sheetTitle === 'A Gift for You' && !env.sheetBrand, env);
  check('envelope waits with button 拆信 and link ← 翻翻邮册 until the user acts; no coupon issued yet', env.opening === false && !env.openingClass && env.button === '拆信' && env.look === '← 翻翻邮册' && env.coupon === null, env);
  await desktop.shot('desktop-16-envelope.png');

  section('Desktop: opening the letter & issuing the certificate');
  await click(desktop, '#hpOpenLetter');
  await sleep(120);
  const openingNow = await desktop.eval(`({ opening: HolidayPost.getSnapshot().overlay.opening, envClass: document.getElementById('hpEnv').classList.contains('is-opening'), coupon: HolidayPost.getSnapshot().coupon, btn: document.getElementById('hpOpenLetter').textContent.trim(), btnDisabled: document.getElementById('hpOpenLetter').disabled, btnOpacity: getComputedStyle(document.getElementById('hpOpenLetter')).opacity })`);
  check('clicking 拆信 starts the seal-and-flap reveal, dims but keeps the label, and issues exactly one reference', openingNow.opening === true && openingNow.envClass === true && openingNow.btn === '拆信' && openingNow.btnDisabled === true && !!openingNow.coupon && /^LHP-[A-Z2-9]{4}-[A-Z2-9]{4}$/.test(openingNow.coupon.referenceNumber) && openingNow.coupon.status === 'issued' && openingNow.coupon.recipientId === 'her', openingNow);
  await sleep(520);
  await desktop.shot('desktop-17-envelope-opening.png');
  const refFirst = openingNow.coupon.referenceNumber;
  await desktop.waitFor(`HolidayPost.getSnapshot().overlay.stage === 'certificate'`, 3000, 50);
  await sleep(900);
  const certFront = await desktop.eval(`({
    stage: HolidayPost.getSnapshot().overlay.stage, face: HolidayPost.getSnapshot().overlay.face,
    flipped: document.getElementById('hpCert').classList.contains('is-back'),
    heading: document.getElementById('hpCertHeading').textContent,
    topbarBack: document.getElementById('hpBackToEnvelope').textContent.replace(/\s+/g, ' ').trim(),
    hasAside: !!document.querySelector('.hp-cert-topbar__aside'),
    brand: document.querySelector('.hp-face--front .hp-cert__brand').textContent.replace(/\s+/g, ' ').trim(),
    hasDelivery: !!document.querySelector('.hp-face--front .hp-cert__delivery'),
    title: document.querySelector('.hp-face--front .hp-cert__title').textContent,
    subtitle: document.querySelector('.hp-face--front .hp-cert__subtitle').textContent,
    micros: Array.from(document.querySelectorAll('.hp-face--front .hp-micro')).map(e => e.textContent.trim()),
    name: document.querySelector('.hp-face--front .hp-cert__name').textContent,
    sender: document.querySelector('.hp-face--front .hp-cert__sender').textContent,
    turn: document.querySelector('.hp-face--front .hp-cert__turn').textContent.replace(/\s+/g, ' ').trim(),
    hasGiftNote: !!document.querySelector('.hp-face--front .hp-cert__gift-note'),
    hasGiftCaption: !!document.querySelector('.hp-face--front .hp-cert__gift-caption'),
    hintTitle: document.querySelector('.hp-face--front .hp-scratch__hint-title').textContent,
    hintEn: document.querySelector('.hp-face--front .hp-scratch__hint-en').textContent,
    hasHintZh: !!document.querySelector('.hp-face--front .hp-scratch__hint-zh'),
    hintAriaHidden: document.querySelector('.hp-face--front .hp-scratch__hint').getAttribute('aria-hidden'),
    hasTree: !!document.querySelector('.hp-face--front .hp-scratch__tree'),
    refs: [document.querySelector('.hp-face--front .hp-cert__foot span:first-child b').textContent.trim(), document.querySelector('.hp-face--front .hp-cert__stub-ref').textContent.trim()],
    issued: document.querySelector('.hp-face--front .hp-cert__foot span:last-child b').textContent.trim(),
    stubEdition: document.querySelector('.hp-face--front .hp-cert__stub-edition').textContent.trim(),
    stubBrand: document.querySelector('.hp-face--front .hp-cert__stub-brand').textContent.trim(),
    stubKicker: !!document.querySelector('.hp-face--front .hp-cert__stub-kicker'),
    stubChart: !!document.querySelector('.hp-face--front .hp-cert__stub-chart'),
    segFront: document.querySelector('.hp-cert-controls [data-hp-face-btn="front"]').textContent.trim(),
    segBack: document.querySelector('.hp-cert-controls [data-hp-face-btn="back"]').textContent.trim(),
    printLabel: document.getElementById('hpPrintBtn').textContent.replace(/\s+/g, ' ').trim(),
    backInert: document.querySelector('.hp-face--back').hasAttribute('inert'),
    frontAriaHidden: document.querySelector('.hp-face--front').getAttribute('aria-hidden'),
    navLabel: document.querySelector('#hpNavEntry .hp-nav-label').textContent,
    navIssued: document.getElementById('hpNavEntry').classList.contains('is-issued'),
    navReady: document.getElementById('hpNavEntry').classList.contains('is-ready'),
    status: HolidayPost.getSnapshot().coupon.status,
    ref: HolidayPost.getSnapshot().coupon.referenceNumber,
    frontText: document.querySelector('.hp-face--front').innerText.replace(/\s+/g, ' ')
  })`);
  check('envelope reveal lands on the certificate front', certFront.stage === 'certificate' && certFront.face === 'front' && !certFront.flipped && certFront.backInert === true && certFront.frontAriaHidden === null, certFront);
  check('certificate top bar shows ← 回到信封 and the edition name 冬日礼物券 without right-hand copy', certFront.heading === '冬日礼物券' && certFront.topbarBack === '← 回到信封' && !certFront.hasAside, certFront);
  check('certificate front carries THE LITTLE HOLIDAY POST, A Gift for You and 圣诞 · 新年礼物券 without old English labels', certFront.brand === '✦ THE LITTLE HOLIDAY POST' && !certFront.hasDelivery && certFront.title === 'A Gift for You' && certFront.subtitle === '圣诞 · 新年礼物券' && certFront.micros.join('|') === '赠予|来自|你的小惊喜', certFront);
  check('certificate names 狗狗雅 / 羊羊金 and offers 看兑换说明 ↻', certFront.name === '狗狗雅' && certFront.sender === '羊羊金' && certFront.turn === '看兑换说明 ↻' && !certFront.hasGiftNote && !certFront.hasGiftCaption, certFront);
  check('certificate front footer shows the reference and Chinese issue date', certFront.ref === refFirst && certFront.refs.length === 2 && certFront.refs.every(r => r === refFirst) && /^\d{4}年\d{1,2}月\d{1,2}日$/.test(certFront.issued), certFront);
  check('tear-off stub reads THE LITTLE HOLIDAY POST, 冬日限定 and the reference with no kicker', certFront.stubBrand === 'THE LITTLE HOLIDAY POST' && certFront.stubEdition === '冬日限定' && certFront.stubChart && !certFront.stubKicker && certFront.refs[1] === refFirst, certFront);
  const concatFront = [certFront.title, certFront.subtitle, certFront.issued, certFront.hintTitle, certFront.hintEn, certFront.stubEdition].join(' | ');
  check('no blank placeholders or invented amounts appear on the certificate', !/\[|\]|\$|¥|￥|%|discount|cash|off\b/i.test(concatFront), concatFront);
  check('no removed English copy remains on the front', !/SPECIAL DELIVERY|CHRISTMAS & NEW YEAR|PRESENTED TO|YOUR LITTLE SURPRISE|RUB THE GOLD|A LITTLE HINT|especially for you|A little something|A little hint/i.test(certFront.frontText), certFront.frontText.slice(0, 300));
  check('controls expose 看正面, 看兑换说明 and 打印 / 存为 PDF', certFront.segFront === '看正面' && certFront.segBack === '看兑换说明' && certFront.printLabel === '打印 / 存为 PDF', certFront);
  check('nav reflects issued state and coupon stays issued, not redeemed', certFront.navLabel === '节日邮局' && certFront.navIssued && !certFront.navReady && certFront.status === 'issued', certFront);
  const frontFit = await desktop.eval(fitCheckScript('.hp-face--front'));
  check('desktop certificate front text fits inside the paper', frontFit.bad.length === 0, frontFit);

  section('Desktop: realistic scratch-off foil → 小圣诞树');
  const scratch0 = await desktop.eval(`(() => {
    const b = document.getElementById('hpScratch'); const c = b && b.querySelector('.hp-scratch__foil'); const hint = b && b.querySelector('.hp-scratch__hint');
    const cr = c ? c.getBoundingClientRect() : null; const sr = b ? b.getBoundingClientRect() : null; const cs = c ? getComputedStyle(c) : null;
    return {
      exists: !!b, tag: b && b.tagName, label: b && b.getAttribute('aria-label'), describedby: b && b.getAttribute('aria-describedby'),
      ariaDisabled: b && b.getAttribute('aria-disabled'), revealedClass: b && b.classList.contains('is-revealed'),
      hasCanvas: !!c, canvasPx: c ? [c.width, c.height] : null, canvasBox: cr ? [cr.width, cr.height].map(v => Math.round(v * 10) / 10) : null,
      insideCard: !!(cr && sr && cr.left >= sr.left - 1 && cr.right <= sr.right + 1 && cr.top >= sr.top - 1 && cr.bottom <= sr.bottom + 1),
      hintAriaHidden: hint && hint.getAttribute('aria-hidden'), hintTitle: b && b.querySelector('.hp-scratch__hint-title').textContent,
      hintEn: b && b.querySelector('.hp-scratch__hint-en').textContent, hasTree: !!(b && b.querySelector('.hp-scratch__tree')),
      cursor: cs ? cs.cursor : null, touchAction: cs ? cs.touchAction : null,
      help: document.getElementById('hpScratchHelp') && document.getElementById('hpScratchHelp').textContent,
      couponScratch: HolidayPost.getSnapshot().coupon.scratchRevealed
    };
  })()`);
  check('certificate front presents a real focusable scratch-off card with a painted foil canvas', scratch0.exists && scratch0.tag === 'BUTTON' && scratch0.label === '刮开金箔，看看你的小惊喜。' && scratch0.describedby === 'hpScratchHelp' && scratch0.ariaDisabled === null && scratch0.revealedClass === false && scratch0.hasCanvas && scratch0.canvasPx[0] > 250 && scratch0.canvasPx[1] > 100 && scratch0.insideCard, scratch0);
  check('the hint underneath is 小圣诞树 / Little Christmas Tree, painted but hidden from assistive tech until scratched', scratch0.hintTitle === '小圣诞树' && scratch0.hintEn === 'Little Christmas Tree' && scratch0.hintAriaHidden === 'true' && scratch0.hasTree && scratch0.couponScratch === false, scratch0);
  check('foil offers a coin cursor, native touch-action none and the Chinese keyboard instruction', /url\(/.test(scratch0.cursor || '') && scratch0.touchAction === 'none' && /按回车或空格/.test(scratch0.help || ''), scratch0);
  await desktop.shot('desktop-18-certificate-front-foil.png');

  const foilRect = await scratchRect(desktop);
  await scratchByMouse(desktop, foilRect, [0.22, 0.4], { step: 10, settle: 190 });
  const partial = await desktop.eval(`({ revealed: document.getElementById('hpScratch').classList.contains('is-revealed'), couponScratch: HolidayPost.getSnapshot().coupon.scratchRevealed, canvasDisplay: getComputedStyle(document.querySelector('#hpScratch .hp-scratch__foil')).display, snapshot: !!sessionStorage.getItem('love_diary_holiday_post_scratch_v1:her'), crumbs: document.querySelectorAll('.hp-scratch__crumb').length })`);
  const clear1 = await foilClearFraction(desktop);
  check('a real pointer drag scratches the foil only along the stroke path (still veiled, below reveal threshold)', clear1 > 0.08 && clear1 < 0.45 && partial.revealed === false && partial.couponScratch === false && partial.canvasDisplay !== 'none', { clear1, partial });
  check('scratched foil leaves crumbs and a per-coupon partial snapshot for the session', partial.crumbs > 0 && partial.snapshot === true, partial);
  await desktop.shot('desktop-19-certificate-scratching.png');

  for (const rows of [[0.14, 0.3, 0.46, 0.62, 0.78], [0.2, 0.5, 0.8]]) {
    await scratchByMouse(desktop, foilRect, rows, { step: 9, settle: 150 });
    if (await desktop.eval(`document.getElementById('hpScratch').classList.contains('is-revealed')`)) break;
  }
  const revealedOk = await desktop.waitFor(`HolidayPost.getSnapshot().coupon.scratchRevealed === true`, 2500, 50);
  check('scratching past the reveal threshold automatically finishes the card', revealedOk, await desktop.eval(`HolidayPost.getSnapshot()`));
  await sleep(1100);
  const scratchDone = await desktop.eval(`(() => {
    const b = document.getElementById('hpScratch'); const hint = b.querySelector('.hp-scratch__hint'); const c = b.querySelector('.hp-scratch__foil');
    const local = JSON.parse(localStorage.getItem('love_diary_holiday_post_v1:her') || 'null');
    return {
      revealedClass: b.classList.contains('is-revealed'), ariaDisabled: b.getAttribute('aria-disabled'), aria: b.getAttribute('aria-label'),
      hintAriaHidden: hint.getAttribute('aria-hidden'), title: b.querySelector('.hp-scratch__hint-title').textContent, en: b.querySelector('.hp-scratch__hint-en').textContent,
      canvasDisplay: c ? getComputedStyle(c).display : 'removed', couponScratch: HolidayPost.getSnapshot().coupon.scratchRevealed,
      localScratch: !!(local && local.coupon && local.coupon.scratchRevealed), snapshotGone: sessionStorage.getItem('love_diary_holiday_post_scratch_v1:her') === null,
      help: document.getElementById('hpScratchHelp').textContent, ref: HolidayPost.getSnapshot().coupon.referenceNumber, status: HolidayPost.getSnapshot().coupon.status
    };
  })()`);
  check('completed scratch reveals 小圣诞树 / Little Christmas Tree and updates the help text', scratchDone.revealedClass && scratchDone.hintAriaHidden === null && scratchDone.title === '小圣诞树' && scratchDone.en === 'Little Christmas Tree' && scratchDone.help === '小惊喜已揭晓。', scratchDone);
  check('revealed card is disabled, removes the foil and persists scratchRevealed without changing the coupon', scratchDone.ariaDisabled === 'true' && scratchDone.aria === '小惊喜已揭晓：小圣诞树。' && scratchDone.canvasDisplay === 'none' && scratchDone.couponScratch && scratchDone.localScratch && scratchDone.snapshotGone && scratchDone.ref === refFirst && scratchDone.status === 'issued', scratchDone);
  await desktop.shot('desktop-20-certificate-hint-revealed.png');
  const frontFitAfter = await desktop.eval(fitCheckScript('.hp-face--front'));
  check('revealed certificate front still fits inside the paper', frontFitAfter.bad.length === 0, frontFitAfter);

  section('Desktop: flipping to redemption details and back');
  await click(desktop, '.hp-face--front .hp-cert__turn');
  await sleep(1050);
  const certBack = await desktop.eval(`({
    face: HolidayPost.getSnapshot().overlay.face,
    flipped: document.getElementById('hpCert').classList.contains('is-back'),
    viewportFace: document.getElementById('hpCertViewport').getAttribute('data-face'),
    frontInert: document.querySelector('.hp-face--front').hasAttribute('inert'),
    backAriaHidden: document.querySelector('.hp-face--back').getAttribute('aria-hidden'),
    brand: document.querySelector('.hp-face--back .hp-cert__brand').textContent.replace(/\s+/g, ' ').trim(),
    hasDelivery: !!document.querySelector('.hp-face--back .hp-cert__delivery'),
    title: document.querySelector('.hp-face--back .hp-back__title').textContent,
    hasWho: !!document.querySelector('.hp-face--back .hp-back__who'), hasLead: !!document.querySelector('.hp-face--back .hp-back__lead'), hasClosing: !!document.querySelector('.hp-face--back .hp-back__closing'),
    micros: Array.from(document.querySelectorAll('.hp-face--back .hp-back__block .hp-micro')).map(e => e.textContent.trim()),
    texts: Array.from(document.querySelectorAll('.hp-face--back .hp-back__text')).map(e => e.textContent),
    sealImgs: document.querySelectorAll('.hp-face--back .hp-back__seals-row img').length,
    sealsText: Array.from(document.querySelectorAll('.hp-face--back .hp-back__seals-row img')).map(i => i.alt).join(''),
    foot: Array.from(document.querySelectorAll('.hp-face--back .hp-cert__foot span')).map(e => e.textContent.replace(/\s+/g, ' ').trim()),
    segFront: document.querySelector('.hp-cert-controls [data-hp-face-btn="front"]').getAttribute('aria-pressed'),
    segBack: document.querySelector('.hp-cert-controls [data-hp-face-btn="back"]').getAttribute('aria-pressed'),
    inCardBack: document.querySelector('.hp-face--back .hp-cert__turn').textContent.replace(/\s+/g, ' ').trim(),
    status: HolidayPost.getSnapshot().coupon.status,
    backText: document.querySelector('.hp-face--back').innerText.replace(/\s+/g, ' ')
  })`);
  check('看兑换说明 flips the card to the back and inerts the front', certBack.face === 'back' && certBack.flipped && certBack.viewportFace === 'back' && certBack.frontInert === true && certBack.backAriaHidden === null, certBack);
  check('back shows only ✦ THE LITTLE HOLIDAY POST and 兑换说明 with 如何兑换 / 有效期', certBack.brand === '✦ THE LITTLE HOLIDAY POST' && !certBack.hasDelivery && certBack.title === '兑换说明' && !certBack.hasWho && !certBack.hasLead && !certBack.hasClosing && certBack.micros.join('|') === '如何兑换|有效期', certBack);
  check('back uses the default Chinese redemption instructions and validity', certBack.texts[0] === '准备好领取礼物时，把这张券交给羊羊金。' && certBack.texts[1] === '长期有效，准备好了随时兑换。', certBack.texts);
  check('back keeps the text-free row of five mini stamps, 编号 / 签发 foot and 翻回正面 ↺', certBack.sealImgs === 5 && certBack.sealsText === '' && certBack.foot.length === 2 && /^编号 /.test(certBack.foot[0]) && certBack.foot[0].includes(refFirst) && /^签发 /.test(certBack.foot[1]) && certBack.inCardBack === '翻回正面 ↺' && certBack.status === 'issued', certBack.foot);
  check('back contains no removed English copy or fake status line', !/A LITTLE NOTE|A Little Note|This little ticket is yours|STATUS|Issued · not yet redeemed|No expiration|HOW TO REDEEM|VALID UNTIL|Back to front/i.test(certBack.backText), certBack.backText.slice(0, 300));
  check('segmented control switches to 看兑换说明 and keeps 翻回正面 ↺', certBack.segFront === 'false' && certBack.segBack === 'true' && /翻回正面/.test(certBack.inCardBack), certBack);
  const backFit = await desktop.eval(fitCheckScript('.hp-face--back'));
  check('desktop certificate back text fits inside the paper', backFit.bad.length === 0, backFit);
  await desktop.shot('desktop-21-certificate-back.png');

  await click(desktop, '.hp-cert__turn--back');
  await sleep(950);
  const backToFront = await desktop.eval(`({ face: HolidayPost.getSnapshot().overlay.face, focusFace: document.activeElement?.getAttribute('data-hp-face-btn'), focusInControls: !!document.activeElement?.closest('.hp-cert-controls'), scratchRevealed: document.getElementById('hpScratch').classList.contains('is-revealed'), hint: document.querySelector('.hp-scratch__hint-title').textContent })`);
  check('翻回正面 returns to the front, keeps the revealed hint, and hands focus to the toolbar', backToFront.face === 'front' && backToFront.focusFace === 'front' && backToFront.focusInControls && backToFront.scratchRevealed && backToFront.hint === '小圣诞树', backToFront);
  await click(desktop, '.hp-cert-controls [data-hp-face-btn="back"]');
  await sleep(900);
  check('看兑换说明 control switches to the back', await desktop.eval(`HolidayPost.getSnapshot().overlay.face === 'back' && document.getElementById('hpCert').classList.contains('is-back')`));
  await click(desktop, '.hp-cert-controls [data-hp-face-btn="front"]');
  await sleep(900);
  check('看正面 control returns to the front', await desktop.eval(`HolidayPost.getSnapshot().overlay.face === 'front' && !document.getElementById('hpCert').classList.contains('is-back')`));

  section('Desktop: 打印 / 存为 PDF');
  await desktop.eval(`(() => {
    window.__printCalls = [];
    window.print = function () { window.__printCalls.push({ print: document.getElementById('holidayPostRoot').getAttribute('data-print'), face: document.getElementById('hpCertViewport').getAttribute('data-face'), overlayOpen: !document.getElementById('hpOverlay').hidden }); };
    return true;
  })()`);
  await click(desktop, '#hpPrintBtn');
  const pc = await desktop.eval(`window.__printCalls.slice()`);
  check('打印 / 存为 PDF calls window.print with the print-ready certificate flag', pc.length === 1 && pc[0].print === 'cert' && pc[0].face === 'front', pc);
  await desktop.eval(`document.getElementById('holidayPostRoot').setAttribute('data-print', 'cert')`);
  await desktop.send('Emulation.setEmulatedMedia', { media: 'print' });
  await sleep(450);
  const printLayout = await desktop.eval(`(() => {
    const vis = (sel) => { const e = document.querySelector(sel); if (!e) return false; const s = getComputedStyle(e); const r = e.getBoundingClientRect(); return s.display !== 'none' && r.width > 1 && r.height > 1; };
    const cert = document.querySelector('.hp-face--front').getBoundingClientRect();
    const foil = document.querySelector('#hpScratch .hp-scratch__foil');
    return { frontVisible: vis('.hp-face--front'), backVisible: vis('.hp-face--back'), navVisible: vis('.nav-container'), passportVisible: vis('#hpPassport'), controlsVisible: vis('.hp-cert-controls'), topbarVisible: vis('.hp-cert-topbar'), closeVisible: vis('.hp-close'), backdropVisible: vis('.hp-backdrop'), foilVisible: !!(foil && getComputedStyle(foil).display !== 'none'), hintVisible: vis('.hp-scratch__hint-title'), cert: [cert.left, cert.top, cert.width, cert.height].map(Math.round), pageW: window.innerWidth, pageH: window.innerHeight };
  })()`);
  check('print media hides site chrome, backdrop, topbar and controls; only the front face with revealed hint remains', printLayout.frontVisible && !printLayout.backVisible && !printLayout.navVisible && !printLayout.passportVisible && !printLayout.controlsVisible && !printLayout.topbarVisible && !printLayout.backdropVisible && printLayout.hintVisible && !printLayout.foilVisible, printLayout);
  await desktop.shot('desktop-22-print-front.png');
  async function pdfFor(file) {
    const r = await desktop.send('Page.printToPDF', { printBackground: true, preferCSSPageSize: true });
    const buf = Buffer.from(r.data, 'base64');
    writeFileSync(path.join(outDir, file), buf);
    const text = buf.toString('latin1');
    const pages = (text.match(/\/Type\s*\/Page[^s]/g) || []).length;
    return { pages, bytes: buf.length };
  }
  const pdfFront = await pdfFor('gift-certificate-front.pdf');
  check('printed front PDF is exactly one page', pdfFront.pages === 1 && pdfFront.bytes > 8000, pdfFront);
  await desktop.send('Emulation.setEmulatedMedia', { media: '' });
  await desktop.eval(`document.getElementById('holidayPostRoot').removeAttribute('data-print')`);
  await sleep(200);
  await click(desktop, '.hp-cert-controls [data-hp-face-btn="back"]');
  await sleep(950);
  await desktop.eval(`document.getElementById('holidayPostRoot').setAttribute('data-print', 'cert')`);
  await desktop.send('Emulation.setEmulatedMedia', { media: 'print' });
  await sleep(400);
  const printBack = await desktop.eval(`({ frontVisible: getComputedStyle(document.querySelector('.hp-face--front')).display !== 'none', backVisible: getComputedStyle(document.querySelector('.hp-face--back')).display !== 'none' })`);
  check('print media shows only the back face when redemption details are on screen', printBack.backVisible && !printBack.frontVisible, printBack);
  await desktop.shot('desktop-23-print-back.png');
  const pdfBack = await pdfFor('gift-certificate-back.pdf');
  check('printed back PDF is exactly one page', pdfBack.pages === 1 && pdfBack.bytes > 8000, pdfBack);
  await desktop.send('Emulation.setEmulatedMedia', { media: '' });
  await desktop.eval(`document.getElementById('holidayPostRoot').removeAttribute('data-print')`);
  await sleep(250);
  await click(desktop, '.hp-cert-controls [data-hp-face-btn="front"]');
  await sleep(900);

  section('Desktop: reload persistence');
  await desktop.press('Escape');
  await sleep(450);
  await desktop.send('Page.navigate', { url: base });
  await desktop.send('Page.bringToFront');
  await desktop.once('Page.loadEventFired');
  await desktop.waitFor(`!!(window.HolidayPost && window.LoveDiaryCloud)`, 15000);
  await sleep(500);
  const afterReload = await desktop.eval(`(() => {
    const s = HolidayPost.getSnapshot();
    return { id: window._currentIdentity?.id, active: s.active, count: Object.keys(s.stamps).length, ref: s.coupon?.referenceNumber, status: s.coupon?.status, navLabel: document.querySelector('#hpNavEntry .hp-nav-label').textContent, navIssued: document.getElementById('hpNavEntry').classList.contains('is-issued'), navReady: document.getElementById('hpNavEntry').classList.contains('is-ready'), navHidden: document.getElementById('hpNavEntry').hidden, loginHidden: document.getElementById('loginOverlay').classList.contains('hidden') };
  })()`);
  referenceAfterReload = afterReload.ref;
  check('after reload the recipient session, five seals and the same reference persist', afterReload.id === 'her' && afterReload.active && afterReload.count === 5 && afterReload.ref === refFirst && afterReload.status === 'issued' && afterReload.loginHidden !== false, afterReload);
  check('after reload the nav shows the issued letter, not a fresh new-mail badge', afterReload.navLabel === '节日邮局' && afterReload.navIssued && !afterReload.navReady && !afterReload.navHidden, afterReload);
  await desktop.waitFor(`HolidayPost.getSnapshot().sync !== 'connecting'`, 5000);
  await click(desktop, '#hpNavEntry');
  await sleep(600);
  const reloadEnv = await desktop.eval(`({ stage: HolidayPost.getSnapshot().overlay.stage, title: document.getElementById('hpPoTitle').textContent, hasNote: !!document.getElementById('hpPoNote'), ref: HolidayPost.getSnapshot().coupon.referenceNumber })`);
  check('after reload the issued letter waits at the sealed envelope with the same reference', reloadEnv.stage === 'postoffice' && reloadEnv.title === '有一封新信' && !reloadEnv.hasNote && reloadEnv.ref === refFirst, reloadEnv);
  await click(desktop, '#hpOpenLetter');
  await desktop.waitFor(`HolidayPost.getSnapshot().overlay.stage === 'certificate'`, 3000, 50);
  await sleep(700);
  check('reopening the letter keeps the original reference and status (no re-issuing)', await desktop.eval(`(() => { const s = HolidayPost.getSnapshot(); const refs = [document.querySelector('.hp-face--front .hp-cert__foot span:first-child b').textContent.trim(), document.querySelector('.hp-face--front .hp-cert__stub-ref').textContent.trim()]; return s.coupon.referenceNumber === ${JSON.stringify(refFirst)} && s.coupon.status === 'issued' && refs.every(r => r === ${JSON.stringify(refFirst)}); })()`));
  const scratchReload = await desktop.eval(`(() => { const b = document.getElementById('hpScratch'); return { revealedClass: b.classList.contains('is-revealed'), hasCanvas: !!b.querySelector('.hp-scratch__foil'), ariaDisabled: b.getAttribute('aria-disabled'), aria: b.getAttribute('aria-label'), hintAriaHidden: b.querySelector('.hp-scratch__hint').getAttribute('aria-hidden'), title: b.querySelector('.hp-scratch__hint-title').textContent, couponScratch: HolidayPost.getSnapshot().coupon.scratchRevealed, localScratch: !!(JSON.parse(localStorage.getItem('love_diary_holiday_post_v1:her') || 'null')?.coupon?.scratchRevealed) }; })()`);
  check('after reload the scratched hint stays revealed and no fresh foil is laid over it', scratchReload.revealedClass && !scratchReload.hasCanvas && scratchReload.ariaDisabled === 'true' && scratchReload.aria === '小惊喜已揭晓：小圣诞树。' && scratchReload.hintAriaHidden === null && scratchReload.title === '小圣诞树' && scratchReload.couponScratch && scratchReload.localScratch, scratchReload);
  await desktop.shot('desktop-24-certificate-after-reload.png');
  // collected seals remain disabled after reload
  await click(desktop, '#hpClose');
  await sleep(450);
  await desktop.eval(sampleDataScript);
  await sleep(300);
  await desktop.eval(`window.showPage('photos')`);
  await sleep(700);
  await desktop.eval(`window.openPhotoModal(0)`);
  await sleep(500);
  await click(desktop, '#hpPhotoFlip'); await sleep(650);
  const memPersist = await desktop.eval(`(() => { const b = document.querySelector('#hpPhotoMount .hp-seal'); return { cls: b.className, disabled: b.getAttribute('aria-disabled'), label: b.getAttribute('aria-label'), text: b.innerText.trim(), backHidden: document.getElementById('hpPhotoBack').hidden }; })()`);
  check('after reload the photo seal is still collected and disabled on the flipped photo back', !memPersist.backHidden && /is-collected/.test(memPersist.cls) && memPersist.disabled === 'true' && memPersist.label === '记忆邮戳已收集' && memPersist.text === '', memPersist);
  await click(desktop, '#hpPhotoMount .hp-seal');
  await sleep(150);
  check('clicking a persisted seal still does not recount', await desktop.eval(`Object.keys(HolidayPost.getSnapshot().stamps).length === 5`));
  await desktop.eval(`window.closePhotoModal()`);
  await sleep(300);

  section('Desktop: identity separation (sender never sees the collection)');
  await desktop.eval(`window.logoutUser()`);
  await sleep(500);
  const afterLogout = await desktop.eval(`({ navHidden: document.getElementById('hpNavEntry').hidden, active: HolidayPost.getSnapshot().active, mounts: ['hpPhotoMount','hpWishMount','hpMilkTeaMount','hpKeepsakeMount','hpMelodyMount'].map(id => document.getElementById(id)?.innerHTML.length || 0), overlayOpen: HolidayPost.getSnapshot().overlay.open })`);
  check('logging out hides the nav entry, clears every seal mount and leaves no overlay behind', afterLogout.navHidden && afterLogout.active === false && afterLogout.overlayOpen === false && afterLogout.mounts.every(n => n === 0), afterLogout);
  await login(desktop, 'his', '0208521');
  await sleep(500);
  const senderState = await desktop.eval(`({
    id: window._currentIdentity?.id, active: HolidayPost.getSnapshot().active, navHidden: document.getElementById('hpNavEntry').hidden,
    stamps: Object.keys(HolidayPost.getSnapshot().stamps).length, coupon: HolidayPost.getSnapshot().coupon,
    herStored: JSON.parse(localStorage.getItem('love_diary_holiday_post_v1:her') || 'null'),
    hisStored: localStorage.getItem('love_diary_holiday_post_v1:his')
  })`);
  check('the sender sees no nav entry, no seals and no access to the recipient state', senderState.id === 'his' && senderState.active === false && senderState.navHidden && senderState.stamps === 0 && senderState.coupon === null && senderState.hisStored === null, senderState);
  check('the recipient\'s stored stamps and reference remain untouched under her own key', senderState.herStored && Object.keys(senderState.herStored.stamps).length === 5 && senderState.herStored.coupon.referenceNumber === refFirst && senderState.herStored.coupon.recipientId === 'her', senderState.herStored && { count: Object.keys(senderState.herStored.stamps).length, ref: senderState.herStored.coupon.referenceNumber });
  // sender pages show no seals
  await desktop.eval(`window.showPage('photos')`); await sleep(700);
  await desktop.eval(`window.openPhotoModal(0)`); await sleep(400);
  await desktop.shot('desktop-25-sender-view.png');
  const senderSeals = await desktop.eval(`({ photo: !!document.querySelector('#hpPhotoMount .hp-seal'), wish: !!document.querySelector('#hpWishMount .hp-seal'), keepsake: !!document.querySelector('#hpKeepsakeMount .hp-seal') })`);
  await desktop.eval(`window.closePhotoModal()`); await sleep(300);
  await desktop.eval(`window.showPage('wishes')`); await sleep(800);
  const senderSeals2 = await desktop.eval(`({ photo: !!document.querySelector('#hpPhotoMount .hp-seal'), wish: !!document.querySelector('#hpWishMount .hp-seal'), keepsake: !!document.querySelector('#hpKeepsakeMount .hp-seal') })`);
  check('none of the seal mounts render for the sender on photo or wish pages', !senderSeals.photo && !senderSeals.wish && !senderSeals2.wish && !senderSeals2.keepsake, { ...senderSeals, ...senderSeals2 });
  // HolidayPost.open does nothing for sender
  await desktop.eval(`window.HolidayPost.open('passport')`);
  await sleep(250);
  check('programmatic open cannot bypass the recipient check', await desktop.eval(`HolidayPost.getSnapshot().overlay.open === false && document.getElementById('hpOverlay').hidden === true`));
  // sender's local collect attempt via a synthetic detached seal is refused
  const forged = await desktop.eval(`(() => {
    const fake = document.createElement('button'); fake.className = 'hp-seal'; fake.setAttribute('data-hp-collect', 'memory'); document.body.appendChild(fake);
    fake.click(); fake.remove();
    return { stamps: Object.keys(HolidayPost.getSnapshot().stamps).length, her: JSON.parse(localStorage.getItem('love_diary_holiday_post_v1:her')).stamps };
  })()`);
  check('a forged click as the sender cannot add seals to the recipient or create sender state', forged.stamps === 0 && Object.keys(forged.her).length === 5 && !forged.her.only, { stamps: forged.stamps, herCount: Object.keys(forged.her).length });

  // back to recipient
  await desktop.eval(`window.logoutUser()`); await sleep(450);
  await login(desktop, 'her', '0927521');
  await desktop.waitFor(`!document.getElementById('hpNavEntry').hidden`, 3000);
  await sleep(500);
  const backHer = await desktop.eval(`({ label: document.querySelector('#hpNavEntry .hp-nav-label').textContent, count: Object.keys(HolidayPost.getSnapshot().stamps).length, ref: HolidayPost.getSnapshot().coupon?.referenceNumber, issued: document.getElementById('hpNavEntry').classList.contains('is-issued') })`);
  check('logging back in as the recipient restores all five seals and the same issued reference', backHer.count === 5 && backHer.ref === refFirst && backHer.label === '节日邮局' && backHer.issued, backHer);

  section('Desktop: config-driven copy (names / edition / redemption / expiry / date)');
  const custom = {
    enabled: true, recipientId: 'her', recipientName: '狗狗雅', senderName: '羊羊金', editionName: 'Our Winter Gift Certificate',
    redemptionInstructions: 'Tell 羊羊金 a date that suits you, and everything else will be arranged.',
    expiryText: 'Valid through 31 January 2027', issueDate: 'Christmas 2026'
  };
  await desktop.eval(`(() => { window.HOLIDAY_GIFT_CONFIG = ${JSON.stringify(custom)}; HolidayPost.syncIdentity(); HolidayPost.open('postoffice'); })()`);
  await sleep(550);
  await click(desktop, '#hpOpenLetter');
  await desktop.waitFor(`HolidayPost.getSnapshot().overlay.stage === 'certificate'`, 3000, 50);
  await sleep(800);
  const customFront = await desktop.eval(`({ hint: document.querySelector('.hp-face--front .hp-scratch__hint-title').textContent, hintEn: document.querySelector('.hp-face--front .hp-scratch__hint-en').textContent, issued: document.querySelector('.hp-face--front .hp-cert__foot span:last-child b').textContent.trim(), head: document.getElementById('hpCertHeading').textContent, body: document.getElementById('hpCertStage').textContent.replace(/\\s+/g, ' '), scratchRevealed: document.getElementById('hpScratch').classList.contains('is-revealed'), ref: HolidayPost.getSnapshot().coupon.referenceNumber })`);
  await click(desktop, '.hp-cert-controls [data-hp-face-btn="back"]');
  await sleep(950);
  const customBack = await desktop.eval(`({ texts: Array.from(document.querySelectorAll('.hp-face--back .hp-back__text')).map(e => e.textContent), ref: HolidayPost.getSnapshot().coupon.referenceNumber })`);
  check('gift hint stays 小圣诞树 / Little Christmas Tree (no gift config needed); edition name updates above the certificate', customFront.hint === '小圣诞树' && customFront.hintEn === 'Little Christmas Tree' && customFront.head === custom.editionName && customFront.scratchRevealed && !/A Little Winter Surprise/.test(customFront.body), customFront);
  check('custom redemption instructions, expiry text and issue date render verbatim', customBack.texts[0] === custom.redemptionInstructions && customBack.texts[1] === custom.expiryText && customFront.issued === 'Christmas 2026', { customFront, customBack });
  check('changing copy never regenerates the persisted reference', customFront.ref === refFirst && customBack.ref === refFirst, { a: customFront.ref, b: customBack.ref });
  await desktop.shot('desktop-26-custom-back.png');
  await click(desktop, '.hp-cert-controls [data-hp-face-btn="front"]'); await sleep(900);
  await desktop.shot('desktop-27-custom-front.png');
  // enabled:false disables everything cleanly
  await desktop.eval(`(() => { window.HOLIDAY_GIFT_CONFIG = Object.assign({}, window.HOLIDAY_GIFT_CONFIG, { enabled: false }); HolidayPost.syncIdentity(); })()`);
  await sleep(450);
  const disabled = await desktop.eval(`({ navHidden: document.getElementById('hpNavEntry').hidden, active: HolidayPost.getSnapshot().active, overlayOpen: HolidayPost.getSnapshot().overlay.open, overlayHidden: document.getElementById('hpOverlay').hidden })`);
  check('enabled: false quietly removes the nav entry, mounts and closes the overlay', disabled.navHidden && disabled.active === false && disabled.overlayOpen === false && disabled.overlayHidden, disabled);

  const desktopLogs = desktop.logs.slice();
  const desktopExceptions = desktop.exceptions.slice();
  const badLogs = desktopLogs.filter(l => !KNOWN_LOG.some(re => re.test(l)));
  check('no unexpected console errors or warnings during the desktop pass', badLogs.length === 0, badLogs.slice(0, 5));
  check('no uncaught JavaScript exceptions during the desktop pass', desktopExceptions.length === 0, desktopExceptions.slice(0, 3));
  await desktop.close();


  // =========================================================================
  // CLOUD ADAPTER SIMULATION — same module code, fake Firestore surface
  // (never touches the real project; proves sync/merge/single-issuance logic)
  // =========================================================================
  section('Cloud adapter simulation: sync, single issue, canonical reference, second-device restore');
  cloudSim = new Session(CLOUD.port);
  await cloudSim.launch();
  await cloudSim.viewport(1440, 900, false);
  await cloudSim.goto();
  await login(cloudSim, 'her', '0927521');
  await cloudSim.waitFor(`HolidayPost.getSnapshot().sync !== 'connecting'`, 6000);
  await cloudSim.eval(`window.logoutUser()`);
  await sleep(450);
  await cloudSim.eval(mockCloudSource);
  await cloudSim.eval(`window.LoveDiaryCloud = window.__installMockCloud()`);
  await login(cloudSim, 'her', '0927521');
  const simOnline = await cloudSim.waitFor(`HolidayPost.getSnapshot().sync === 'online'`, 4000);
  check('with a reachable adapter the passport reports online sync (not local-only)', simOnline && (await cloudSim.eval(`HolidayPost.getSnapshot().sync`)) === 'online', await cloudSim.eval(`HolidayPost.getSnapshot().sync`));
  check('fresh recipient has an empty cloud collection, zero seals and no coupon', await cloudSim.eval(`Object.keys(window.__mockCloud.stamps).length === 0 && window.__mockCloud.coupon === null && Object.keys(HolidayPost.getSnapshot().stamps).length === 0`));

  await cloudSim.eval(sampleDataScript);
  await sleep(300);
  // memory
  await cloudSim.eval(`window.showPage('photos')`); await sleep(1400);
  await cloudSim.eval(`window.openPhotoModal(0)`); await sleep(650);
  await click(cloudSim, '#hpPhotoFlip'); await sleep(650);
  await click(cloudSim, '#hpPhotoMount .hp-seal');
  await cloudSim.waitFor(`HolidayPost.getSnapshot().stamps.memory > 0`, 1500);
  await sleep(800);
  const cloudMem = await cloudSim.eval(`({ cloudStamp: window.__mockCloud.stamps.memory || null, localCount: Object.keys(HolidayPost.getSnapshot().stamps).length, stored: JSON.parse(localStorage.getItem('love_diary_holiday_post_v1:her') || 'null'), sync: HolidayPost.getSnapshot().sync })`);
  check('collecting a seal writes one idempotent stamp document keyed by recipient + stampId', !!cloudMem.cloudStamp && cloudMem.cloudStamp.stampId === 'memory' && cloudMem.cloudStamp.recipientId === 'her' && cloudMem.localCount === 1 && cloudMem.stored && cloudMem.stored.stamps.memory && cloudMem.sync === 'online', cloudMem);
  await cloudSim.eval(`window.closePhotoModal()`); await sleep(350);
  // wish
  await cloudSim.eval(`window.showPage('wishes')`); await sleep(1400);
  await click(cloudSim, '#hpWishFlip'); await sleep(700);
  await click(cloudSim, '#hpWishMount .hp-seal'); await sleep(850);
  // ritual
  await cloudSim.eval(`window.showPage('milktea')`); await sleep(1400);
  await cloudSim.eval(`window.openMtDetail(0)`); await sleep(750);
  await realClick(cloudSim, '#hpCoasterPull', { bottom: true }); await sleep(700);
  await click(cloudSim, '#hpMilkTeaMount .hp-seal'); await sleep(850);
  await cloudSim.eval(`window.closeMtModal()`); await sleep(400);
  // keepsake
  await cloudSim.eval(`window.showPage('achievements')`); await sleep(1400);
  await realClick(cloudSim, '#hpKeepsakeMount .hp-peek__pull'); await sleep(700);
  await click(cloudSim, '#hpKeepsakeMount .hp-seal'); await sleep(850);
  // melody
  await cloudSim.eval(`window.showPage('christmas')`); await sleep(1600);
  await click(cloudSim, '.tou-index-item--music'); await sleep(1600);
  await realClick(cloudSim, '#hpMelodyMount .hp-peek__pull'); await sleep(700);
  await click(cloudSim, '#hpMelodyMount .hp-seal'); await sleep(950);
  const cloudFive = await cloudSim.eval(`({ count: Object.keys(window.__mockCloud.stamps).length, ids: Object.keys(window.__mockCloud.stamps).sort(), coupon: window.__mockCloud.coupon, navReady: document.getElementById('hpNavEntry').classList.contains('is-ready'), localCoupon: HolidayPost.getSnapshot().coupon, label: document.querySelector('#hpNavEntry .hp-nav-label').textContent })`);
  check('all five seals exist as separate cloud stamp docs and no coupon exists before opening the letter', cloudFive.count === 5 && cloudFive.ids.join(',') === 'keepsake,melody,memory,ritual,wish' && cloudFive.coupon === null && cloudFive.localCoupon === null && cloudFive.navReady && cloudFive.label === '有一封新信', cloudFive);
  await cloudSim.eval(`document.activeElement && document.activeElement.blur && document.activeElement.blur()`);

  await click(cloudSim, '#hpNavEntry');
  await cloudSim.waitFor(`HolidayPost.getSnapshot().overlay.open && HolidayPost.getSnapshot().overlay.stage === 'postoffice'`, 2000);
  await sleep(500);
  await click(cloudSim, '#hpOpenLetter');
  await sleep(350);
  const cloudIssued = await cloudSim.eval(`({ local: HolidayPost.getSnapshot().coupon, cloud: window.__mockCloud.coupon })`);
  check('opening the letter issues one coupon locally and commits the same coupon through the transaction', !!cloudIssued.local && !!cloudIssued.cloud && cloudIssued.cloud.referenceNumber === cloudIssued.local.referenceNumber && cloudIssued.cloud.couponId === cloudIssued.local.couponId && cloudIssued.cloud.recipientId === 'her' && cloudIssued.cloud.status === 'issued' && cloudIssued.cloud.scratchRevealed === false && cloudIssued.local.scratchRevealed === false, cloudIssued);
  await cloudSim.waitFor(`HolidayPost.getSnapshot().overlay.stage === 'certificate'`, 3000, 50);
  await sleep(800);
  const simRef1 = cloudIssued.local.referenceNumber;

  // Keyboard / assistive-tech path: Enter on the scratch button auto-scratches the foil, then commits scratchRevealed.
  await cloudSim.eval(`document.getElementById('hpScratch').focus()`);
  await cloudSim.press('Enter');
  const autoReveal = await cloudSim.waitFor(`HolidayPost.getSnapshot().coupon.scratchRevealed === true`, 2500, 40);
  await sleep(350);
  const cloudReveal = await cloudSim.eval(`({ couponScratch: HolidayPost.getSnapshot().coupon.scratchRevealed, domRevealed: document.getElementById('hpScratch').classList.contains('is-revealed'), cloudScratch: window.__mockCloud.coupon && window.__mockCloud.coupon.scratchRevealed, aria: document.getElementById('hpScratch').getAttribute('aria-label'), hintAriaHidden: document.querySelector('.hp-scratch__hint').getAttribute('aria-hidden'), hint: document.querySelector('.hp-scratch__hint-title').textContent, hintEn: document.querySelector('.hp-scratch__hint-en').textContent, ref: HolidayPost.getSnapshot().coupon.referenceNumber, cloudRef: window.__mockCloud.coupon && window.__mockCloud.coupon.referenceNumber })`);
  check('keyboard Enter auto-scratches the foil to reveal 小圣诞树 / Little Christmas Tree and syncs scratchRevealed on the same coupon', autoReveal && cloudReveal.couponScratch && cloudReveal.domRevealed && cloudReveal.cloudScratch === true && cloudReveal.aria === '小惊喜已揭晓：小圣诞树。' && cloudReveal.hintAriaHidden === null && cloudReveal.hint === '小圣诞树' && cloudReveal.hintEn === 'Little Christmas Tree' && cloudReveal.cloudRef === cloudReveal.ref, cloudReveal);

  // A second device (or a concurrent transaction) already wrote a canonical reference.
  const canonicalRef = simRef1 === 'LHP-AAAA-BBBB' ? 'LHP-CCCC-DDDD' : 'LHP-AAAA-BBBB';
  await cloudSim.eval(`(() => { window.__mockCloud.coupon.referenceNumber = ${JSON.stringify(canonicalRef)}; window.__mockNotify('coupon'); })()`);
  await sleep(400);
  const adopted = await cloudSim.eval(`(() => { const s = HolidayPost.getSnapshot(); const local = JSON.parse(localStorage.getItem('love_diary_holiday_post_v1:her')); const domRefs = [document.querySelector('.hp-face--front .hp-cert__foot span:first-child b').textContent.trim(), document.querySelector('.hp-face--front .hp-cert__stub-ref').textContent.trim()]; const b = document.getElementById('hpScratch'); return { stateRef: s.coupon.referenceNumber, localRef: local.coupon.referenceNumber, domRefs, cloudRef: window.__mockCloud.coupon.referenceNumber, status: s.coupon.status, stateScratch: s.coupon.scratchRevealed, localScratch: local.coupon.scratchRevealed, cloudScratch: window.__mockCloud.coupon.scratchRevealed, domRevealed: b.classList.contains('is-revealed'), hasCanvas: !!b.querySelector('.hp-scratch__foil'), hint: b.querySelector('.hp-scratch__hint-title').textContent, hintEn: b.querySelector('.hp-scratch__hint-en').textContent }; })()`);
  check('a canonical cloud coupon wins once: state, storage and the visible certificate adopt it without re-issuing or losing the scratched hint', adopted.stateRef === canonicalRef && adopted.localRef === canonicalRef && adopted.cloudRef === canonicalRef && adopted.domRefs.every(r => r === canonicalRef) && adopted.status === 'issued' && adopted.stateScratch && adopted.localScratch && adopted.cloudScratch && adopted.domRevealed && !adopted.hasCanvas && adopted.hint === '小圣诞树' && adopted.hintEn === 'Little Christmas Tree', adopted);
  await cloudSim.eval(`HolidayPost.close()`); await sleep(500);

  // Simulate another device: same cloud store, empty local device storage, reload.
  await cloudSim.eval(`localStorage.removeItem('love_diary_holiday_post_v1:her')`);
  await cloudSim.send('Page.navigate', { url: base });
  await cloudSim.send('Page.bringToFront');
  await cloudSim.once('Page.loadEventFired');
  await cloudSim.waitFor(`!!(window.HolidayPost && window.LoveDiaryCloud)`, 15000);
  await sleep(400);
  const freshDeviceBefore = await cloudSim.eval(`({ active: HolidayPost.getSnapshot().active, count: Object.keys(HolidayPost.getSnapshot().stamps).length, coupon: HolidayPost.getSnapshot().coupon })`);
  check('a cleared device starts empty before the cloud adapter is reachable', freshDeviceBefore.active === true && freshDeviceBefore.count === 0 && freshDeviceBefore.coupon === null, freshDeviceBefore);
  await cloudSim.eval(mockCloudSource);
  await cloudSim.eval(`window.LoveDiaryCloud = window.__installMockCloud(); window.dispatchEvent(new Event('online'));`);
  const restored = await cloudSim.waitFor(`HolidayPost.getSnapshot().sync === 'online' && Object.keys(HolidayPost.getSnapshot().stamps).length === 5 && HolidayPost.getSnapshot().coupon`, 5000);
  const deviceRestored = await cloudSim.eval(`(() => { const s = HolidayPost.getSnapshot(); const local = JSON.parse(localStorage.getItem('love_diary_holiday_post_v1:her') || 'null'); return { sync: s.sync, count: Object.keys(s.stamps).length, ref: s.coupon && s.coupon.referenceNumber, status: s.coupon && s.coupon.status, scratch: !!(s.coupon && s.coupon.scratchRevealed), localCount: local ? Object.keys(local.stamps).length : 0, localRef: local && local.coupon && local.coupon.referenceNumber, localScratch: !!(local && local.coupon && local.coupon.scratchRevealed), navLabel: document.querySelector('#hpNavEntry .hp-nav-label').textContent, navIssued: document.getElementById('hpNavEntry').classList.contains('is-issued') }; })()`);
  check('a second device restores all five seals, the same issued coupon and the scratched hint from the cloud', restored && deviceRestored.count === 5 && deviceRestored.ref === canonicalRef && deviceRestored.status === 'issued' && deviceRestored.scratch && deviceRestored.localCount === 5 && deviceRestored.localRef === canonicalRef && deviceRestored.localScratch && deviceRestored.navLabel === '节日邮局' && deviceRestored.navIssued, deviceRestored);
  await click(cloudSim, '#hpNavEntry');
  await cloudSim.waitFor(`HolidayPost.getSnapshot().overlay.open && HolidayPost.getSnapshot().overlay.stage === 'postoffice'`, 2000);
  await sleep(450);
  await click(cloudSim, '#hpOpenLetter');
  await cloudSim.waitFor(`HolidayPost.getSnapshot().overlay.stage === 'certificate'`, 3000, 50);
  await sleep(750);
  const deviceCert = await cloudSim.eval(`(() => { const b = document.getElementById('hpScratch'); return { ref: HolidayPost.getSnapshot().coupon.referenceNumber, dom: [document.querySelector('.hp-face--front .hp-cert__foot span:first-child b').textContent.trim(), document.querySelector('.hp-face--front .hp-cert__stub-ref').textContent.trim()], cloud: window.__mockCloud.coupon.referenceNumber, cloudCount: Object.keys(window.__mockCloud.stamps).length, scratch: HolidayPost.getSnapshot().coupon.scratchRevealed, domRevealed: b.classList.contains('is-revealed'), hasCanvas: !!b.querySelector('.hp-scratch__foil'), hint: b.querySelector('.hp-scratch__hint-title').textContent, hintEn: b.querySelector('.hp-scratch__hint-en').textContent, hintAriaHidden: b.querySelector('.hp-scratch__hint').getAttribute('aria-hidden') }; })()`);
  check('the restored device reveals the certificate with the canonical reference, the already-scratched hint and no second coupon or fresh foil', deviceCert.ref === canonicalRef && deviceCert.dom.every(r => r === canonicalRef) && deviceCert.cloud === canonicalRef && deviceCert.cloudCount === 5 && deviceCert.scratch && deviceCert.domRevealed && !deviceCert.hasCanvas && deviceCert.hint === '小圣诞树' && deviceCert.hintEn === 'Little Christmas Tree' && deviceCert.hintAriaHidden === null, deviceCert);
  const simBadLogs = cloudSim.logs.filter(l => !KNOWN_LOG.some(re => re.test(l)));
  const simExceptions = cloudSim.exceptions.slice();
  check('no unexpected console errors or warnings during the cloud adapter simulation', simBadLogs.length === 0, simBadLogs.slice(0, 5));
  check('no uncaught JavaScript exceptions during the cloud adapter simulation', simExceptions.length === 0, simExceptions.slice(0, 3));
  await cloudSim.close();

  // =========================================================================
  // MOBILE PASS — 390 × 844 (DPR 2, touch) fresh profile
  // =========================================================================
  section('Mobile 390px: fresh recipient, three seals, album and responsive layout');
  mobile = new Session(MOB.port);
  await mobile.launch();
  await mobile.viewport(390, 844, true, 2);
  await mobile.goto();
  await login(mobile, 'her', '0927521');
  await mobile.waitFor(`!document.getElementById('hpNavEntry').hidden`, 4000);
  await mobile.waitFor(`HolidayPost.getSnapshot().sync !== 'connecting'`, 5000);
  await mobile.eval(sampleDataScript);
  await sleep(350);
  const mNav = await mobile.eval(`(() => { const n = document.getElementById('hpNavEntry'); const r = n.getBoundingClientRect(); return { label: document.querySelector('#hpNavEntry .hp-nav-label').textContent, rect: [r.left, r.top, r.right, r.bottom].map(Math.round), fits: r.left >= -1 && r.right <= window.innerWidth + 1, doc: document.documentElement.scrollWidth - window.innerWidth }; })()`);
  check('mobile nav entry fits the 390px viewport without horizontal overflow', mNav.fits && mNav.doc <= 0 && mNav.label === '节日邮局', mNav);

  await mobile.eval(`window.showPage('wishes')`);
  await sleep(1400);
  const mWish0 = await mobile.eval(`(() => { const t = document.getElementById('hpWishFlip'); const r = t.getBoundingClientRect(), p = t.closest('.wish-cover-art').getBoundingClientRect(); return { visible: r.width > 1 && !t.disabled, inside: r.left >= p.left - 1 && r.right <= p.right + 1 && r.bottom <= p.bottom + 1, backHidden: document.getElementById('hpWishBack').hidden, docOverflow: document.documentElement.scrollWidth - window.innerWidth }; })()`);
  check('mobile cover label is a tappable paper tag inside the card; no seal is exposed before flipping', mWish0.visible && mWish0.inside && mWish0.backHidden && mWish0.docOverflow <= 0, mWish0);
  await mobile.shot('mobile-01-wish-tag.png');
  await touchTap(mobile, '#hpWishFlip'); await sleep(700);
  const mWish = await mobile.eval(`(() => { const b = document.querySelector('#hpWishMount .hp-seal'); const r = b.getBoundingClientRect(), p = b.closest('.wish-cover-art').getBoundingClientRect(); return { exists: !!b, label: b.getAttribute('aria-label'), inside: r.left >= p.left - 1 && r.right <= p.right + 1 && r.bottom <= p.bottom + 1, size: [r.width, r.height].map(Math.round), backHidden: document.getElementById('hpWishBack').hidden, docOverflow: document.documentElement.scrollWidth - window.innerWidth }; })()`);
  check('tapping the mobile tag flips it to the bare Wish seal inside the cover card without widening the page', mWish.exists && mWish.label === '收集心愿邮戳' && !mWish.backHidden && mWish.inside && mWish.size[0] >= 40 && mWish.docOverflow <= 0, mWish);
  await mobile.shot('mobile-02-wish-back.png');
  await click(mobile, '#hpWishMount .hp-seal'); await sleep(850);

  await mobile.eval(`window.showPage('photos')`); await sleep(1400);
  await mobile.eval(`window.openPhotoModal(0)`); await sleep(750);
  const mMem0 = await mobile.eval(`(() => { const fl = document.getElementById('hpPhotoFlip'); const r = fl.getBoundingClientRect(); const st = document.getElementById('hpPhotoStage').getBoundingClientRect(); return { visible: r.width > 1 && r.height > 1 && !fl.hidden, inStage: r.left >= st.left - 1 && r.right <= st.right + 1 && r.top >= st.top - 1 && r.bottom <= st.bottom + 1, backHidden: document.getElementById('hpPhotoBack').hidden }; })()`);
  check('mobile photo shows the curled corner inside the photo area with no seal exposed yet', mMem0.visible && mMem0.inStage && mMem0.backHidden, mMem0);
  await mobile.shot('mobile-03-memory-corner.png');
  await touchTap(mobile, '#hpPhotoFlip'); await sleep(650);
  const mMemory = await mobile.eval(`(() => { const b = document.querySelector('#hpPhotoMount .hp-seal'); const m = document.querySelector('.pm-content'); const st = document.getElementById('hpPhotoStage').getBoundingClientRect(); const r = b ? b.getBoundingClientRect() : null, mr = m.getBoundingClientRect(); return { exists: !!b, label: b && b.getAttribute('aria-label'), inside: !!r && r.left >= mr.left - 1 && r.right <= mr.right + 1 && r.top >= st.top - 1 && r.bottom <= st.bottom + 1, backHidden: document.getElementById('hpPhotoBack').hidden, flipped: document.getElementById('hpPhotoStage').classList.contains('is-flipped'), docOverflow: document.getElementById('photoModal').scrollWidth - window.innerWidth }; })()`);
  check('tapping the photo corner flips only the photo; the bare Memory seal sits inside the back without overflow', mMemory.exists && mMemory.label === '收集记忆邮戳' && mMemory.inside && !mMemory.backHidden && mMemory.flipped && mMemory.docOverflow <= 0, mMemory);
  await mobile.shot('mobile-04-memory-back.png');
  await click(mobile, '#hpPhotoMount .hp-seal'); await sleep(850);
  await mobile.eval(`window.closePhotoModal()`); await sleep(350);

  await mobile.eval(`window.showPage('milktea')`); await sleep(1400);
  await mobile.eval(`window.openMtDetail(0)`); await sleep(800);
  const mRitual0 = await mobile.eval(`(() => { const mount = document.getElementById('hpMilkTeaMount'); const m = document.querySelector('.mt-modal-box'); const cpr = mount.getBoundingClientRect(), mr = m.getBoundingClientRect(); const pull = mount.querySelector('#hpCoasterPull'); return { exists: !!mount.querySelector('.hp-coaster'), arcVisible: Math.round(Math.max(0, cpr.bottom - mr.bottom)), pullVisible: !!pull && pull.getBoundingClientRect().width > 1, stampHidden: mount.querySelector('.hp-coaster__stamp').hidden, sealShown: (() => { const b = mount.querySelector('.hp-seal'); return !!(b && b.getBoundingClientRect().width > 1); })(), docOverflow: document.documentElement.scrollWidth - window.innerWidth }; })()`);
  check('mobile milk-tea slip shows a thin coaster arc pressed under its bottom edge; no seal exposed yet', mRitual0.exists && mRitual0.arcVisible > 4 && mRitual0.arcVisible < 40 && mRitual0.pullVisible && mRitual0.stampHidden && !mRitual0.sealShown && mRitual0.docOverflow <= 0, mRitual0);
  await mobile.shot('mobile-05-ritual-peek.png');
  await touchTap(mobile, '#hpCoasterPull', { bottom: true }); await sleep(750);
  const mRitual = await mobile.eval(`(() => { const mount = document.getElementById('hpMilkTeaMount'); const c = mount.querySelector('.hp-coaster'); const b = mount.querySelector('.hp-seal'); const r = b ? b.getBoundingClientRect() : null; const m = document.querySelector('.mt-modal-box'); const mr = m.getBoundingClientRect(); return { out: c.classList.contains('is-out'), pullHidden: document.getElementById('hpCoasterPull').hidden, stampHidden: mount.querySelector('.hp-coaster__stamp').hidden, exists: !!b, label: b && b.getAttribute('aria-label'), sealShown: !!r && r.width > 1 && r.height > 1, sealInViewport: !!r && r.left >= 0 && r.right <= innerWidth + 1 && r.top >= 0 && r.bottom <= innerHeight + 1, box: [mr.left, mr.top, mr.right, mr.bottom].map(Math.round), seal: r ? [r.left, r.top, r.right, r.bottom].map(Math.round) : null }; })()`);
  check('tapping the exposed arc pulls the mobile coaster out with the bare Ritual seal visible and tappable', mRitual.out && mRitual.pullHidden && !mRitual.stampHidden && mRitual.exists && mRitual.label === '收集日常邮戳' && mRitual.sealShown && mRitual.sealInViewport, mRitual);
  await mobile.shot('mobile-06-ritual-pulled.png');
  await click(mobile, '#hpMilkTeaMount .hp-seal'); await sleep(850);
  await mobile.eval(`window.closeMtModal()`); await sleep(420);

  section('Mobile 390px: 3 / 5 passport');
  await click(mobile, '#hpNavEntry');
  await mobile.waitFor(`HolidayPost.getSnapshot().overlay.open && HolidayPost.getSnapshot().overlay.stage === 'passport'`, 2000);
  await sleep(600);
  const mPass3 = await mobile.eval(`({ collected: document.querySelectorAll('#hpPassport .hp-slot.is-collected').length, names: Array.from(document.querySelectorAll('#hpPassport .hp-slot.is-collected .hp-slot__name')).map(e => e.textContent), lit: document.querySelectorAll('.hp-chart__edge-lit.is-on').length, progress: document.querySelector('.hp-star-count').textContent, columns: getComputedStyle(document.querySelector('.hp-book')).gridTemplateColumns, overflow: (() => { const v = document.getElementById('hpViewport'); return { vp: v.scrollWidth - v.clientWidth, doc: document.documentElement.scrollWidth - window.innerWidth }; })() })`);
  check('mobile 3 / 5 passport stacks into a single-page book with 3 / 5 and no horizontal overflow', mPass3.collected === 3 && mPass3.names.join('|') === '记忆|心愿|日常' && mPass3.lit === 3 && mPass3.progress === '3 / 5' && mPass3.overflow.vp <= 0 && mPass3.overflow.doc <= 0, mPass3);
  await mobile.shot('mobile-07-passport-3of5.png');
  await mobile.viewport(390, 1580, true, 2);
  await sleep(350);
  await mobile.shot('mobile-08-passport-3of5-full.png');
  await mobile.viewport(390, 844, true, 2);
  await sleep(300);
  await click(mobile, '#hpClose');
  await mobile.waitFor(`HolidayPost.getSnapshot().overlay.open === false`, 1500);
  await sleep(380);

  section('Mobile 390px: finish the collection & open the letter');
  await mobile.eval(`window.showPage('achievements')`); await sleep(1500);
  const mKeep0 = await mobile.eval(`(() => { const mount = document.getElementById('hpKeepsakeMount'); const pull = mount.querySelector('.hp-peek__pull'); const art = mount.closest('.atlas-cover-art').getBoundingClientRect(); const pr = pull ? pull.getBoundingClientRect() : null; return { pullVisible: !!pr && pr.width > 1 && pr.height > 1, insideCover: !!pr && pr.left >= art.left - 1 && pr.right <= art.right + 1 && pr.top >= art.top - 1 && pr.bottom <= art.bottom + 1, stampHidden: mount.querySelector('.hp-peek__stamp').hidden, sealShown: (() => { const b = mount.querySelector('.hp-seal'); return !!(b && b.getBoundingClientRect().width > 1); })() }; })()`);
  check('mobile achievements page tucks only the perforated stamp edge behind the atlas frame', mKeep0.pullVisible && mKeep0.insideCover && mKeep0.stampHidden && !mKeep0.sealShown, mKeep0);
  await mobile.eval(`document.activeElement && document.activeElement.blur && document.activeElement.blur()`);
  await sleep(120);
  await mobile.shot('mobile-09-keepsake-peek.png');
  await touchTap(mobile, '#hpKeepsakeMount .hp-peek__pull'); await sleep(700);
  const mKeepOut = await mobile.eval(`(() => { const mount = document.getElementById('hpKeepsakeMount'); const b = mount.querySelector('.hp-seal'); const r = b ? b.getBoundingClientRect() : null; return { out: mount.querySelector('.hp-peek').classList.contains('is-out'), sealShown: !!r && r.width > 1 && r.height > 1, label: b && b.getAttribute('aria-label'), insideViewportX: !!r && r.left >= 0 && r.right <= innerWidth + 1 }; })()`);
  check('tapping the mobile stamp edge reveals the bare Keepsake seal', mKeepOut.out && mKeepOut.sealShown && mKeepOut.label === '收集珍藏邮戳' && mKeepOut.insideViewportX, mKeepOut);
  await mobile.shot('mobile-10-keepsake-out.png');
  await click(mobile, '#hpKeepsakeMount .hp-seal'); await sleep(850);

  await mobile.eval(`window.showPage('christmas')`); await sleep(1700);
  await click(mobile, '.tou-index-item--music');
  await mobile.waitFor(`!!window.WinterRibbon && document.querySelector('.tou-view-ribbon')?.classList.contains('is-active') && window.WinterRibbon.getState().layoutReady`, 6000);
  await sleep(1500);
  const mRibbon0 = await mobile.eval(`(() => { const prog = document.querySelector('.wr-program'); const pull = document.querySelector('#hpMelodyMount .hp-peek__pull'); const pr = pull ? pull.getBoundingClientRect() : null; return { programTitle: document.querySelector('.wr-program__title')?.textContent, trackCount: document.querySelectorAll('.wr-program__item').length, pullVisible: !!pr && pr.width > 1 && pr.height > 1, pullInProgram: !!pull && !!pull.closest('.wr-program'), status: window.WinterRibbon.getState().status, docOverflow: document.documentElement.scrollWidth - innerWidth }; })()`);
  check('mobile ribbon view shows the 曲目册 with six tracks and the tucked stamp edge; playback stays manual', mRibbon0.programTitle === '曲目册' && mRibbon0.trackCount === 6 && mRibbon0.pullVisible && mRibbon0.pullInProgram && mRibbon0.status !== 'playing' && mRibbon0.docOverflow <= 0, mRibbon0);
  await mobile.eval(`document.querySelector('.wr-program').scrollIntoView({ block: 'start' })`);
  await sleep(280);
  await mobile.eval(`document.activeElement && document.activeElement.blur && document.activeElement.blur()`);
  await sleep(120);
  await mobile.shot('mobile-11-melody-peek.png');
  await touchTap(mobile, '#hpMelodyMount .hp-peek__pull'); await sleep(700);
  const mRibbonOut = await mobile.eval(`(() => { const b = document.querySelector('#hpMelodyMount .hp-seal'); if (!b) return { exists: false }; const r = b.getBoundingClientRect(); return { exists: true, out: document.querySelector('#hpMelodyMount .hp-peek').classList.contains('is-out'), label: b.getAttribute('aria-label'), sealShown: r.width > 1 && r.height > 1, insideX: r.left >= 0 && r.right <= innerWidth + 1, status: window.WinterRibbon.getState().status }; })()`);
  check('tapping the booklet edge reveals the bare Melody seal within the viewport and starts no music', mRibbonOut.exists && mRibbonOut.out && mRibbonOut.label === '收集旋律邮戳' && mRibbonOut.sealShown && mRibbonOut.insideX && mRibbonOut.status !== 'playing', mRibbonOut);
  await mobile.shot('mobile-12-melody-out.png');
  await click(mobile, '#hpMelodyMount .hp-seal');
  await mobile.waitFor(`Object.keys(HolidayPost.getSnapshot().stamps).length === 5`, 1500);
  await sleep(900);
  check('mobile nav switches to 有一封新信 after the fifth seal without opening anything', await mobile.eval(`document.querySelector('#hpNavEntry .hp-nav-label').textContent === '有一封新信' && HolidayPost.getSnapshot().overlay.open === false && document.getElementById('hpNavEntry').classList.contains('is-ready')`));
  await click(mobile, '#hpNavEntry');
  await mobile.waitFor(`HolidayPost.getSnapshot().overlay.open && HolidayPost.getSnapshot().overlay.stage === 'postoffice'`, 2000);
  await sleep(520);
  await click(mobile, '#hpLookPassport');
  await mobile.waitFor(`HolidayPost.getSnapshot().overlay.stage === 'passport'`, 1500);
  await sleep(600);
  const mPass5 = await mobile.eval(`({ progress: document.querySelector('.hp-star-count').textContent, complete: document.querySelector('.hp-complete-line')?.textContent, goLabel: document.getElementById('hpGoPostOffice')?.textContent.replace(/\\s+/g, ' ').trim(), overflow: document.getElementById('hpViewport').scrollWidth - document.getElementById('hpViewport').clientWidth })`);
  check('mobile 5 / 5 passport reads 集齐了。 and 去邮局 → with no horizontal overflow', mPass5.progress === '5 / 5' && mPass5.complete === '集齐了。' && mPass5.goLabel === '去邮局 →' && mPass5.overflow <= 0, mPass5);
  await mobile.viewport(390, 1700, true, 2);
  await sleep(380);
  await mobile.shot('mobile-13-passport-5of5-full.png');
  await mobile.viewport(390, 844, true, 2);
  await sleep(320);
  await click(mobile, '#hpGoPostOffice');
  await mobile.waitFor(`HolidayPost.getSnapshot().overlay.stage === 'postoffice'`, 1500);
  await sleep(600);
  await mobile.shot('mobile-14-envelope.png');
  const mEnvFit = await mobile.eval(`(() => { const env = document.getElementById('hpEnv').getBoundingClientRect(); const btn = document.getElementById('hpOpenLetter').getBoundingClientRect(); const title = document.getElementById('hpPoTitle').textContent; const to = document.querySelector('.hp-env__to').textContent, from = document.querySelector('.hp-env__from').textContent; return { title, to, from, button: document.getElementById('hpOpenLetter').textContent.trim(), env: [env.left, env.top, env.right, env.bottom].map(Math.round), btn: [btn.left, btn.top, btn.right, btn.bottom].map(Math.round), vpOverflow: document.getElementById('hpViewport').scrollWidth - document.getElementById('hpViewport').clientWidth }; })()`);
  check('mobile envelope reads 有一封新信 with 给 狗狗雅 / 羊羊金 寄 and a ≥44px 拆信 button', mEnvFit.title === '有一封新信' && mEnvFit.to === '给 狗狗雅' && mEnvFit.from === '羊羊金 寄' && mEnvFit.button === '拆信' && mEnvFit.env[0] >= 0 && mEnvFit.env[2] <= 390 && mEnvFit.vpOverflow <= 0 && (mEnvFit.btn[3] - mEnvFit.btn[1]) >= 44, mEnvFit);
  await click(mobile, '#hpOpenLetter');
  await mobile.waitFor(`HolidayPost.getSnapshot().overlay.stage === 'certificate'`, 3000, 50);
  await sleep(950);
  const mCertFront = await mobile.eval(`({ face: HolidayPost.getSnapshot().overlay.face, container: getComputedStyle(document.querySelector('.hp-cert-wrap')).containerType, cert: (() => { const r = document.getElementById('hpCert').getBoundingClientRect(); return [r.left, r.top, r.width, r.height].map(Math.round); })(), faceGrid: getComputedStyle(document.querySelector('.hp-face--front')).gridTemplateColumns, stubDir: getComputedStyle(document.querySelector('.hp-face--front .hp-cert__stub')).flexDirection, ref: HolidayPost.getSnapshot().coupon.referenceNumber, heading: document.getElementById('hpCertHeading').textContent, title: document.querySelector('.hp-face--front .hp-cert__title').textContent, subtitle: document.querySelector('.hp-face--front .hp-cert__subtitle').textContent, micros: Array.from(document.querySelectorAll('.hp-face--front .hp-micro')).map(e => e.textContent.trim()), issued: document.querySelector('.hp-face--front .hp-cert__foot span:last-child b').textContent.trim(), vp: (() => { const v = document.getElementById('hpViewport'); return [v.scrollWidth - v.clientWidth, v.scrollHeight, v.clientHeight]; })() })`);
  check('mobile certificate switches to the portrait layout with a horizontal stub and Chinese front labels', mCertFront.face === 'front' && mCertFront.faceGrid.split(' ').length === 1 && mCertFront.stubDir === 'row' && mCertFront.vp[0] <= 0 && mCertFront.cert[0] >= 0 && mCertFront.cert[0] + mCertFront.cert[2] <= 390 && mCertFront.heading === '冬日礼物券' && mCertFront.title === 'A Gift for You' && mCertFront.subtitle === '圣诞 · 新年礼物券' && mCertFront.micros.join('|') === '赠予|来自|你的小惊喜' && /^\d{4}年\d{1,2}月\d{1,2}日$/.test(mCertFront.issued), mCertFront);
  const mScratch0 = await mobile.eval(`(() => {
    const b = document.getElementById('hpScratch'); const c = b && b.querySelector('.hp-scratch__foil'); const r = c ? c.getBoundingClientRect() : null;
    const face = document.querySelector('.hp-face--front').getBoundingClientRect();
    return { exists: !!b, label: b && b.getAttribute('aria-label'), hasCanvas: !!c, revealed: b && b.classList.contains('is-revealed'), hintHidden: b && b.querySelector('.hp-scratch__hint').getAttribute('aria-hidden'), title: b && b.querySelector('.hp-scratch__hint-title').textContent, en: b && b.querySelector('.hp-scratch__hint-en').textContent, box: r ? [r.left, r.top, r.width, r.height].map(v => Math.round(v * 10) / 10) : null, boxInFace: !!(r && r.left >= face.left - 1 && r.right <= face.right + 1 && r.top >= face.top - 1 && r.bottom <= face.bottom + 1) };
  })()`);
  check('mobile portrait certificate shows the unscratched foil card entirely inside the paper with the Chinese hint hidden beneath', mScratch0.exists && mScratch0.hasCanvas && !mScratch0.revealed && mScratch0.label === '刮开金箔，看看你的小惊喜。' && mScratch0.hintHidden === 'true' && mScratch0.title === '小圣诞树' && mScratch0.en === 'Little Christmas Tree' && mScratch0.boxInFace && mScratch0.box[2] >= 200 && mScratch0.box[3] >= 80, mScratch0);
  const mFrontFit = await mobile.eval(fitCheckScript('.hp-face--front'));
  check('mobile certificate front (with foil card) fits inside the paper without clipping', mFrontFit.bad.length === 0, mFrontFit);
  await mobile.shot('mobile-15-certificate-front-foil.png');

  section('Mobile 390px: touch-scratching the foil');
  const mFoilRect = await scratchRect(mobile);
  await scratchByTouch(mobile, mFoilRect, [0.24, 0.42], { step: 14, settle: 220 });
  const mClear1 = await foilClearFraction(mobile);
  const mPartial = await mobile.eval(`({ revealed: document.getElementById('hpScratch').classList.contains('is-revealed'), couponScratch: HolidayPost.getSnapshot().coupon.scratchRevealed, snapshot: !!sessionStorage.getItem('love_diary_holiday_post_scratch_v1:her'), scrollY: window.scrollY })`);
  check('real touch dragging scratches the foil progressively without jumping to the end', mClear1 > 0.06 && mClear1 < 0.45 && !mPartial.revealed && !mPartial.couponScratch && mPartial.snapshot, { mClear1, mPartial });
  await mobile.shot('mobile-16-certificate-scratching.png');
  for (const rows of [[0.15, 0.32, 0.5, 0.68, 0.84], [0.22, 0.52, 0.78]]) {
    await scratchByTouch(mobile, mFoilRect, rows, { step: 13, settle: 170 });
    if (await mobile.eval(`document.getElementById('hpScratch').classList.contains('is-revealed')`)) break;
  }
  const mScratchDone = await mobile.waitFor(`HolidayPost.getSnapshot().coupon.scratchRevealed === true`, 2500, 50);
  await sleep(1100);
  const mScratchState = await mobile.eval(`(() => { const b = document.getElementById('hpScratch'); const c = b.querySelector('.hp-scratch__foil'); return { revealedClass: b.classList.contains('is-revealed'), aria: b.getAttribute('aria-label'), ariaDisabled: b.getAttribute('aria-disabled'), hintHidden: b.querySelector('.hp-scratch__hint').getAttribute('aria-hidden'), title: b.querySelector('.hp-scratch__hint-title').textContent, en: b.querySelector('.hp-scratch__hint-en').textContent, hasZh: !!b.querySelector('.hp-scratch__hint-zh'), help: document.getElementById('hpScratchHelp').textContent, canvasDisplay: c ? getComputedStyle(c).display : 'removed', couponScratch: HolidayPost.getSnapshot().coupon.scratchRevealed }; })()`);
  check('finishing the touch scratch on mobile reveals 小圣诞树 / Little Christmas Tree and persists scratchRevealed', mScratchDone && mScratchState.revealedClass && mScratchState.hintHidden === null && mScratchState.title === '小圣诞树' && mScratchState.en === 'Little Christmas Tree' && !mScratchState.hasZh && mScratchState.aria === '小惊喜已揭晓：小圣诞树。' && mScratchState.ariaDisabled === 'true' && mScratchState.help === '小惊喜已揭晓。' && mScratchState.canvasDisplay === 'none' && mScratchState.couponScratch, mScratchState);
  const mFrontFitAfter = await mobile.eval(fitCheckScript('.hp-face--front'));
  check('mobile certificate front (hint revealed) fits inside the paper without clipping', mFrontFitAfter.bad.length === 0, mFrontFitAfter);
  await mobile.eval(`document.getElementById('hpCertViewport').scrollIntoView({ block: 'start' })`);
  await sleep(280);
  await mobile.shot('mobile-17-certificate-hint.png');

  await click(mobile, '.hp-cert-controls [data-hp-face-btn="back"]');
  await sleep(1000);
  const mCertBack = await mobile.eval(`({ face: HolidayPost.getSnapshot().overlay.face, flipped: document.getElementById('hpCert').classList.contains('is-back'), title: document.querySelector('.hp-face--back .hp-back__title').textContent, texts: Array.from(document.querySelectorAll('.hp-face--back .hp-back__text')).map(e => e.textContent), hasOld: /This little ticket is yours|No expiration|STATUS/.test(document.querySelector('.hp-face--back').innerText), btns: Array.from(document.querySelectorAll('.hp-cert-controls button')).map(b => { const r = b.getBoundingClientRect(); return { label: b.textContent.replace(/\\s+/g, ' ').trim(), h: Math.round(r.height), inView: r.left >= 0 && r.right <= window.innerWidth + 1 }; }) })`);
  check('mobile 看兑换说明 flips the card to the Chinese back with default redemption and validity', mCertBack.face === 'back' && mCertBack.flipped && mCertBack.title === '兑换说明' && mCertBack.texts[0] === '准备好领取礼物时，把这张券交给羊羊金。' && mCertBack.texts[1] === '长期有效，准备好了随时兑换。' && !mCertBack.hasOld, mCertBack);
  check('mobile controls keep tappable heights (≥ 42px) and stay inside the viewport', mCertBack.btns.every(b => b.h >= 42 && b.inView), mCertBack.btns);
  const mBackFit = await mobile.eval(fitCheckScript('.hp-face--back'));
  check('mobile certificate back text fits inside the paper without clipping', mBackFit.bad.length === 0, mBackFit);
  await mobile.shot('mobile-18-certificate-back.png');
  await click(mobile, '.hp-cert-controls [data-hp-face-btn="front"]');
  await sleep(950);
  await mobile.eval(`document.getElementById('hpViewport').scrollTop = 0`);
  await sleep(250);

  section('Mobile 390px: reduced motion re-open');
  await click(mobile, '#hpBackToEnvelope');
  await mobile.waitFor(`HolidayPost.getSnapshot().overlay.stage === 'postoffice'`, 1500);
  await sleep(500);
  await mobile.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] });
  await sleep(200);
  const refBeforeReduced = await mobile.eval(`HolidayPost.getSnapshot().coupon.referenceNumber`);
  const t0 = Date.now();
  await click(mobile, '#hpOpenLetter');
  const revealed = await mobile.waitFor(`HolidayPost.getSnapshot().overlay.stage === 'certificate'`, 1500, 20);
  const elapsed = Date.now() - t0;
  await sleep(350);
  const reduced = await mobile.eval(`({ face: HolidayPost.getSnapshot().overlay.face, ref: HolidayPost.getSnapshot().coupon.referenceNumber, certVisible: getComputedStyle(document.getElementById('hpCert')).display !== 'none', hint: document.querySelector('.hp-scratch__hint-title').textContent, hintEn: document.querySelector('.hp-scratch__hint-en').textContent, hintVisible: getComputedStyle(document.querySelector('.hp-scratch__hint')).visibility !== 'hidden', scratchClass: document.getElementById('hpScratch').className, hasCanvas: !!document.querySelector('#hpScratch .hp-scratch__foil') })`);
  check('prefers-reduced-motion shortens the envelope reveal to a quick fade', revealed && elapsed < 800, { elapsed });
  check('reduced-motion reveal still lands on the front with the same reference and already-revealed hint 小圣诞树 / Little Christmas Tree', reduced.face === 'front' && reduced.ref === refBeforeReduced && reduced.certVisible && reduced.hint === '小圣诞树' && reduced.hintEn === 'Little Christmas Tree' && reduced.hintVisible && /is-revealed/.test(reduced.scratchClass) && !reduced.hasCanvas, reduced);
  await mobile.send('Emulation.setEmulatedMedia', { features: [] });
  await sleep(200);

  const mobileLogs = mobile.logs.slice();
  const mobileExceptions = mobile.exceptions.slice();
  const badMobileLogs = mobileLogs.filter(l => !KNOWN_LOG.some(re => re.test(l)));
  check('no unexpected console errors or warnings during the mobile pass', badMobileLogs.length === 0, badMobileLogs.slice(0, 5));
  check('no uncaught JavaScript exceptions during the mobile pass', mobileExceptions.length === 0, mobileExceptions.slice(0, 3));
  await mobile.close();

} catch (err) {
  console.error('TEST RUN ERROR:', err && err.stack || err);
  checks.push({ name: 'test harness completed without throwing', ok: false, detail: String(err && err.stack || err) });
  try { if (desktop) await desktop.close(); } catch (e) {}
  try { if (cloudSim) await cloudSim.close(); } catch (e) {}
  try { if (mobile) await mobile.close(); } catch (e) {}
}

const failed = checks.filter(c => !c.ok);
console.log(`\n${checks.length - failed.length}/${checks.length} checks passed`);
if (failed.length) {
  console.log('FAILURES:');
  failed.forEach(f => console.log(' - ' + f.name + (f.detail !== undefined ? ' :: ' + JSON.stringify(f.detail).slice(0, 500) : '')));
}
writeFileSync(path.join(outDir, 'holiday-post-report.json'), JSON.stringify({
  generatedAt: new Date().toISOString(), base, checks, passed: checks.length - failed.length, failed: failed.length
}, null, 2));
process.exit(failed.length ? 1 : 0);
