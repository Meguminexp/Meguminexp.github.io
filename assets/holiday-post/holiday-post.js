/**
 * The Little Holiday Post — a hidden Christmas & New Year gift collection.
 *
 * - Five seals live beside real content (a photo, a wish, a milk-tea note,
 *   the Keepsake Atlas and The Winter Ribbon). Nothing in those pages' data
 *   or behaviour is changed.
 * - Progress belongs to the configured recipient identity only. The sender
 *   never sees seals, the passport or the letter.
 * - Cloud state (when Firestore is reachable):
 *     holiday_post/{recipientId}/stamps/{stampId}   — one doc per seal (idempotent)
 *     holiday_post/{recipientId}/coupons/winter-gift — issued once via transaction
 *   A per-recipient localStorage backup keeps the experience working offline.
 */
import { HOLIDAY_STAMPS, STAMP_IDS, STAMP_MAP, STAMP_TOTAL, GIFT_HINT } from './holiday-stamps.js';

const BASE = 'assets/holiday-post/';
const STORAGE_PREFIX = 'love_diary_holiday_post_v1:';
const SCRATCH_STORE_PREFIX = 'love_diary_holiday_post_scratch_v1:';
const IDENTITY_NAMES = { her: '狗狗雅', his: '羊羊金' };
const REF_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const REF_RE = /^LHP-[A-Z2-9]{4}-[A-Z2-9]{4}$/;
const COUPON_DOC_ID = 'winter-gift';
const NO_EXPIRY = '长期有效，准备好了随时兑换。';
const MEMORY_PHOTO_TITLE = '互相的礼物';
const SCRATCH_REVEAL_THRESHOLD = 0.45;

// ---------------------------------------------------------------------------
// Small utilities
// ---------------------------------------------------------------------------
const $ = (sel, root = document) => root.querySelector(sel);
const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

function esc(value) {
  return String(value == null ? '' : value).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}
function escAttr(value) { return esc(value).replace(/\n/g, ' '); }
function clean(value) { return typeof value === 'string' ? value.trim() : ''; }
function f(n) { return (Math.round(n * 100) / 100).toString(); }

function readRawConfig() {
  const raw = window.HOLIDAY_GIFT_CONFIG;
  return raw && typeof raw === 'object' ? raw : {};
}

/** Resolve config into a complete, safe-to-render object. Empty fields get natural defaults — never invented gifts, amounts or expiry dates. */
function resolveConfig() {
  const raw = readRawConfig();
  const recipientId = raw.recipientId === 'his' ? 'his' : 'her';
  const otherId = recipientId === 'her' ? 'his' : 'her';
  const senderName = clean(raw.senderName) || IDENTITY_NAMES[otherId];
  return {
    enabled: raw.enabled !== false,
    recipientId,
    recipientName: clean(raw.recipientName) || IDENTITY_NAMES[recipientId],
    senderName,
    editionName: clean(raw.editionName) || '冬日礼物券',
    redemptionInstructions: clean(raw.redemptionInstructions) || `准备好领取礼物时，把这张券交给${senderName}。`,
    expiryText: clean(raw.expiryText), // empty string = no expiration, by design
    issueDate: clean(raw.issueDate)
  };
}

let reduceMotionCache = false;
try {
  const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
  reduceMotionCache = mq.matches;
  if (mq.addEventListener) mq.addEventListener('change', (ev) => { reduceMotionCache = ev.matches; });
} catch (e) { /* matchMedia unavailable */ }
function prefersReducedMotion() { return !!reduceMotionCache; }

// ---------------------------------------------------------------------------
// Reference number + storage sanitising
// ---------------------------------------------------------------------------
function randomCode(length) {
  const out = [];
  try {
    const buf = new Uint8Array(length);
    crypto.getRandomValues(buf);
    for (let i = 0; i < length; i++) out.push(REF_ALPHABET[buf[i] % REF_ALPHABET.length]);
  } catch (e) {
    for (let i = 0; i < length; i++) out.push(REF_ALPHABET[Math.floor(Math.random() * REF_ALPHABET.length)]);
  }
  return out.join('');
}
function generateReference() { return `LHP-${randomCode(4)}-${randomCode(4)}`; }

function sanitizeCoupon(raw, recipientId) {
  if (!raw || typeof raw !== 'object') return null;
  if (raw.recipientId && raw.recipientId !== recipientId) return null;
  const ref = clean(raw.referenceNumber).toUpperCase();
  if (!REF_RE.test(ref)) return null;
  const issuedMs = raw.issuedAt ? Date.parse(raw.issuedAt) : NaN;
  if (!Number.isFinite(issuedMs)) return null;
  return {
    couponId: clean(raw.couponId) || `LHP-C-${ref.slice(4)}`,
    referenceNumber: ref,
    recipientId,
    issuedAt: new Date(issuedMs).toISOString(),
    status: raw.status === 'redeemed' ? 'redeemed' : 'issued',
    scratchRevealed: raw.scratchRevealed === true
  };
}
function sanitizeStored(raw, recipientId) {
  const out = { stamps: {}, coupon: null };
  if (!raw || typeof raw !== 'object') return out;
  const stamps = raw.stamps && typeof raw.stamps === 'object' ? raw.stamps : {};
  for (const id of STAMP_IDS) {
    const ts = Number(stamps[id]);
    if (Number.isFinite(ts) && ts > 0) out.stamps[id] = ts;
  }
  out.coupon = sanitizeCoupon(raw.coupon, recipientId);
  return out;
}
function localKey(recipientId) { return STORAGE_PREFIX + recipientId; }
function readLocal(recipientId) {
  try { return sanitizeStored(JSON.parse(localStorage.getItem(localKey(recipientId)) || 'null'), recipientId); }
  catch (e) { return { stamps: {}, coupon: null }; }
}

// ---------------------------------------------------------------------------
// Module state
// ---------------------------------------------------------------------------
let cfg = resolveConfig();
let activeRecipient = false;
let sessionIdentityId = null;
let lastIdentitySig = null;
let sessionToken = 0;
let state = { stamps: {}, coupon: null, sync: 'idle' }; // sync: idle | local | connecting | online
let cloudSession = null; // { token, recipientId, status, remoteStamps, inflight, unsubStamps, unsubCoupon }
let cloudRetryTimer = 0;
let cloudRetryCount = 0;
let couponSyncInFlight = false;
let printHold = false;

let overlayState = { open: false, stage: 'passport', face: 'front', opening: false };
let lastFocus = null;
let overlayCloseTimer = 0;
let revealTimers = [];
const stampTimers = new Map();
let scratchRuntime = null; // active scratch-off card (foil canvas, pointer + keyboard handlers)
let foilNoiseCanvas = null;

// Cached element references (set in init)
let rootEl = null;
let overlayEl = null;
let viewportEl = null;
let stageEl = null;
let passportEl = null;
let postofficeEl = null;
let certStageEl = null;
let liveEl = null;
let navEl = null;
const discoveryUi = { photoIndex: null, photoBack: false, wishOpen: false, ritualOut: false, keepsakeOut: false, melodyOut: false };

// ---------------------------------------------------------------------------
// Derived helpers
// ---------------------------------------------------------------------------
function countStamps() {
  let n = 0;
  for (const id of STAMP_IDS) if (state.stamps[id]) n += 1;
  return n;
}
function isComplete() { return countStamps() >= STAMP_TOTAL; }
function isActiveRecipient() {
  return !!(activeRecipient && window._currentIdentity && window._currentIdentity.id === cfg.recipientId);
}
function wishesExist() {
  return !!(window.appData && Array.isArray(window.appData.wishes) && window.appData.wishes.length > 0);
}
function achievementsExist() {
  return !!(window.appData && Array.isArray(window.appData.achievements) && window.appData.achievements.length > 0);
}
function spreadRef(ref) { return String(ref || '').replace(/-/g, ' '); }

function syncStatusLabel() {
  if (state.sync === 'online') return '已同步';
  if (state.sync === 'connecting') return '同步中…';
  return '本机保存';
}
function syncStatusDetail() {
  if (state.sync === 'online') return '进度与信件已同步到云端。';
  if (state.sync === 'connecting') return '正在连接；此前的进度保存在本机。';
  return '离线或云端不可用，进度暂时保存在本机，恢复后会自动同步。';
}

function issueDateText(coupon) {
  if (cfg.issueDate) return cfg.issueDate;
  const d = new Date(coupon.issuedAt);
  if (isNaN(d.getTime())) return '';
  try {
    return new Intl.DateTimeFormat('zh-CN', { year: 'numeric', month: 'long', day: 'numeric' }).format(d);
  } catch (e) {
    return d.toISOString().slice(0, 10);
  }
}

// ---------------------------------------------------------------------------
// Announcements (polite, never a popup)
// ---------------------------------------------------------------------------
let announceTimer = 0;
function announce(message) {
  if (!liveEl) return;
  liveEl.textContent = '';
  clearTimeout(announceTimer);
  announceTimer = setTimeout(() => { if (liveEl) liveEl.textContent = message; }, 40);
}

// ---------------------------------------------------------------------------
// Persistence: local first, then Firestore
// ---------------------------------------------------------------------------
function persistLocal() {
  if (!activeRecipient) return;
  try {
    localStorage.setItem(localKey(cfg.recipientId), JSON.stringify({
      stamps: state.stamps, coupon: state.coupon, updatedAt: Date.now()
    }));
  } catch (e) { /* private mode / full storage: cloud still works */ }
}

function getCloud() {
  const c = window.LoveDiaryCloud;
  if (!c || !c.db) return null;
  if (typeof c.doc !== 'function' || typeof c.collection !== 'function' || typeof c.onSnapshot !== 'function' || typeof c.setDoc !== 'function' || typeof c.runTransaction !== 'function') return null;
  return c;
}

function teardownCloud() {
  clearTimeout(cloudRetryTimer);
  cloudRetryTimer = 0;
  couponSyncInFlight = false;
  if (cloudSession) {
    try { if (typeof cloudSession.unsubStamps === 'function') cloudSession.unsubStamps(); } catch (e) {}
    try { if (typeof cloudSession.unsubCoupon === 'function') cloudSession.unsubCoupon(); } catch (e) {}
    cloudSession = null;
  }
}

function scheduleCloudRetry() {
  if (!activeRecipient || cloudRetryTimer) return;
  if (cloudRetryCount >= 30) return;
  cloudRetryCount += 1;
  cloudRetryTimer = setTimeout(() => {
    cloudRetryTimer = 0;
    if (!activeRecipient) return;
    if (!getCloud()) { scheduleCloudRetry(); return; }
    startCloudSession();
  }, 250);
}

function scheduleCloudReconnect(ms = 4500) {
  if (!activeRecipient || cloudRetryTimer) return;
  cloudRetryTimer = setTimeout(() => {
    cloudRetryTimer = 0;
    if (!activeRecipient) return;
    if (!getCloud()) return;
    startCloudSession();
  }, ms);
}

function startCloudSession() {
  if (!activeRecipient) return;
  const cloud = getCloud();
  if (!cloud) { scheduleCloudRetry(); return; }
  if (cloudSession && cloudSession.recipientId === cfg.recipientId && cloudSession.token === sessionToken && cloudSession.adapter === cloud && cloudSession.status !== 'offline') return;

  teardownCloud();
  const token = ++sessionToken;
  const recipientId = cfg.recipientId;
  const cs = {
    token, recipientId, adapter: cloud, status: 'connecting', remoteStamps: {}, inflight: new Set(), unsubStamps: null, unsubCoupon: null
  };
  cloudSession = cs;
  state.sync = 'connecting';
  updateSyncNote();

  const setOffline = () => {
    if (sessionToken !== token || cloudSession !== cs) return;
    cs.status = 'offline';
    state.sync = 'local';
    updateSyncNote();
  };

  try {
    const stampsCol = cloud.collection(cloud.db, 'holiday_post', recipientId, 'stamps');
    const couponDoc = cloud.doc(cloud.db, 'holiday_post', recipientId, 'coupons', COUPON_DOC_ID);

    cs.unsubStamps = cloud.onSnapshot(stampsCol, (snap) => {
      if (sessionToken !== token || cloudSession !== cs) return;
      const fromCache = !!(snap.metadata && snap.metadata.fromCache);
      const remote = {};
      snap.docs.forEach((d) => {
        if (!STAMP_IDS.includes(d.id)) return;
        const data = d.data() || {};
        const ts = Number(data.collectedAtMs) || Date.parse(data.collectedAt) || 0;
        if (Number.isFinite(ts) && ts > 0) remote[d.id] = ts;
      });
      cs.remoteStamps = remote;
      cs.status = fromCache ? 'connecting' : 'online';
      let changed = false;
      for (const id of STAMP_IDS) {
        if (remote[id] && !state.stamps[id]) { state.stamps[id] = remote[id]; changed = true; }
      }
      if (changed) {
        persistLocal();
        refreshDiscovery();
        updateNav();
        if (overlayState.open && overlayState.stage === 'passport') renderPassport();
        if (overlayState.open && overlayState.stage === 'postoffice') { resetEnvelope(); }
      }
      state.sync = fromCache ? 'local' : 'online';
      updateSyncNote();
      flushStampsToCloud(cs);
      if (state.coupon) pushCouponToCloud();
    }, (err) => {
      if (sessionToken !== token) return;
      console.warn('[HolidayPost] stamp sync unavailable, using this device:', err && err.code ? err.code : err);
      setOffline();
    });

    cs.unsubCoupon = cloud.onSnapshot(couponDoc, (snap) => {
      if (sessionToken !== token || cloudSession !== cs) return;
      const fromCache = !!(snap.metadata && snap.metadata.fromCache);
      if (cs.status !== 'offline') cs.status = fromCache ? 'connecting' : 'online';
      if (snap.exists()) {
        const remote = sanitizeCoupon({ ...(snap.data() || {}), recipientId }, recipientId);
        if (remote) adoptCoupon(remote, 'cloud');
      } else if (state.coupon) {
        pushCouponToCloud();
      }
      if (!fromCache) { state.sync = 'online'; updateSyncNote(); }
    }, (err) => {
      if (sessionToken !== token) return;
      console.warn('[HolidayPost] coupon sync unavailable, using this device:', err && err.code ? err.code : err);
      setOffline();
    });
  } catch (e) {
    console.warn('[HolidayPost] cloud sync could not start:', e);
    setOffline();
  }
}

function flushStampsToCloud(cs) {
  if (!cs || cs.status !== 'online' || sessionToken !== cs.token) return;
  const cloud = getCloud();
  if (!cloud) return;
  for (const id of STAMP_IDS) {
    if (!state.stamps[id] || cs.remoteStamps[id] || cs.inflight.has(id)) continue;
    const ts = state.stamps[id];
    cs.inflight.add(id);
    const ref = cloud.doc(cloud.db, 'holiday_post', cs.recipientId, 'stamps', id);
    cloud.setDoc(ref, {
      stampId: id, recipientId: cs.recipientId,
      collectedAt: new Date(ts).toISOString(), collectedAtMs: ts
    }, { merge: true }).then(() => {
      cs.inflight.delete(id);
    }).catch((err) => {
      cs.inflight.delete(id);
      if (sessionToken === cs.token) {
        console.warn('[HolidayPost] seal kept on this device for now:', err && err.code ? err.code : err);
        if (cs.status === 'online') { cs.status = 'offline'; state.sync = 'local'; updateSyncNote(); scheduleCloudReconnect(); }
      }
    });
  }
}

function queueCloudStamp(stampId, ts) {
  const cs = cloudSession;
  const cloud = getCloud();
  if (!cs || cs.status !== 'online' || !cloud || sessionToken !== cs.token) return;
  const ref = cloud.doc(cloud.db, 'holiday_post', cs.recipientId, 'stamps', stampId);
  cloud.setDoc(ref, {
    stampId, recipientId: cs.recipientId,
    collectedAt: new Date(ts).toISOString(), collectedAtMs: ts
  }, { merge: true }).then(() => {
    cs.remoteStamps[stampId] = ts;
  }).catch((err) => {
    console.warn('[HolidayPost] seal kept on this device for now:', err && err.code ? err.code : err);
    if (cs.status === 'online') { cs.status = 'offline'; state.sync = 'local'; updateSyncNote(); scheduleCloudReconnect(); }
  });
}

/** Adopt a coupon (from local storage or Firestore). A canonical cloud coupon always wins; otherwise the first local reference is preserved. */
function adoptCoupon(coupon, source) {
  if (!coupon) return;
  const current = state.coupon;
  const localRevealed = !!(current && current.scratchRevealed);
  const merged = { ...coupon, scratchRevealed: !!(coupon.scratchRevealed || localRevealed) };
  const refChanged = !current || current.referenceNumber !== merged.referenceNumber;
  const differs = !current
    || current.referenceNumber !== merged.referenceNumber
    || current.status !== merged.status
    || current.issuedAt !== merged.issuedAt
    || !!current.scratchRevealed !== !!merged.scratchRevealed;
  if (!differs) {
    if (merged.scratchRevealed && source === 'cloud' && !coupon.scratchRevealed) pushScratchRevealToCloud();
    return;
  }
  state.coupon = merged;
  persistLocal();
  updateNav();
  if (overlayState.open && overlayState.stage === 'certificate') {
    renderCertificate();
  } else if (overlayState.open && overlayState.stage === 'passport') {
    renderPassport();
  } else if (overlayState.open && overlayState.stage === 'postoffice') {
    resetEnvelope();
  }
  if (source === 'cloud' && refChanged && merged.referenceNumber) {
    announce(`礼物券已签发，编号 ${spreadRef(merged.referenceNumber)}。`);
  }
  // The hint may have been scratched locally while the cloud coupon was still on its way; keep the reveal and sync it.
  if (merged.scratchRevealed && source === 'cloud' && !coupon.scratchRevealed) pushScratchRevealToCloud();
}

function createLocalCoupon() {
  const now = Date.now();
  return {
    couponId: `LHP-C-${now.toString(36).toUpperCase()}-${randomCode(4)}`,
    referenceNumber: generateReference(),
    recipientId: cfg.recipientId,
    issuedAt: new Date(now).toISOString(),
    status: 'issued',
    scratchRevealed: false
  };
}

/** Persist the scratch-off reveal on the existing coupon document without re-issuing it. */
function pushScratchRevealToCloud() {
  const cs = cloudSession;
  const cloud = getCloud();
  if (!cs || cs.status !== 'online' || sessionToken !== cs.token) return;
  if (!state.coupon || !state.coupon.scratchRevealed) return;
  try {
    const ref = cloud.doc(cloud.db, 'holiday_post', cs.recipientId, 'coupons', COUPON_DOC_ID);
    cloud.setDoc(ref, { scratchRevealed: true }, { merge: true }).catch((err) => {
      console.warn('[HolidayPost] hint reveal will sync later:', err && err.code ? err.code : err);
    });
  } catch (e) { /* local state already saved */ }
}

/** Issue once, locally and instantly, so the envelope animation never waits on the network. The cloud transaction then keeps the first canonical reference. */
function ensureCoupon() {
  if (state.coupon) return state.coupon;
  state.coupon = createLocalCoupon();
  persistLocal();
  updateNav();
  pushCouponToCloud();
  return state.coupon;
}

function pushCouponToCloud() {
  const cs = cloudSession;
  const cloud = getCloud();
  if (!activeRecipient || !state.coupon || !cs || cs.status !== 'online' || sessionToken !== cs.token) return;
  if (couponSyncInFlight) return;
  couponSyncInFlight = true;
  const token = sessionToken;
  const localCoupon = { ...state.coupon };
  let couponRef;
  try {
    couponRef = cloud.doc(cloud.db, 'holiday_post', cs.recipientId, 'coupons', COUPON_DOC_ID);
    cloud.runTransaction(cloud.db, async (tx) => {
      const snap = await tx.get(couponRef);
      if (snap.exists()) return { existing: snap.data() || null };
      tx.set(couponRef, localCoupon);
      return { existing: null, wrote: true };
    }).then((outcome) => {
      if (token !== sessionToken) return;
      couponSyncInFlight = false;
      if (outcome && outcome.existing) {
        const remote = sanitizeCoupon({ ...outcome.existing, recipientId: cs.recipientId }, cs.recipientId);
        if (remote) adoptCoupon(remote, 'cloud');
      } else if (outcome && outcome.wrote) {
        state.sync = 'online';
        updateSyncNote();
      }
    }).catch((err) => {
      couponSyncInFlight = false;
      console.warn('[HolidayPost] letter reference will sync later:', err && err.code ? err.code : err);
      if (token === sessionToken && cs.status === 'online') { cs.status = 'offline'; state.sync = 'local'; updateSyncNote(); scheduleCloudReconnect(); }
    });
  } catch (e) {
    couponSyncInFlight = false;
  }
}

// ---------------------------------------------------------------------------
// Nav entry
// ---------------------------------------------------------------------------
function updateNav() {
  if (!navEl) return;
  if (!activeRecipient) {
    navEl.hidden = true;
    navEl.classList.remove('is-ready', 'is-issued');
    return;
  }
  navEl.hidden = false;
  const count = countStamps();
  const complete = count >= STAMP_TOTAL;
  const issued = !!state.coupon;
  const label = $('.hp-nav-label', navEl);
  const countEl = $('.hp-nav-count', navEl);
  const ready = complete && !issued;
  navEl.classList.toggle('is-ready', ready);
  navEl.classList.toggle('is-issued', issued);

  if (ready) {
    if (label) label.textContent = '有一封新信';
    if (countEl) { countEl.hidden = true; countEl.textContent = ''; }
    navEl.setAttribute('aria-label', '有一封新信 — 打开节日邮局');
    navEl.title = '有一封新信';
  } else if (issued) {
    if (label) label.textContent = '节日邮局';
    if (countEl) { countEl.hidden = true; countEl.textContent = ''; }
    navEl.setAttribute('aria-label', '节日邮局 — 查看你的礼物信');
    navEl.title = '节日邮局';
  } else {
    if (label) label.textContent = '节日邮局';
    if (count > 0) {
      if (countEl) { countEl.hidden = false; countEl.textContent = `${count} / ${STAMP_TOTAL}`; }
      navEl.setAttribute('aria-label', `节日邮局 — 节日邮册，已收集 ${count} / ${STAMP_TOTAL} 枚邮戳`);
    } else {
      if (countEl) { countEl.hidden = true; countEl.textContent = ''; }
      navEl.setAttribute('aria-label', '节日邮局 — 打开节日邮册');
    }
    navEl.title = '节日邮局';
  }
}

// ---------------------------------------------------------------------------
// Discoverable seals — only the stamp itself, no visible labels or copy
// ---------------------------------------------------------------------------
function bareStampMarkup(stamp, collected) {
  const label = collected ? `${stamp.zh}邮戳已收集` : `收集${stamp.zh}邮戳`;
  return `<button type="button" class="hp-seal hp-seal--bare${collected ? ' is-collected' : ''}" data-hp-collect="${stamp.id}" data-hp-variant="bare"${collected ? ' aria-disabled="true"' : ''} aria-label="${escAttr(label)}" style="--hp-tilt:${stamp.tilt}deg">
      <span class="hp-seal__stamp">
        <img src="${stamp.asset}" alt="" aria-hidden="true" draggable="false">
        <span class="hp-seal__ink" aria-hidden="true"></span>
      </span>
    </button>`;
}
function renderBareStamp(mount, stampId) {
  if (!mount) return;
  const stamp = STAMP_MAP[stampId];
  if (!stamp) return;
  const existing = mount.querySelector('.hp-seal');
  if (existing && existing.classList.contains('is-stamping')) return; // let the ink settle
  mount.innerHTML = bareStampMarkup(stamp, !!state.stamps[stampId]);
}
function stampingInside(mount) { return !!(mount && mount.querySelector('.hp-seal.is-stamping')); }

// ---- Memory · only behind the photo titled “互相的礼物” ----
function isMemoryPhoto(photo) {
  return !!(photo && typeof photo.caption === 'string' && photo.caption.includes(MEMORY_PHOTO_TITLE));
}
function memoryPhotoIndex() {
  const photos = Array.isArray(window.photosData) ? window.photosData : [];
  let best = -1, bestKey = Infinity;
  photos.forEach((photo, i) => {
    if (!isMemoryPhoto(photo)) return;
    const ts = Number(photo.timestamp);
    const key = Number.isFinite(ts) && ts > 0 ? ts : i;
    if (best < 0 || key < bestKey) { best = i; bestKey = key; }
  });
  return best;
}
function currentMemoryTarget() {
  if (discoveryUi.photoIndex == null) return null;
  const targetIndex = memoryPhotoIndex();
  if (targetIndex < 0 || targetIndex !== discoveryUi.photoIndex) return null;
  return (window.photosData || [])[targetIndex] || null;
}
function syncMemoryDiscovery() {
  const stage = document.getElementById('hpPhotoStage');
  const flip = document.getElementById('hpPhotoFlip');
  const back = document.getElementById('hpPhotoBack');
  const mount = document.getElementById('hpPhotoMount');
  const eligible = !!(activeRecipient && currentMemoryTarget());
  if (stage) {
    stage.classList.toggle('hp-photo-memory', eligible);
    stage.classList.toggle('is-flipped', eligible && discoveryUi.photoBack);
  }
  if (flip) {
    flip.hidden = !eligible || discoveryUi.photoBack;
    flip.setAttribute('aria-label', '翻到照片背面');
  }
  if (back) back.hidden = !eligible || !discoveryUi.photoBack;
  if (mount) {
    if (!eligible) { mount.innerHTML = ''; mount.hidden = true; }
    else { mount.hidden = false; renderBareStamp(mount, 'memory'); }
  }
}
function toggleMemoryFlip(back, opts = {}) {
  if (!activeRecipient || !currentMemoryTarget()) return;
  discoveryUi.photoBack = !!back;
  syncMemoryDiscovery();
  if (opts.focus) {
    const target = back
      ? (document.querySelector('#hpPhotoMount .hp-seal') || document.getElementById('hpPhotoFlipBack'))
      : document.getElementById('hpPhotoFlip');
    if (target) { try { target.focus({ preventScroll: true }); } catch (e) {} }
  }
}

// ---- Wish · the conservatory label flips to its back ----
function syncWishDiscovery() {
  const art = document.getElementById('hpWishStage');
  const flip = document.getElementById('hpWishFlip');
  const back = document.getElementById('hpWishBack');
  const mount = document.getElementById('hpWishMount');
  const eligible = !!(activeRecipient && wishesExist());
  if (art) {
    art.classList.toggle('hp-wish-eligible', eligible);
    art.classList.toggle('hp-wish-open', eligible && discoveryUi.wishOpen);
  }
  if (flip) {
    flip.disabled = !eligible;
    flip.hidden = eligible && discoveryUi.wishOpen;
    flip.setAttribute('aria-label', eligible ? '翻看标签背面' : 'Wish Conservatory · 种子与压花');
  }
  if (back) back.hidden = !eligible || !discoveryUi.wishOpen;
  if (mount) {
    if (!eligible) { mount.innerHTML = ''; mount.hidden = true; }
    else { mount.hidden = false; renderBareStamp(mount, 'wish'); }
  }
}
function toggleWishTag(open, opts = {}) {
  if (!activeRecipient || !wishesExist()) return;
  discoveryUi.wishOpen = !!open;
  syncWishDiscovery();
  if (opts.focus) {
    const target = open
      ? (document.querySelector('#hpWishMount .hp-seal') || document.getElementById('hpWishFlipBack'))
      : document.getElementById('hpWishFlip');
    if (target) { try { target.focus({ preventScroll: true }); } catch (e) {} }
  }
}

// ---- Little Ritual · coaster tucked under the tasting slip ----
function ritualMarkup() {
  const out = discoveryUi.ritualOut;
  return `<div class="hp-coaster${out ? ' is-out' : ''}${state.stamps.ritual ? ' is-collected' : ''}">
      <span class="hp-coaster__ring" aria-hidden="true"></span>
      <span class="hp-coaster__stain" aria-hidden="true"></span>
      <button type="button" class="hp-coaster__pull" id="hpCoasterPull"${out ? ' hidden' : ''} aria-label="抽出杯垫"><span aria-hidden="true">✦</span></button>
      <div class="hp-coaster__stamp"${out ? '' : ' hidden'}><div class="hp-mount hp-mount--ritual-stamp" id="hpRitualStampMount"></div></div>
    </div>`;
}
function syncRitualDiscovery() {
  const mount = document.getElementById('hpMilkTeaMount');
  if (!mount) return;
  const box = mount.closest('.mt-modal-box');
  const eligible = !!activeRecipient;
  if (box) box.classList.toggle('hp-has-ritual', eligible);
  if (!eligible) { mount.innerHTML = ''; mount.hidden = true; return; }
  mount.hidden = false;
  if (stampingInside(mount)) return;
  mount.innerHTML = ritualMarkup();
  renderBareStamp(document.getElementById('hpRitualStampMount'), 'ritual');
}
function toggleRitualCoaster(out, opts = {}) {
  if (!activeRecipient) return;
  discoveryUi.ritualOut = !!out;
  const mount = document.getElementById('hpMilkTeaMount');
  if (!mount) return;
  const coaster = mount.querySelector('.hp-coaster');
  if (!coaster) { syncRitualDiscovery(); return; }
  coaster.classList.toggle('is-out', discoveryUi.ritualOut);
  const pull = mount.querySelector('#hpCoasterPull');
  const wrap = mount.querySelector('.hp-coaster__stamp');
  if (pull) pull.hidden = discoveryUi.ritualOut;
  if (wrap) wrap.hidden = !discoveryUi.ritualOut;
  if (!state.stamps.ritual) {
    const stamp = mount.querySelector('.hp-seal');
    if (stamp) stamp.setAttribute('aria-hidden', discoveryUi.ritualOut ? 'false' : 'true');
  }
  if (opts.focus) {
    const target = discoveryUi.ritualOut ? mount.querySelector('.hp-seal') : pull;
    if (target) { try { target.focus({ preventScroll: true }); } catch (e) {} }
  }
}

// ---- Keepsake / Melody · perforated stamp edge peeking from behind a frame / booklet ----
function peekMarkup(kind, out) {
  const isKeep = kind === 'keepsake';
  return `<div class="hp-peek hp-peek--${kind}${out ? ' is-out' : ''}${state.stamps[kind] ? ' is-collected' : ''}">
      <button type="button" class="hp-peek__pull" data-hp-peek-pull="${kind}"${out ? ' hidden' : ''} aria-label="${isKeep ? '抽出珍藏邮戳' : '抽出旋律邮戳'}"><span class="hp-teeth" aria-hidden="true"></span></button>
      <div class="hp-peek__stamp"${out ? '' : ' hidden'}><div class="hp-mount hp-mount--peek-stamp" id="hp${isKeep ? 'Keepsake' : 'Melody'}StampMount"></div></div>
    </div>`;
}
function syncKeepsakeDiscovery() {
  const mount = document.getElementById('hpKeepsakeMount');
  if (!mount) return;
  const eligible = !!(activeRecipient && achievementsExist());
  if (!eligible) { mount.innerHTML = ''; mount.hidden = true; return; }
  mount.hidden = false;
  if (stampingInside(mount)) return;
  mount.innerHTML = peekMarkup('keepsake', discoveryUi.keepsakeOut);
  renderBareStamp(document.getElementById('hpKeepsakeStampMount'), 'keepsake');
}
function getMelodyMount() {
  let mount = document.getElementById('hpMelodyMount');
  if (mount) return mount;
  const host = document.querySelector('#winterRibbonRoot .wr-program') || document.querySelector('#winterRibbonRoot .wr-header');
  if (!host) return null;
  mount = document.createElement('div');
  mount.id = 'hpMelodyMount';
  mount.className = 'hp-mount hp-mount--melody';
  (host.querySelector('.wr-program__seam') || host).appendChild(mount);
  return mount;
}
function syncMelodyDiscovery() {
  const mount = getMelodyMount();
  if (!mount) return;
  if (!activeRecipient) { mount.innerHTML = ''; mount.hidden = true; return; }
  mount.hidden = false;
  if (stampingInside(mount)) return;
  mount.innerHTML = peekMarkup('melody', discoveryUi.melodyOut);
  renderBareStamp(document.getElementById('hpMelodyStampMount'), 'melody');
}
function togglePeek(kind, out, opts = {}) {
  if (!activeRecipient) return;
  if (kind === 'keepsake') discoveryUi.keepsakeOut = !!out;
  else if (kind === 'melody') discoveryUi.melodyOut = !!out;
  else return;
  const outer = document.getElementById(kind === 'keepsake' ? 'hpKeepsakeMount' : 'hpMelodyMount');
  if (!outer) return;
  const wrap = outer.querySelector('.hp-peek');
  if (!wrap) { refreshDiscovery(); return; }
  wrap.classList.toggle('is-out', !!out);
  const pull = wrap.querySelector('.hp-peek__pull');
  const box = wrap.querySelector('.hp-peek__stamp');
  if (pull) pull.hidden = !!out;
  if (box) box.hidden = !out;
  if (opts.focus) {
    const target = out ? wrap.querySelector('.hp-seal') : pull;
    if (target) { try { target.focus({ preventScroll: true }); } catch (e) {} }
  }
}

function refreshDiscovery() {
  if (!activeRecipient) { resetDiscoveryUi(); return; }
  syncMemoryDiscovery();
  syncWishDiscovery();
  syncRitualDiscovery();
  syncKeepsakeDiscovery();
  syncMelodyDiscovery();
  updateSyncNote();
}

function resetDiscoveryUi() {
  discoveryUi.photoIndex = null;
  discoveryUi.photoBack = false;
  discoveryUi.wishOpen = false;
  discoveryUi.ritualOut = false;
  discoveryUi.keepsakeOut = false;
  discoveryUi.melodyOut = false;
  const stage = document.getElementById('hpPhotoStage');
  if (stage) stage.classList.remove('hp-photo-memory', 'is-flipped');
  ['hpPhotoFlip', 'hpPhotoBack', 'hpWishBack'].forEach((id) => {
    const el = document.getElementById(id);
    if (el) el.hidden = true;
  });
  const wishFlip = document.getElementById('hpWishFlip');
  if (wishFlip) { wishFlip.disabled = true; wishFlip.hidden = false; wishFlip.setAttribute('aria-label', 'Wish Conservatory · 种子与压花'); }
  const wishArt = document.getElementById('hpWishStage');
  if (wishArt) wishArt.classList.remove('hp-wish-eligible', 'hp-wish-open');
  const box = document.querySelector('.mt-modal-box');
  if (box) box.classList.remove('hp-has-ritual');
  ['hpPhotoMount', 'hpWishMount', 'hpMilkTeaMount', 'hpKeepsakeMount', 'hpMelodyMount'].forEach((id) => {
    const mount = document.getElementById(id);
    if (mount) { mount.innerHTML = ''; mount.hidden = true; }
  });
}

function clearStampTimers() {
  for (const timer of stampTimers.values()) clearTimeout(timer);
  stampTimers.clear();
}

/** Collect a seal. Only the configured recipient can collect; every seal counts exactly once. */
function collectStamp(buttonEl, stampId) {
  if (!isActiveRecipient()) return false;
  const stamp = STAMP_MAP[stampId];
  if (!stamp || !buttonEl) return false;
  if (state.stamps[stampId]) return false; // idempotent: already kept

  const ts = Date.now();
  state.stamps[stampId] = ts;
  persistLocal();

  const count = countStamps();
  const complete = count >= STAMP_TOTAL;

  buttonEl.classList.add('is-stamping', 'is-collected');
  buttonEl.setAttribute('aria-disabled', 'true');
  buttonEl.setAttribute('aria-label', `${stamp.zh}邮戳已收集`);

  updateNav();
  refreshDiscovery(); // re-renders every other seal; the clicked one keeps its ink animation

  announce(complete
    ? '五枚邮戳集齐了，有一封新信在邮局等你。'
    : `${stamp.zh}邮戳已收起，${count} / ${STAMP_TOTAL}。`);

  queueCloudStamp(stampId, ts);

  const timer = setTimeout(() => {
    stampTimers.delete(stampId);
    if (buttonEl && buttonEl.isConnected) buttonEl.classList.remove('is-stamping');
    refreshDiscovery();
    if (overlayState.open && overlayState.stage === 'passport') renderPassport();
  }, prefersReducedMotion() ? 160 : 720);
  stampTimers.set(stampId, timer);

  if (overlayState.open && overlayState.stage === 'passport') renderPassport();
  return true;
}

// ---------------------------------------------------------------------------
// Passport / album
// ---------------------------------------------------------------------------
function starPath(cx, cy, ro, ri, n = 5, rot = -90) {
  const pts = [];
  for (let i = 0; i < n * 2; i++) {
    const a = (rot + i * 180 / n) * Math.PI / 180;
    const r = i % 2 === 0 ? ro : ri;
    pts.push(`${f(cx + r * Math.cos(a))} ${f(cy + r * Math.sin(a))}`);
  }
  return 'M' + pts.join(' L') + ' Z';
}

function sparklePath(cx, cy, r, opacity = 0.8) {
  const q = r * 0.18;
  return `<path d="M${f(cx)} ${f(cy - r)} Q${f(cx + q)} ${f(cy - q)} ${f(cx + r)} ${f(cy)} Q${f(cx + q)} ${f(cy + q)} ${f(cx)} ${f(cy + r)} Q${f(cx - q)} ${f(cy + q)} ${f(cx - r)} ${f(cy)} Q${f(cx - q)} ${f(cy - q)} ${f(cx)} ${f(cy - r)} Z" fill="#C19A5B" opacity="${f(opacity)}"/>`;
}

function chartNodes() {
  const cx = 160, cy = 160, R = 104;
  return HOLIDAY_STAMPS.map((s, i) => {
    const a = (-90 + i * 72) * Math.PI / 180;
    return { ...s, i, x: cx + R * Math.cos(a), y: cy + R * Math.sin(a) };
  });
}

function chartSvg() {
  const nodes = chartNodes();
  const all = countStamps() >= STAMP_TOTAL;
  let guides = '', lit = '', nodeHtml = '', ticks = '';
  for (let k = 0; k < 24; k++) {
    const a = k * Math.PI / 12;
    const r1 = 131, r2 = k % 6 === 0 ? 126 : 128.5;
    ticks += `<line x1="${f(160 + r1 * Math.cos(a))}" y1="${f(160 + r1 * Math.sin(a))}" x2="${f(160 + r2 * Math.cos(a))}" y2="${f(160 + r2 * Math.sin(a))}" stroke="#9A8669" stroke-width="${k % 6 === 0 ? '.9' : '.55'}" opacity=".5"/>`;
  }
  nodes.forEach((n) => {
    const t = nodes[(n.i + 2) % 5];
    guides += `<line class="hp-chart__edge-guide" x1="${f(n.x)}" y1="${f(n.y)}" x2="${f(t.x)}" y2="${f(t.y)}"/>`;
  });
  nodes.forEach((n) => {
    const t = nodes[(n.i + 2) % 5];
    const on = !!state.stamps[n.id];
    lit += `<line class="hp-chart__edge-lit${on ? ' is-on' : ''}" data-stamp="${n.id}" pathLength="1" x1="${f(n.x)}" y1="${f(n.y)}" x2="${f(t.x)}" y2="${f(t.y)}"/>`;
  });
  nodes.forEach((n) => {
    const on = !!state.stamps[n.id];
    nodeHtml += `<g class="hp-chart__node${on ? ' is-on' : ''}" data-stamp="${n.id}" style="--accent:${n.accent}">
      <circle class="hp-chart__halo" cx="${f(n.x)}" cy="${f(n.y)}" r="25"/>
      <circle class="hp-chart__ring" cx="${f(n.x)}" cy="${f(n.y)}" r="16"/>
      <text x="${f(n.x)}" y="${f(n.y + 3.4)}" text-anchor="middle">${n.number}</text>
    </g>`;
  });
  return `<svg viewBox="0 0 320 320" aria-hidden="true" focusable="false">
    <defs>
      <radialGradient id="hpChartGlow" cx=".5" cy=".5" r=".5">
        <stop offset="0" stop-color="#D9B97F" stop-opacity=".4"/><stop offset="1" stop-color="#D9B97F" stop-opacity="0"/>
      </radialGradient>
      <linearGradient id="hpChartGold" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0" stop-color="#EFD8A6"/><stop offset=".5" stop-color="#C49E60"/><stop offset="1" stop-color="#977342"/>
      </linearGradient>
    </defs>
    <circle cx="160" cy="160" r="138" fill="none" stroke="rgba(120,96,70,.26)" stroke-width=".8"/>
    <circle cx="160" cy="160" r="122" fill="none" stroke="rgba(120,96,70,.34)" stroke-width=".9" stroke-dasharray="1.5 6"/>
    ${ticks}
    ${all ? '<circle cx="160" cy="160" r="118" fill="url(#hpChartGlow)"/>' : ''}
    ${guides}${lit}
    <g class="hp-chart__heart${all ? ' is-complete' : ''}">
      <circle cx="160" cy="160" r="29" fill="#F8F0E1" stroke="rgba(120,96,70,.42)" stroke-width=".8" stroke-dasharray="1.5 4"/>
      <path d="${starPath(160, 160, 17, 7.2)}"/>
    </g>
    ${nodeHtml}
    ${sparklePath(40, 62, 3.4)}
    ${sparklePath(282, 92, 2.6, 0.7)}
    ${sparklePath(52, 248, 2.4, 0.65)}
    ${sparklePath(268, 246, 3.6, 0.8)}
  </svg>`;
}

function renderPassport() {
  if (!passportEl) return;
  const count = countStamps();
  const complete = count >= STAMP_TOTAL;
  const active = document.activeElement;
  const focusId = active && active.id && passportEl.contains(active) ? active.id : null;

  const slots = HOLIDAY_STAMPS.map((s) => {
    const has = !!state.stamps[s.id];
    return `<div class="hp-slot${has ? ' is-collected' : ''}" role="listitem" aria-label="${escAttr(s.name)}，${has ? '已收集' : '未找到'}">
        <span class="hp-slot__frame">
          <span class="hp-slot__ghost" aria-hidden="true"></span>
          <img class="hp-slot__stamp" src="${s.asset}" alt="" aria-hidden="true" draggable="false" style="--hp-tilt:${s.tilt}deg">
        </span>
        <span class="hp-slot__cap${has ? '' : ' is-empty'}">
          <span class="hp-slot__no">${s.number}</span>${has ? `<span class="hp-slot__name">${esc(s.zh)}</span>` : ''}
        </span>
      </div>`;
  }).join('');

  passportEl.innerHTML = `
    <header class="hp-passport__masthead">
      <p class="hp-eyebrow">THE LITTLE HOLIDAY POST</p>
      <h2 id="hpPassportTitle">节日邮册</h2>
    </header>
    <div class="hp-book${complete ? ' is-complete' : ''}">
      <div class="hp-page hp-page--left">
        <div class="hp-slots" role="list" aria-label="五枚节日邮戳">${slots}</div>
      </div>
      <div class="hp-page hp-page--right">
        <div class="hp-star-head">
          <span class="hp-star-en">THE WINTER STAR</span>
          <span class="hp-star-count" id="hpPassportProgress">${count} / ${STAMP_TOTAL}</span>
        </div>
        <h3 class="hp-chart-title">冬日星图</h3>
        <div class="hp-chart" role="img" aria-label="冬日星图：已找到 ${count} / ${STAMP_TOTAL} 枚邮戳">${chartSvg()}</div>
        <div class="hp-passport-actions">
          ${complete ? `<p class="hp-complete-line">集齐了。</p><button type="button" class="hp-btn hp-btn--primary" id="hpGoPostOffice">去邮局 <span aria-hidden="true">→</span></button>` : ''}
          <p class="hp-sync-mini" id="hpSyncNote" data-sync="${state.sync}" title="${escAttr(syncStatusDetail())}" aria-label="同步状态：${escAttr(syncStatusLabel())}。${escAttr(syncStatusDetail())}"><i aria-hidden="true"></i><span>${esc(syncStatusLabel())}</span></p>
        </div>
      </div>
    </div>`;

  if (focusId) {
    const again = document.getElementById(focusId);
    if (again && passportEl.contains(again)) { try { again.focus({ preventScroll: true }); } catch (e) {} }
  }
}

function updateSyncNote() {
  const el = document.getElementById('hpSyncNote');
  if (!el) return;
  const label = syncStatusLabel();
  const detail = syncStatusDetail();
  const text = el.querySelector('span');
  if (text) text.textContent = label;
  el.setAttribute('data-sync', state.sync);
  el.setAttribute('title', detail);
  el.setAttribute('aria-label', `同步状态：${label}。${detail}`);
}

// ---------------------------------------------------------------------------
// Post office (envelope)
// ---------------------------------------------------------------------------
function buildPostOffice() {
  if (!postofficeEl) return;
  postofficeEl.innerHTML = `
    <header class="hp-po-head">
      <p class="hp-eyebrow">THE LITTLE HOLIDAY POST</p>
      <h2 id="hpPoTitle">有一封新信</h2>
    </header>
    <div class="hp-po-scene" id="hpPoScene" role="img" aria-label="一只用酒红蜡封封好的奶油色信封，收件人是${escAttr(cfg.recipientName)}，寄件人是${escAttr(cfg.senderName)}。">
      <div class="hp-env" id="hpEnv">
        <div class="hp-env__back" aria-hidden="true"></div>
        <div class="hp-env__sheet" id="hpEnvSheet" aria-hidden="true">
          <div class="hp-env__sheet-inner">
            <img class="hp-env__crest" src="${BASE}stamps/melody.svg" alt="">
            <p class="hp-env__sheet-title">A Gift for You</p>
          </div>
        </div>
        <div class="hp-env__front" aria-hidden="true"></div>
        <div class="hp-env__flap" aria-hidden="true">
          <span class="hp-env__flap-face hp-env__flap-face--outer"></span>
          <span class="hp-env__flap-face hp-env__flap-face--inner"></span>
        </div>
        <div class="hp-env__seal" aria-hidden="true">
          <img class="hp-env__seal-half hp-env__seal-left" src="${BASE}stationery/wax-seal-left.svg" alt="">
          <img class="hp-env__seal-half hp-env__seal-right" src="${BASE}stationery/wax-seal-right.svg" alt="">
        </div>
        <div class="hp-env__address" aria-hidden="true">
          <span class="hp-env__to">给 ${esc(cfg.recipientName)}</span>
          <span class="hp-env__from">${esc(cfg.senderName)} 寄</span>
        </div>
      </div>
    </div>
    <div class="hp-po-actions">
      <button class="hp-btn hp-btn--gold" id="hpOpenLetter" type="button">拆信</button>
      <button class="hp-po-link" id="hpLookPassport" type="button"><span aria-hidden="true">←</span> 翻翻邮册</button>
    </div>`;
}

function clearRevealTimers() {
  revealTimers.forEach(t => clearTimeout(t));
  revealTimers = [];
}

function resetEnvelope() {
  clearRevealTimers();
  overlayState.opening = false;
  const env = document.getElementById('hpEnv');
  if (env) env.classList.remove('is-opening');
  if (postofficeEl) postofficeEl.classList.remove('is-opening');
  const btn = document.getElementById('hpOpenLetter');
  if (btn) { btn.disabled = false; btn.textContent = '拆信'; }
}

function openEnvelope() {
  if (!isActiveRecipient() || !isComplete() || overlayState.stage !== 'postoffice' || overlayState.opening) return;
  overlayState.opening = true;
  const env = document.getElementById('hpEnv');
  const btn = document.getElementById('hpOpenLetter');
  ensureCoupon(); // instant local issuance; cloud keeps one canonical reference
  if (btn) btn.disabled = true;
  if (env) env.classList.add('is-opening');
  if (postofficeEl) postofficeEl.classList.add('is-opening');
  announce('正在拆开信封。');
  const swapMs = prefersReducedMotion() ? 140 : 1420;
  revealTimers.push(setTimeout(() => {
    overlayState.opening = false;
    if (!overlayState.open) return;
    overlayState.face = 'front';
    setStage('certificate', { arriving: true });
    if (state.coupon) announce(`信已拆开。礼物券编号 ${spreadRef(state.coupon.referenceNumber)}。`);
  }, swapMs));
}

// ---------------------------------------------------------------------------
// Gift certificate
// ---------------------------------------------------------------------------
function stubChartSvg() {
  const c = 50, R = 31;
  const nodes = [];
  for (let i = 0; i < 5; i++) {
    const a = (-90 + i * 72) * Math.PI / 180;
    nodes.push([c + R * Math.cos(a), c + R * Math.sin(a)]);
  }
  let lines = '';
  for (let i = 0; i < 5; i++) {
    const a = nodes[i], b = nodes[(i + 2) % 5];
    lines += `<line x1="${f(a[0])}" y1="${f(a[1])}" x2="${f(b[0])}" y2="${f(b[1])}"/>`;
  }
  const dots = nodes.map(([x, y]) => `<circle cx="${f(x)}" cy="${f(y)}" r="2.7" fill="#C7A265" stroke="#8F6F3E" stroke-width=".6"/>`).join('');
  return `<svg class="hp-cert__stub-chart" viewBox="0 0 100 100" aria-hidden="true" focusable="false">
    <circle cx="50" cy="50" r="43" fill="none" stroke="rgba(120,96,70,.38)" stroke-width=".8" stroke-dasharray="1.4 4"/>
    <g fill="none" stroke="#B08B52" stroke-width="1.1" stroke-linecap="round">${lines}</g>
    ${dots}
    <path d="${starPath(50, 50, 6.4, 2.7)}" fill="#B08B52"/>
  </svg>`;
}

function stubMarkup(coupon) {
  return `<aside class="hp-cert__stub" aria-label="票根">
      ${stubChartSvg()}
      <span class="hp-cert__stub-brand" aria-hidden="true">THE LITTLE HOLIDAY POST</span>
      <span class="hp-cert__stub-meta">
        <span class="hp-cert__stub-edition">冬日限定</span>
        <span class="hp-cert__stub-ref">${esc(coupon.referenceNumber)}</span>
      </span>
    </aside>`;
}

// ---------------------------------------------------------------------------
// Realistic gold-foil scratch-off (canvas 2D + pointer events + keyboard path)
// ---------------------------------------------------------------------------
function makeRng(seed) {
  let s = (Number(seed) || 1) >>> 0;
  return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
}

function roundRectPath(ctx, x, y, w, h, r) {
  const rr = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rr, y);
  ctx.arcTo(x + w, y, x + w, y + h, rr);
  ctx.arcTo(x + w, y + h, x, y + h, rr);
  ctx.arcTo(x, y + h, x, y, rr);
  ctx.arcTo(x, y, x + w, y, rr);
  ctx.closePath();
}

function drawTrackedText(ctx, text, cx, y, tracking, fill, shadow) {
  const chars = Array.from(text);
  const widths = chars.map(ch => ctx.measureText(ch).width);
  const total = widths.reduce((a, b) => a + b, 0) + tracking * (chars.length - 1);
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  const paint = (color, dx, dy) => {
    ctx.fillStyle = color;
    let x = cx - total / 2 + dx;
    for (let i = 0; i < chars.length; i++) { ctx.fillText(chars[i], x, y + dy); x += widths[i] + tracking; }
  };
  if (shadow) paint(shadow.color, shadow.dx, shadow.dy);
  paint(fill, 0, 0);
}

function foilNoisePattern(ctx) {
  if (!foilNoiseCanvas) {
    foilNoiseCanvas = document.createElement('canvas');
    foilNoiseCanvas.width = 96; foilNoiseCanvas.height = 96;
    const nctx = foilNoiseCanvas.getContext('2d');
    const img = nctx.createImageData(96, 96);
    const rng = makeRng(20261225);
    for (let i = 0; i < img.data.length; i += 4) {
      const v = rng();
      const bright = v > 0.5;
      img.data[i] = bright ? 255 : 52;
      img.data[i + 1] = bright ? 244 : 36;
      img.data[i + 2] = bright ? 218 : 16;
      img.data[i + 3] = Math.floor(rng() * 66);
    }
    nctx.putImageData(img, 0, 0);
  }
  return ctx.createPattern(foilNoiseCanvas, 'repeat');
}

function foilStar(ctx, cx, cy, r, fillStyle, alpha, rotate = 0) {
  ctx.save();
  ctx.translate(cx, cy); ctx.rotate(rotate); ctx.globalAlpha = alpha; ctx.fillStyle = fillStyle;
  ctx.beginPath();
  for (let i = 0; i < 8; i++) {
    const a = i * Math.PI / 4, rr = i % 2 === 0 ? r : r * 0.26;
    const x = Math.cos(a) * rr, y = Math.sin(a) * rr;
    if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
  }
  ctx.closePath(); ctx.fill(); ctx.restore();
}

/** Paint the metallic scratch-off foil in CSS pixels: brushed gold, microprint, embossed lettering. */
function paintFoil(ctx, w, h, dpr) {
  const rng = makeRng(Math.round(w * 13 + h * 7) || 1);
  const s = clamp(w / 400, 0.66, 1.16);
  ctx.save();
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.globalCompositeOperation = 'source-over';
  ctx.globalAlpha = 1;
  ctx.clearRect(0, 0, w, h);
  const radius = Math.max(4, 7 * Math.min(1, w / 340));
  roundRectPath(ctx, 0, 0, w, h, radius);
  ctx.clip();

  // 1. Brushed metallic base with soft specular bands
  const base = ctx.createLinearGradient(0, 0, w, h);
  base.addColorStop(0, '#D2AE6E');
  base.addColorStop(0.1, '#F5E2B3');
  base.addColorStop(0.24, '#CCA666');
  base.addColorStop(0.4, '#A17C46');
  base.addColorStop(0.52, '#E6C98F');
  base.addColorStop(0.64, '#F8E9C3');
  base.addColorStop(0.79, '#C8A164');
  base.addColorStop(0.92, '#9F7A45');
  base.addColorStop(1, '#DFC08A');
  ctx.fillStyle = base;
  ctx.fillRect(0, 0, w, h);

  let g = ctx.createRadialGradient(w * 0.2, h * 0.08, 0, w * 0.2, h * 0.08, w * 0.66);
  g.addColorStop(0, 'rgba(255,251,235,.62)'); g.addColorStop(0.55, 'rgba(255,244,214,.16)'); g.addColorStop(1, 'rgba(255,244,214,0)');
  ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
  g = ctx.createRadialGradient(w * 0.9, h * 1.02, 0, w * 0.9, h * 1.02, w * 0.62);
  g.addColorStop(0, 'rgba(60,38,12,.28)'); g.addColorStop(1, 'rgba(60,38,12,0)');
  ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
  g = ctx.createLinearGradient(w * 0.06, 0, w * 0.36, h);
  g.addColorStop(0, 'rgba(255,250,235,0)'); g.addColorStop(0.46, 'rgba(255,250,235,.3)'); g.addColorStop(0.6, 'rgba(255,250,235,0)');
  ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
  g = ctx.createLinearGradient(w * 0.62, 0, w * 0.94, h);
  g.addColorStop(0, 'rgba(255,248,226,0)'); g.addColorStop(0.52, 'rgba(255,248,226,.18)'); g.addColorStop(0.68, 'rgba(255,248,226,0)');
  ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);

  // 2. Fine brushed-metal streaks + tactile grain
  const streaks = Math.round(w * 0.62);
  for (let i = 0; i < streaks; i++) {
    const y = rng() * h;
    const x0 = rng() * w * 0.55;
    const len = w * (0.18 + rng() * 0.62);
    const light = rng() > 0.48;
    ctx.strokeStyle = light
      ? `rgba(255,248,226,${(0.035 + rng() * 0.1).toFixed(3)})`
      : `rgba(78,52,20,${(0.03 + rng() * 0.085).toFixed(3)})`;
    ctx.lineWidth = 0.45 + rng() * 0.9;
    ctx.beginPath();
    ctx.moveTo(x0, y);
    ctx.lineTo(x0 + len, y + (rng() - 0.5) * 1.2);
    ctx.stroke();
  }
  const pat = foilNoisePattern(ctx);
  if (pat) {
    ctx.save(); ctx.globalCompositeOperation = 'overlay'; ctx.globalAlpha = 0.5;
    ctx.fillStyle = pat; ctx.fillRect(0, 0, w, h); ctx.restore();
  }

  // 3. Diagonal security microprint — kept to the upper and lower bands so the embossed lettering stays crisp
  ctx.save();
  ctx.translate(w / 2, h / 2);
  ctx.rotate(-0.275);
  ctx.font = `600 ${Math.max(6.2, 7.4 * s).toFixed(1)}px "Cormorant Garamond", Georgia, serif`;
  const micro = 'THE LITTLE HOLIDAY POST  ·  SCRATCH TO REVEAL  ·  ';
  const microW = ctx.measureText(micro).width;
  const span = Math.max(w, h) * 1.3;
  const rowGap = Math.max(20, 23 * s);
  for (let row = -12; row <= 12; row++) {
    const y = row * rowGap + 6;
    if (Math.abs(y) < h * 0.34) continue;
    for (let x = -span; x < span; x += microW) {
      ctx.fillStyle = 'rgba(76,52,22,.19)';
      ctx.fillText(micro, x, y);
      ctx.fillStyle = 'rgba(255,246,220,.13)';
      ctx.fillText(micro, x + 0.6, y + 0.9);
    }
  }
  ctx.restore();

  // 4. Tiny embossed stars
  for (let i = 0; i < Math.round(w / 32); i++) {
    const x = 12 + rng() * (w - 24), y = 10 + rng() * (h - 20), r = 1.6 + rng() * 2.2;
    foilStar(ctx, x + 0.5, y + 0.7, r, 'rgba(255,247,222,.55)', 0.7, rng() * 0.8);
    foilStar(ctx, x, y, r, 'rgba(82,56,23,.42)', 0.78, rng() * 0.8);
  }

  // 5. Letterpress frame + corner studs
  const inset = 6.5 * Math.min(1.15, Math.max(0.72, s));
  const fr = 4 * Math.min(1.1, Math.max(0.72, s));
  roundRectPath(ctx, inset, inset, w - inset * 2, h - inset * 2, Math.max(2, radius - 2.4));
  ctx.lineWidth = 1.1; ctx.strokeStyle = 'rgba(255,246,220,.5)'; ctx.stroke();
  roundRectPath(ctx, inset, inset + 1, w - inset * 2, h - inset * 2 - 1, Math.max(2, radius - 2.4));
  ctx.lineWidth = 1; ctx.strokeStyle = 'rgba(76,52,22,.55)'; ctx.stroke();
  ctx.save();
  ctx.setLineDash([1.2 * s, 3.2 * s]);
  roundRectPath(ctx, inset + fr, inset + fr, w - (inset + fr) * 2, h - (inset + fr) * 2, Math.max(2, radius - 4));
  ctx.lineWidth = 0.8; ctx.strokeStyle = 'rgba(255,246,222,.5)'; ctx.stroke();
  ctx.restore();
  [[inset + fr + 4, inset + fr + 4], [w - inset - fr - 4, inset + fr + 4], [inset + fr + 4, h - inset - fr - 4], [w - inset - fr - 4, h - inset - fr - 4]].forEach(([x, y]) => {
    ctx.save(); ctx.translate(x, y); ctx.rotate(Math.PI / 4);
    ctx.fillStyle = 'rgba(82,56,23,.5)'; ctx.fillRect(-2 * s, -1.2 * s, 4 * s, 4 * s);
    ctx.fillStyle = 'rgba(255,244,214,.6)'; ctx.fillRect(-1.7 * s, -1.7 * s, 3.3 * s, 3.3 * s);
    ctx.restore();
  });

  // 6. Embossed centre lettering
  const dark = 'rgba(70,47,19,.92)';
  const light = 'rgba(255,247,225,.62)';
  const cx = w / 2;
  const ry = h * 0.265;
  ctx.save();
  ctx.strokeStyle = 'rgba(78,53,22,.62)'; ctx.lineWidth = 1 * s; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(cx - 62 * s, ry + 0.8); ctx.lineTo(cx - 15 * s, ry + 0.8); ctx.moveTo(cx + 15 * s, ry + 0.8); ctx.lineTo(cx + 62 * s, ry + 0.8); ctx.stroke();
  ctx.strokeStyle = 'rgba(255,247,224,.62)'; ctx.lineWidth = 0.9 * s;
  ctx.beginPath(); ctx.moveTo(cx - 62 * s, ry); ctx.lineTo(cx - 15 * s, ry); ctx.moveTo(cx + 15 * s, ry); ctx.lineTo(cx + 62 * s, ry); ctx.stroke();
  ctx.restore();
  foilStar(ctx, cx, ry + 0.7, 5.2 * s, 'rgba(255,247,224,.65)', 0.85);
  foilStar(ctx, cx, ry, 5.2 * s, dark, 0.9);

  ctx.font = `600 ${(27 * s).toFixed(1)}px "Songti SC", "STSong", "Noto Serif SC", "SimSun", serif`;
  drawTrackedText(ctx, '刮开看看', cx, h * 0.505, 7 * s, dark, { color: light, dx: 0, dy: 1.4 * s });
  ctx.font = `600 ${(8.6 * s).toFixed(1)}px "Cormorant Garamond", Georgia, 'Times New Roman', serif`;
  drawTrackedText(ctx, 'SCRATCH TO REVEAL', cx, h * 0.635, 2.8 * s, 'rgba(76,52,22,.84)', { color: light, dx: 0, dy: 1 * s });

  const by = h * 0.765;
  ctx.save();
  ctx.strokeStyle = 'rgba(78,53,22,.5)'; ctx.lineWidth = 0.8 * s; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(cx - 28 * s, by + 0.7); ctx.lineTo(cx - 7 * s, by + 0.7); ctx.moveTo(cx + 7 * s, by + 0.7); ctx.lineTo(cx + 28 * s, by + 0.7); ctx.stroke();
  ctx.strokeStyle = 'rgba(255,247,224,.55)';
  ctx.beginPath(); ctx.moveTo(cx - 28 * s, by); ctx.lineTo(cx - 7 * s, by); ctx.moveTo(cx + 7 * s, by); ctx.lineTo(cx + 28 * s, by); ctx.stroke();
  ctx.restore();
  foilStar(ctx, cx, by, 3.8 * s, dark, 0.75);
  ctx.font = `600 ${(6.6 * s).toFixed(1)}px "Cormorant Garamond", Georgia, serif`;
  drawTrackedText(ctx, 'THE LITTLE HOLIDAY POST', cx, h * 0.865, 1.8 * s, 'rgba(76,52,22,.62)', { color: light, dx: 0, dy: 0.8 * s });

  // 7. Faint natural wear + foil edge vignette
  for (let i = 0; i < 7; i++) {
    const x = rng() * w, y = rng() * h, len = (12 + rng() * 40) * s, ang = (rng() - 0.5) * 0.7;
    ctx.save(); ctx.translate(x, y); ctx.rotate(ang);
    ctx.strokeStyle = `rgba(255,246,220,${(0.1 + rng() * 0.12).toFixed(3)})`; ctx.lineWidth = 0.7;
    ctx.beginPath(); ctx.moveTo(-len / 2, 0); ctx.lineTo(len / 2, rng() * 1.5); ctx.stroke();
    ctx.strokeStyle = `rgba(70,46,18,${(0.08 + rng() * 0.1).toFixed(3)})`;
    ctx.beginPath(); ctx.moveTo(-len / 2, 0.8); ctx.lineTo(len / 2, 0.8 + rng() * 1.5); ctx.stroke();
    ctx.restore();
  }
  g = ctx.createLinearGradient(0, 0, 0, h);
  g.addColorStop(0, 'rgba(255,249,231,.22)'); g.addColorStop(0.16, 'rgba(255,249,231,0)');
  g.addColorStop(0.84, 'rgba(58,38,13,0)'); g.addColorStop(1, 'rgba(58,38,13,.22)');
  ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
  ctx.strokeStyle = 'rgba(255,250,236,.62)'; ctx.lineWidth = 1.2;
  roundRectPath(ctx, 0.8, 0.8, w - 1.6, h - 1.6, radius);
  ctx.stroke();
  ctx.restore();
}

function scratchMarkup(coupon) {
  const revealed = !!coupon.scratchRevealed;
  const label = revealed ? `小惊喜已揭晓：${GIFT_HINT.zh}。` : '刮开金箔，看看你的小惊喜。';
  return `<button type="button" class="hp-scratch${revealed ? ' is-revealed' : ''}" id="hpScratch" data-hp-scratch${revealed ? ' aria-disabled="true"' : ''} aria-label="${escAttr(label)}" aria-describedby="hpScratchHelp">
      <span class="hp-scratch__hint"${revealed ? '' : ' aria-hidden="true"'}>
        <img class="hp-scratch__tree" src="${BASE}stationery/hint-tree.svg" alt="" aria-hidden="true" draggable="false">
        <span class="hp-scratch__hint-copy">
          <span class="hp-scratch__hint-title">${esc(GIFT_HINT.zh)}</span>
          <span class="hp-scratch__hint-en">${esc(GIFT_HINT.en)}</span>
        </span>
        <span class="hp-scratch__glint" aria-hidden="true"></span>
        <span class="hp-scratch__spark hp-scratch__spark--a" aria-hidden="true">✦</span>
        <span class="hp-scratch__spark hp-scratch__spark--b" aria-hidden="true">✦</span>
      </span>
      ${revealed ? '' : '<canvas class="hp-scratch__foil" aria-hidden="true"></canvas><span class="hp-scratch__dust" aria-hidden="true"></span>'}
    </button>
    <span class="hp-sr" id="hpScratchHelp">${revealed ? '小惊喜已揭晓。' : '用手指或鼠标刮开金箔，也可以按回车或空格直接揭晓。'}</span>`;
}

function scratchStorageKey() { return SCRATCH_STORE_PREFIX + (cfg.recipientId || 'her'); }
function readScratchSnapshot() {
  try {
    const raw = JSON.parse(sessionStorage.getItem(scratchStorageKey()) || 'null');
    if (raw && state.coupon && raw.couponId === state.coupon.couponId && typeof raw.dataUrl === 'string' && raw.dataUrl.indexOf('data:image/png') === 0) return raw;
  } catch (e) { /* ignore */ }
  return null;
}
function writeScratchSnapshot(dataUrl) {
  if (!state.coupon) return;
  try { sessionStorage.setItem(scratchStorageKey(), JSON.stringify({ couponId: state.coupon.couponId, dataUrl })); } catch (e) { /* ignore */ }
}
function clearScratchSnapshot() {
  try { sessionStorage.removeItem(scratchStorageKey()); } catch (e) { /* ignore */ }
}

function teardownScratch() {
  if (!scratchRuntime) return;
  const rt = scratchRuntime;
  scratchRuntime = null;
  try { rt.destroy(); } catch (e) { /* ignore */ }
}

/** Bind the foil canvas, pointer scratching, crumb particles, keyboard/AT auto-scratch and progress persistence. */
function initScratchCard() {
  teardownScratch();
  if (!state.coupon || state.coupon.scratchRevealed) return;
  const root = document.getElementById('hpScratch');
  const canvas = root && root.querySelector('.hp-scratch__foil');
  const dust = root && root.querySelector('.hp-scratch__dust');
  if (!root || !canvas) return;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) {
    // Extremely old browser without canvas: reveal directly and keep the persisted state truthful.
    state.coupon.scratchRevealed = true;
    persistLocal();
    pushScratchRevealToCloud();
    root.classList.add('is-revealed');
    root.setAttribute('aria-disabled', 'true');
    root.setAttribute('aria-label', `小惊喜已揭晓：${GIFT_HINT.zh}。`);
    const hint = root.querySelector('.hp-scratch__hint');
    if (hint) hint.removeAttribute('aria-hidden');
    return;
  }

  let cssW = 0, cssH = 0, destroyed = false, revealed = false, drawing = false, pointerId = null, foilPainted = false;
  let last = null, strokeCount = 0, nextCheck = 0, nextDustAt = 0, autoRaf = 0, hideTimer = 0, resizeObserver = null, lastPointerAt = -1e9;
  const DPR_CAP = 2.5;
  const brushRadius = () => clamp(cssW * 0.034, 11, 15.5);

  function saveSnapshot() {
    if (destroyed || revealed || strokeCount === 0 || cssW < 40) return;
    try { writeScratchSnapshot(canvas.toDataURL('image/png')); } catch (e) { /* ignore */ }
  }

  function paint() {
    if (destroyed || revealed || cssW < 40 || cssH < 20) return;
    const dpr = clamp(window.devicePixelRatio || 1, 1, DPR_CAP);
    const pw = Math.max(1, Math.round(cssW * dpr));
    const ph = Math.max(1, Math.round(cssH * dpr));
    if (canvas.width !== pw || canvas.height !== ph) { canvas.width = pw; canvas.height = ph; }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    paintFoil(ctx, cssW, cssH, dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    foilPainted = true;
    const snap = readScratchSnapshot();
    if (snap) {
      const img = new Image();
      img.onload = () => {
        if (destroyed || revealed || drawing) return;
        try {
          ctx.save();
          ctx.setTransform(1, 0, 0, 1, 0, 0);
          ctx.globalCompositeOperation = 'source-over';
          ctx.globalAlpha = 1;
          ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
          ctx.restore();
          strokeCount = Math.max(strokeCount, 1);
        } catch (e) { /* ignore */ }
      };
      img.src = snap.dataUrl;
    }
  }

  function measure() {
    const nw = canvas.clientWidth, nh = canvas.clientHeight;
    if (nw < 40 || nh < 20) return false;
    if (Math.abs(nw - cssW) < 1.5 && Math.abs(nh - cssH) < 1.5 && foilPainted) return false;
    if (drawing) return false;
    cssW = nw; cssH = nh;
    paint();
    return true;
  }

  function pointFromEvent(e) {
    const r = canvas.getBoundingClientRect();
    return { x: clamp(e.clientX - r.left, 0, cssW), y: clamp(e.clientY - r.top, 0, cssH) };
  }

  function eraseAt(x, y, strength = 1) {
    const R = brushRadius();
    ctx.save();
    ctx.globalCompositeOperation = 'destination-out';
    ctx.globalAlpha = 1;
    ctx.fillStyle = `rgba(0,0,0,${(0.9 * strength).toFixed(2)})`;
    ctx.beginPath(); ctx.arc(x, y, R, 0, Math.PI * 2); ctx.fill();
    // ragged dry flake lobes around the edge, like foil giving way under a coin
    for (let i = 0; i < 5; i++) {
      const a = Math.random() * Math.PI * 2;
      const d = R * (0.55 + Math.random() * 0.45);
      const rr = R * (0.24 + Math.random() * 0.3);
      ctx.fillStyle = `rgba(0,0,0,${((0.75 + Math.random() * 0.25) * strength).toFixed(2)})`;
      ctx.beginPath(); ctx.arc(x + Math.cos(a) * d, y + Math.sin(a) * d, rr, 0, Math.PI * 2); ctx.fill();
    }
    for (let i = 0; i < 3; i++) {
      const a = Math.random() * Math.PI * 2;
      const d = R * (0.9 + Math.random() * 0.35);
      const rr = R * (0.08 + Math.random() * 0.12);
      ctx.fillStyle = 'rgba(0,0,0,.55)';
      ctx.beginPath(); ctx.arc(x + Math.cos(a) * d, y + Math.sin(a) * d, rr, 0, Math.PI * 2); ctx.fill();
    }
    ctx.restore();
  }

  function eraseSegment(a, b, strength = 1) {
    const R = brushRadius();
    const dx = b.x - a.x, dy = b.y - a.y;
    const dist = Math.hypot(dx, dy);
    const step = Math.max(2.2, R * 0.36);
    const n = Math.max(1, Math.ceil(dist / step));
    for (let i = 1; i <= n; i++) {
      const t = i / n;
      const wob = Math.sin((strokeCount + i) * 1.7) * R * 0.1;
      const px = a.x + dx * t + (dist ? (-dy / dist) * wob : 0);
      const py = a.y + dy * t + (dist ? (dx / dist) * wob : 0);
      eraseAt(px, py, strength);
    }
  }

  function spawnDust(x, y, count = 2) {
    if (!dust) return;
    for (let i = 0; i < count; i++) {
      while (dust.childElementCount > 26 && dust.firstElementChild) dust.removeChild(dust.firstElementChild);
      const s = document.createElement('span');
      const size = 2 + Math.random() * 3.6;
      const dur = 600 + Math.random() * 520;
      s.className = 'hp-scratch__crumb';
      s.style.left = `${x.toFixed(1)}px`;
      s.style.top = `${y.toFixed(1)}px`;
      s.style.width = `${size.toFixed(1)}px`;
      s.style.height = `${(size * (0.6 + Math.random() * 0.5)).toFixed(1)}px`;
      s.style.setProperty('--dx', `${((Math.random() - 0.5) * 46).toFixed(1)}px`);
      s.style.setProperty('--dy', `${(18 + Math.random() * 34).toFixed(1)}px`);
      s.style.setProperty('--rot', `${((Math.random() - 0.5) * 300).toFixed(0)}deg`);
      s.style.setProperty('--dur', `${dur.toFixed(0)}ms`);
      s.style.background = ['#F1D9A4', '#C9A25D', '#A87C3D', '#E4C58A'][Math.floor(Math.random() * 4)];
      dust.appendChild(s);
      setTimeout(() => { if (s.parentNode) s.parentNode.removeChild(s); }, dur + 80);
    }
  }

  function clearedFraction() {
    if (!cssW || !cssH || !canvas.width) return 0;
    let data;
    try { data = ctx.getImageData(0, 0, canvas.width, canvas.height).data; } catch (e) { return 0; }
    const pw = canvas.width, ph = canvas.height, dpr = pw / cssW;
    const inset = Math.round(4 * dpr);
    const step = Math.max(4, Math.round(5 * dpr));
    let total = 0, clear = 0;
    for (let y = inset; y < ph - inset; y += step) {
      for (let x = inset; x < pw - inset; x += step) {
        total++;
        if (data[(y * pw + x) * 4 + 3] < 72) clear++;
      }
    }
    return total ? clear / total : 0;
  }

  function finishReveal(quick) {
    if (destroyed || revealed) return;
    revealed = true;
    drawing = false; pointerId = null; last = null;
    if (autoRaf) { cancelAnimationFrame(autoRaf); autoRaf = 0; }
    clearTimeout(hideTimer);
    clearScratchSnapshot();
    root.classList.remove('is-scratching');
    root.classList.add('is-revealed');
    root.setAttribute('aria-disabled', 'true');
    root.setAttribute('aria-label', `小惊喜已揭晓：${GIFT_HINT.zh}。`);
    const hint = root.querySelector('.hp-scratch__hint');
    if (hint) hint.removeAttribute('aria-hidden');
    const help = document.getElementById('hpScratchHelp');
    if (help) help.textContent = '小惊喜已揭晓。';
    canvas.style.pointerEvents = 'none';
    if (state.coupon && !state.coupon.scratchRevealed) {
      state.coupon.scratchRevealed = true;
      persistLocal();
      pushScratchRevealToCloud();
      announce(`小惊喜揭晓：${GIFT_HINT.zh}（${GIFT_HINT.en}）。`);
    }
    hideTimer = setTimeout(() => {
      if (destroyed) return;
      canvas.style.display = 'none';
      if (dust) dust.innerHTML = '';
    }, quick || prefersReducedMotion() ? 170 : 780);
  }

  function checkProgress() {
    if (destroyed || revealed) return false;
    if (clearedFraction() >= SCRATCH_REVEAL_THRESHOLD) { finishReveal(false); return true; }
    return false;
  }

  function onPointerDown(e) {
    if (destroyed || revealed) return;
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    lastPointerAt = performance.now();
    measure();
    drawing = true; pointerId = e.pointerId;
    last = pointFromEvent(e);
    try { canvas.setPointerCapture(e.pointerId); } catch (err) { /* synthetic pointers have no capture */ }
    eraseAt(last.x, last.y, 0.85);
    strokeCount++;
    spawnDust(last.x, last.y, 2);
    root.classList.add('is-scratching');
    e.preventDefault();
  }

  function onPointerMove(e) {
    if (!drawing || destroyed || revealed) return;
    if (pointerId !== null && e.pointerId !== pointerId) return;
    lastPointerAt = performance.now();
    const p = pointFromEvent(e);
    if (last) eraseSegment(last, p, 1);
    const now = performance.now();
    if (now >= nextDustAt) { nextDustAt = now + 42; spawnDust(p.x, p.y, 2); }
    last = p; strokeCount++;
    if (now >= nextCheck) { nextCheck = now + 130; checkProgress(); }
    e.preventDefault();
  }

  function endStroke(e) {
    if (!drawing) return;
    drawing = false; pointerId = null; last = null;
    root.classList.remove('is-scratching');
    if (e && e.pointerId !== undefined) { try { canvas.releasePointerCapture(e.pointerId); } catch (err) { /* ignore */ } }
    if (destroyed || revealed) return;
    if (!checkProgress()) saveSnapshot();
  }

  function autoScratch() {
    if (destroyed || revealed || autoRaf) return;
    lastPointerAt = performance.now();
    measure();
    if (prefersReducedMotion() || cssW < 40) { finishReveal(true); return; }
    const pts = [];
    const rows = 5;
    for (let r = 0; r < rows; r++) {
      const y = cssH * (0.2 + 0.6 * (r / (rows - 1)));
      const xs = [0.07, 0.3, 0.52, 0.74, 0.93];
      if (r % 2 === 1) xs.reverse();
      xs.forEach(fx => pts.push({ x: cssW * fx, y }));
    }
    const duration = 560, start = performance.now();
    let cursor = 0, prev = null, lastDust = -1e9;
    root.classList.add('is-scratching');
    const frame = (now) => {
      if (destroyed || revealed) return;
      const t = Math.min(1, (now - start) / duration);
      const target = Math.floor(t * (pts.length - 1));
      while (cursor <= target) {
        const p = pts[cursor];
        if (prev) eraseSegment(prev, p, 1); else eraseAt(p.x, p.y, 1);
        if (now - lastDust > 34) { lastDust = now; spawnDust(p.x, p.y, 2); }
        prev = p; cursor++;
      }
      if (t < 1) autoRaf = requestAnimationFrame(frame);
      else { autoRaf = 0; root.classList.remove('is-scratching'); finishReveal(false); }
    };
    autoRaf = requestAnimationFrame(frame);
  }

  function onClick(e) {
    if (destroyed || revealed) return;
    // Swallow the synthetic click that follows every pointer/touch stroke.
    if (performance.now() - lastPointerAt < 900) return;
    // Native keyboard activation (Enter / Space) and most assistive tech send click with detail === 0.
    if (e.detail === 0) { e.preventDefault(); autoScratch(); }
  }

  const onPointerUp = (e) => endStroke(e);
  const onLostCapture = () => endStroke(null);
  const onWinResize = () => { if (!destroyed && !drawing && !revealed) measure(); };

  canvas.addEventListener('pointerdown', onPointerDown, { passive: false });
  canvas.addEventListener('pointermove', onPointerMove, { passive: false });
  canvas.addEventListener('pointerup', onPointerUp);
  canvas.addEventListener('pointercancel', onPointerUp);
  canvas.addEventListener('lostpointercapture', onLostCapture);
  canvas.addEventListener('dragstart', (e) => e.preventDefault());
  root.addEventListener('click', onClick);

  if (typeof ResizeObserver !== 'undefined') {
    resizeObserver = new ResizeObserver(() => { if (!destroyed && !drawing && !revealed) measure(); });
    resizeObserver.observe(canvas);
  }
  window.addEventListener('resize', onWinResize);

  measure();
  requestAnimationFrame(() => { if (!destroyed && !foilPainted) measure(); });
  if (document.fonts && document.fonts.load) {
    try {
      document.fonts.load('600 22px "Cormorant Garamond"').then(() => {
        if (!destroyed && !revealed && strokeCount === 0 && foilPainted && !readScratchSnapshot()) {
          foilPainted = false; cssW = 0; cssH = 0; measure();
        }
      }).catch(() => {});
    } catch (e) { /* ignore */ }
  }

  scratchRuntime = {
    destroy() {
      if (destroyed) return;
      saveSnapshot();
      destroyed = true;
      clearTimeout(hideTimer);
      if (autoRaf) cancelAnimationFrame(autoRaf);
      if (resizeObserver) { try { resizeObserver.disconnect(); } catch (e) {} }
      window.removeEventListener('resize', onWinResize);
      canvas.removeEventListener('pointerdown', onPointerDown);
      canvas.removeEventListener('pointermove', onPointerMove);
      canvas.removeEventListener('pointerup', onPointerUp);
      canvas.removeEventListener('pointercancel', onPointerUp);
      canvas.removeEventListener('lostpointercapture', onLostCapture);
      root.removeEventListener('click', onClick);
      if (dust) dust.innerHTML = '';
    }
  };
}

function frontMarkup(coupon) {
  const issue = issueDateText(coupon);
  return `<div class="hp-face hp-face--front" data-hp-face="front">
      <div class="hp-cert__main">
        <span class="hp-cert__spine" aria-hidden="true"></span>
        <img class="hp-cert__sprig" src="${BASE}stationery/sprig-pine.svg" alt="" aria-hidden="true">
        <header class="hp-cert__top">
          <span class="hp-cert__brand"><span class="hp-cert__star" aria-hidden="true">✦</span> THE LITTLE HOLIDAY POST</span>
        </header>
        <div class="hp-cert__title-wrap">
          <p class="hp-cert__title">A Gift for You</p>
          <p class="hp-cert__subtitle">圣诞 · 新年礼物券</p>
        </div>
        <div class="hp-cert__cols">
          <div class="hp-cert__recipient">
            <p class="hp-micro">赠予</p>
            <p class="hp-cert__name">${esc(cfg.recipientName)}</p>
            <div class="hp-cert__from">
              <p class="hp-micro">来自</p>
              <p class="hp-cert__sender">${esc(cfg.senderName)}</p>
            </div>
            <button type="button" class="hp-cert__turn hp-noprint" data-hp-face-btn="back">看兑换说明 <span aria-hidden="true">↻</span></button>
          </div>
          <div class="hp-cert__gift${coupon.scratchRevealed ? ' is-revealed' : ''}">
            <img class="hp-cert__gift-sprig" src="${BASE}stationery/sprig-holly.svg" alt="" aria-hidden="true">
            <div class="hp-cert__gift-inner">
              <p class="hp-micro hp-micro--gold">你的小惊喜</p>
              ${scratchMarkup(coupon)}
            </div>
            <img class="hp-cert__seal" src="${BASE}stationery/foil-seal.svg" alt="" aria-hidden="true">
          </div>
        </div>
        <footer class="hp-cert__foot">
          <span>编号 <b>${esc(coupon.referenceNumber)}</b></span>
          <span>签发 <b>${esc(issue)}</b></span>
        </footer>
      </div>
      ${stubMarkup(coupon)}
    </div>`;
}

function backMarkup(coupon) {
  const issue = issueDateText(coupon);
  const expiry = cfg.expiryText || NO_EXPIRY;
  return `<div class="hp-face hp-face--back" data-hp-face="back">
      <div class="hp-cert__main hp-cert__main--back">
        <span class="hp-cert__spine" aria-hidden="true"></span>
        <header class="hp-cert__top">
          <span class="hp-cert__brand"><span class="hp-cert__star" aria-hidden="true">✦</span> THE LITTLE HOLIDAY POST</span>
        </header>
        <div class="hp-back">
          <p class="hp-back__title">兑换说明</p>
          <div class="hp-back__grid">
            <div class="hp-back__block">
              <p class="hp-micro">如何兑换</p>
              <p class="hp-back__text">${esc(cfg.redemptionInstructions)}</p>
            </div>
            <div class="hp-back__block">
              <p class="hp-micro">有效期</p>
              <p class="hp-back__text hp-back__text--expiry">${esc(expiry)}</p>
            </div>
          </div>
          <div class="hp-back__seals" aria-hidden="true">
            <span class="hp-back__seals-rule"></span>
            <span class="hp-back__seals-row">${HOLIDAY_STAMPS.map(s => `<img src="${s.asset}" alt="">`).join('')}</span>
            <span class="hp-back__seals-rule"></span>
          </div>
          <button type="button" class="hp-cert__turn hp-cert__turn--back hp-noprint" data-hp-face-btn="front">翻回正面 <span aria-hidden="true">↺</span></button>
        </div>
        <img class="hp-postmark" src="${BASE}stationery/postmark-winter.svg" alt="" aria-hidden="true">
        <footer class="hp-cert__foot hp-cert__foot--back">
          <span>编号 <b>${esc(coupon.referenceNumber)}</b></span>
          <span>签发 <b>${esc(issue)}</b></span>
        </footer>
      </div>
      ${stubMarkup(coupon)}
    </div>`;
}

function certStageMarkup() {
  const face = overlayState.face === 'back' ? 'back' : 'front';
  return `
    <div class="hp-cert-topbar hp-noprint">
      <button type="button" class="hp-link-btn" id="hpBackToEnvelope"><span aria-hidden="true">←</span> 回到信封</button>
      <h2 class="hp-cert-topbar__title" id="hpCertHeading">${esc(cfg.editionName)}</h2>
    </div>
    <div class="hp-cert-wrap">
      <div class="hp-cert-viewport" id="hpCertViewport" data-face="${face}">
        <div class="hp-cert${face === 'back' ? ' is-back' : ''}" id="hpCert">
          ${frontMarkup(state.coupon)}
          ${backMarkup(state.coupon)}
        </div>
      </div>
      <div class="hp-cert-controls hp-noprint">
        <div class="hp-seg" role="group" aria-label="礼物券正反面">
          <button type="button" class="hp-seg__btn" data-hp-face-btn="front" aria-pressed="${face === 'front'}">看正面</button>
          <button type="button" class="hp-seg__btn" data-hp-face-btn="back" aria-pressed="${face === 'back'}">看兑换说明</button>
        </div>
        <button type="button" class="hp-btn hp-btn--paper" id="hpPrintBtn">
          <svg viewBox="0 0 20 20" width="15" height="15" aria-hidden="true" focusable="false"><path d="M5 7V2.8h10V7M5 14H3.2A1.2 1.2 0 0 1 2 12.8V8.2A1.2 1.2 0 0 1 3.2 7h13.6A1.2 1.2 0 0 1 18 8.2v4.6a1.2 1.2 0 0 1-1.2 1.2H15M5 11.5h10v5.7H5z" fill="none" stroke="currentColor" stroke-width="1.25" stroke-linejoin="round" stroke-linecap="round"/><circle cx="15.2" cy="9.2" r=".7" fill="currentColor"/></svg>
          打印 / 存为 PDF
        </button>
      </div>
    </div>`;
}

function applyFaceDom() {
  const cert = document.getElementById('hpCert');
  if (!cert) return;
  const face = overlayState.face === 'back' ? 'back' : 'front';
  cert.classList.toggle('is-back', face === 'back');
  const vp = document.getElementById('hpCertViewport');
  if (vp) vp.setAttribute('data-face', face);
  cert.querySelectorAll('.hp-face').forEach((el) => {
    const on = el.getAttribute('data-hp-face') === face;
    el.toggleAttribute('inert', !on);
    if (on) el.removeAttribute('aria-hidden'); else el.setAttribute('aria-hidden', 'true');
  });
  document.querySelectorAll('.hp-cert-controls [data-hp-face-btn]').forEach((b) => {
    b.setAttribute('aria-pressed', b.getAttribute('data-hp-face-btn') === face ? 'true' : 'false');
  });
}

function renderCertificate(opts = {}) {
  if (!certStageEl || !state.coupon) return;
  const active = document.activeElement;
  const focusFace = active && active.getAttribute && active.getAttribute('data-hp-face-btn') && certStageEl.contains(active)
    ? active.getAttribute('data-hp-face-btn') : null;
  teardownScratch();
  certStageEl.classList.remove('is-arriving');
  certStageEl.innerHTML = certStageMarkup();
  applyFaceDom();
  initScratchCard();
  if (opts.arriving) { void certStageEl.offsetWidth; certStageEl.classList.add('is-arriving'); }
  if (focusFace) {
    const b = certStageEl.querySelector(`.hp-cert-controls [data-hp-face-btn="${focusFace}"]`);
    if (b) { try { b.focus({ preventScroll: true }); } catch (e) {} }
  }
}

function setFace(face, opts = {}) {
  if (face !== 'front' && face !== 'back') return;
  if (overlayState.stage !== 'certificate' || !document.getElementById('hpCert')) return;
  const changed = overlayState.face !== face;
  overlayState.face = face;
  applyFaceDom();
  if (opts.focusControl) {
    const b = document.querySelector(`.hp-cert-controls [data-hp-face-btn="${face}"]`);
    if (b) { try { b.focus({ preventScroll: true }); } catch (e) {} }
  }
  if (changed) {
    announce(face === 'front' ? '正在显示礼物券正面。' : '正在显示兑换说明。');
  }
}

// ---------------------------------------------------------------------------
// Overlay open / close / focus
// ---------------------------------------------------------------------------
function clearRevealState() {
  clearRevealTimers();
  overlayState.opening = false;
  const env = document.getElementById('hpEnv');
  if (env) env.classList.remove('is-opening');
  if (postofficeEl) postofficeEl.classList.remove('is-opening');
}

function openOverlay(stage) {
  if (!isActiveRecipient()) return;
  if (!stage) stage = isComplete() ? 'postoffice' : 'passport';
  if (!isComplete() && stage !== 'passport') stage = 'passport';
  if (stage === 'certificate' && !state.coupon) stage = 'postoffice';

  if (!overlayState.open) {
    clearTimeout(overlayCloseTimer);
    lastFocus = document.activeElement && document.activeElement.focus ? document.activeElement : null;
    overlayState.open = true;
    overlayState.face = 'front';
    overlayState.opening = false;
    clearRevealState();
    renderPassport();
    buildPostOffice();
    if (state.coupon) {
      teardownScratch();
      certStageEl.innerHTML = certStageMarkup();
      applyFaceDom();
      initScratchCard();
    }
    overlayEl.hidden = false;
    void overlayEl.offsetWidth;
    overlayEl.classList.add('is-open');
    document.documentElement.classList.add('hp-lock');
    document.addEventListener('keydown', onOverlayKeydown, true);
    try { viewportEl.focus({ preventScroll: true }); } catch (e) {}
    // If sync had failed earlier, quietly try again now (no disruption if offline).
    if (activeRecipient && (!cloudSession || cloudSession.status === 'offline')) { cloudRetryCount = 0; startCloudSession(); }
  }
  setStage(stage, { initial: true });
}

function closeOverlay(opts = {}) {
  if (!overlayState.open) return;
  overlayState.open = false;
  clearRevealState();
  teardownScratch();
  document.removeEventListener('keydown', onOverlayKeydown, true);
  overlayEl.classList.remove('is-open');
  document.documentElement.classList.remove('hp-lock');
  const finish = () => {
    if (overlayState.open) return;
    overlayEl.hidden = true;
    if (rootEl) rootEl.removeAttribute('data-print');
  };
  clearTimeout(overlayCloseTimer);
  if (opts.immediate) finish();
  else overlayCloseTimer = setTimeout(finish, 280);

  if (opts.restoreFocus !== false) {
    const nav = navEl;
    const target = (lastFocus && lastFocus.isConnected && lastFocus.focus && lastFocus !== document.body) ? lastFocus : nav;
    const delay = opts.immediate ? 0 : 300;
    setTimeout(() => {
      if (overlayState.open) return;
      if (target && target.isConnected && target.focus) { try { target.focus({ preventScroll: true }); } catch (e) {} }
    }, delay);
  }
}

function setStage(stage, opts = {}) {
  if (!overlayState.open) return;
  if (!isComplete() && stage !== 'passport') stage = 'passport';
  if (stage === 'certificate' && !state.coupon) stage = 'postoffice';
  if (stage !== 'certificate') teardownScratch();
  if (stage === 'passport' || stage === 'postoffice') clearRevealState();
  overlayState.stage = stage;
  if (stageEl) stageEl.setAttribute('data-stage', stage);
  if (passportEl) passportEl.hidden = stage !== 'passport';
  if (postofficeEl) postofficeEl.hidden = stage !== 'postoffice';
  if (certStageEl) certStageEl.hidden = stage !== 'certificate';

  if (stage === 'passport') {
    renderPassport();
    viewportEl.setAttribute('aria-labelledby', 'hpPassportTitle');
  } else if (stage === 'postoffice') {
    resetEnvelope();
    viewportEl.setAttribute('aria-labelledby', 'hpPoTitle');
  } else {
    overlayState.face = overlayState.face === 'back' ? 'back' : 'front';
    renderCertificate({ arriving: !!opts.arriving });
    viewportEl.setAttribute('aria-labelledby', 'hpCertHeading');
  }
  if (viewportEl) viewportEl.scrollTop = 0;

  if (!opts.initial) {
    if (stage === 'postoffice') {
      const btn = document.getElementById('hpOpenLetter');
      if (btn) { try { btn.focus({ preventScroll: true }); } catch (e) {} }
    } else if (stage === 'certificate') {
      if (opts.arriving) {
        // Let the newly revealed certificate be admired; the polite live region announces it.
        try { viewportEl.focus({ preventScroll: true }); } catch (e) {}
      } else {
        const btn = certStageEl.querySelector('.hp-cert-controls [data-hp-face-btn][aria-pressed="true"]');
        if (btn) { try { btn.focus({ preventScroll: true }); } catch (e) {} }
      }
    } else if (stage === 'passport') {
      try { viewportEl.focus({ preventScroll: true }); } catch (e) {}
    }
  }
}

function getFocusable() {
  if (!overlayEl) return [];
  return $$('button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])', overlayEl).filter((el) => {
    if (el.disabled) return false;
    if (el.closest('[hidden]') || el.closest('[inert]')) return false;
    if (el.getAttribute('aria-disabled') === 'true') return false;
    const rects = el.getClientRects();
    if (!rects || rects.length === 0) return false;
    return getComputedStyle(el).visibility !== 'hidden';
  });
}

function onOverlayKeydown(e) {
  if (!overlayState.open) return;
  if (e.key === 'Escape') {
    e.preventDefault();
    e.stopPropagation();
    closeOverlay();
    return;
  }
  if (e.key !== 'Tab') return;
  const list = getFocusable();
  if (!list.length) { e.preventDefault(); viewportEl.focus(); return; }
  const first = list[0], last = list[list.length - 1];
  const active = document.activeElement;
  if (e.shiftKey) {
    if (active === first || active === viewportEl || !overlayEl.contains(active)) { e.preventDefault(); last.focus(); }
  } else if (active === last) {
    e.preventDefault(); first.focus();
  } else if (active === viewportEl) {
    e.preventDefault(); first.focus();
  }
}

// ---------------------------------------------------------------------------
// Printing
// ---------------------------------------------------------------------------
function onBeforePrint() {
  if (!rootEl) return;
  if (overlayState.open && overlayState.stage === 'certificate') rootEl.setAttribute('data-print', 'cert');
}
function onAfterPrint() {
  if (!rootEl) return;
  if (!printHold) rootEl.removeAttribute('data-print');
}
function printCertificate() {
  if (!overlayState.open || overlayState.stage !== 'certificate' || !rootEl) return;
  rootEl.setAttribute('data-print', 'cert');
  printHold = true;
  try { window.print(); } catch (e) { console.warn('[HolidayPost] print was not available:', e); }
  printHold = false;
  setTimeout(() => {
    if (!printHold && rootEl && rootEl.getAttribute('data-print') === 'cert') rootEl.removeAttribute('data-print');
  }, 900);
}

// ---------------------------------------------------------------------------
// Identity lifecycle
// ---------------------------------------------------------------------------
function syncIdentity() {
  const nextCfg = resolveConfig();
  const identity = window._currentIdentity;
  const identityId = identity && identity.id ? identity.id : null;
  const nextActive = !!(nextCfg.enabled && identityId && identityId === nextCfg.recipientId);
  const sig = JSON.stringify([nextCfg, identityId, nextActive]);
  if (sig === lastIdentitySig) return;
  lastIdentitySig = sig;
  cfg = nextCfg;

  const sameRecipient = nextActive && activeRecipient && sessionIdentityId === identityId;
  if (sameRecipient) {
    // Only copy/config changed: keep the live session, refresh visible copy.
    renderPassport();
    if (overlayState.open && overlayState.stage === 'postoffice') { buildPostOffice(); resetEnvelope(); }
    if (overlayState.open && overlayState.stage === 'certificate') { renderCertificate(); }
    refreshDiscovery();
    updateNav();
    return;
  }

  teardownCloud();
  clearStampTimers();
  teardownScratch();
  if (overlayState.open) closeOverlay({ immediate: true, restoreFocus: false });
  clearRevealState();
  activeRecipient = nextActive;
  sessionIdentityId = nextActive ? identityId : null;
  cloudRetryCount = 0;
  state = { stamps: {}, coupon: null, sync: 'idle' };

  if (!nextActive) {
    resetDiscoveryUi();
    updateNav();
    return;
  }

  const stored = readLocal(identityId);
  state.stamps = stored.stamps;
  state.coupon = stored.coupon;
  state.sync = 'connecting';
  resetDiscoveryUi();
  refreshDiscovery();
  updateNav();
  startCloudSession();
}

// ---------------------------------------------------------------------------
// DOM construction & events
// ---------------------------------------------------------------------------
function overlaySkeleton() {
  return `<div class="hp-overlay" id="hpOverlay" hidden>
      <div class="hp-backdrop" aria-hidden="true"></div>
      <div class="hp-viewport" id="hpViewport" role="dialog" aria-modal="true" aria-labelledby="hpPassportTitle" tabindex="-1">
        <button class="hp-close" id="hpClose" type="button" aria-label="关闭节日邮局"><span aria-hidden="true">×</span></button>
        <div class="hp-stage" id="hpStage" data-stage="passport">
          <section class="hp-passport" id="hpPassport" aria-labelledby="hpPassportTitle"></section>
          <section class="hp-postoffice" id="hpPostOffice" aria-labelledby="hpPoTitle" hidden></section>
          <section class="hp-cert-stage" id="hpCertStage" aria-labelledby="hpCertHeading" hidden></section>
        </div>
      </div>
    </div>
    <div class="hp-sr" id="hpLive" role="status" aria-live="polite" aria-atomic="true"></div>`;
}

function buildOverlay() {
  if (!rootEl) return;
  rootEl.innerHTML = overlaySkeleton();
  overlayEl = document.getElementById('hpOverlay');
  viewportEl = document.getElementById('hpViewport');
  stageEl = document.getElementById('hpStage');
  passportEl = document.getElementById('hpPassport');
  postofficeEl = document.getElementById('hpPostOffice');
  certStageEl = document.getElementById('hpCertStage');
  liveEl = document.getElementById('hpLive');
}

function onRootClick(e) {
  const t = e.target;
  if (!(t instanceof Element)) return;
  const faceBtn = t.closest('[data-hp-face-btn]');
  if (faceBtn) {
    setFace(faceBtn.getAttribute('data-hp-face-btn'), { focusControl: faceBtn.classList.contains('hp-cert__turn') });
    return;
  }
  if (t.closest('#hpClose')) { closeOverlay(); return; }
  if (t.closest('#hpOpenLetter')) { openEnvelope(); return; }
  if (t.closest('#hpLookPassport')) { setStage('passport'); return; }
  if (t.closest('#hpGoPostOffice')) { setStage('postoffice'); return; }
  if (t.closest('#hpPassportClose')) { closeOverlay(); return; }
  if (t.closest('#hpPrintBtn')) { printCertificate(); return; }
  if (t.closest('#hpBackToEnvelope')) { setStage('postoffice'); return; }
}

function initObservers() {
  const wishList = document.getElementById('wishList');
  if (wishList) {
    new MutationObserver(() => { if (activeRecipient) syncWishDiscovery(); }).observe(wishList, { childList: true });
  }
  const ribbonRoot = document.getElementById('winterRibbonRoot');
  if (ribbonRoot) {
    new MutationObserver(() => { if (activeRecipient) syncMelodyDiscovery(); }).observe(ribbonRoot, { childList: true });
  }
  const achGrid = document.getElementById('achievementGrid');
  if (achGrid) {
    new MutationObserver(() => { if (activeRecipient) syncKeepsakeDiscovery(); }).observe(achGrid, { childList: true });
  }
  // the static photo modal & milk-tea modal live outside the page sections
  const photoStage = document.getElementById('hpPhotoStage');
  if (photoStage) {
    const detail = photoStage.closest('.photo-modal');
    if (detail) new MutationObserver(() => { if (activeRecipient) syncMemoryDiscovery(); }).observe(detail, { attributes: true, attributeFilter: ['class'] });
  }
}

function init() {
  rootEl = document.getElementById('holidayPostRoot');
  navEl = document.getElementById('hpNavEntry');
  if (!rootEl) return;
  buildOverlay();
  initObservers();

  if (navEl) navEl.addEventListener('click', () => openOverlay());
  rootEl.addEventListener('click', onRootClick);

  // Seal clicks (delegated so freshly rendered seals always work)
  document.addEventListener('click', (e) => {
    const t = e.target;
    if (!(t instanceof Element)) return;
    const seal = t.closest('.hp-seal[data-hp-collect]');
    if (!seal) return;
    e.preventDefault();
    collectStamp(seal, seal.getAttribute('data-hp-collect'));
  });

  // Light discovery gestures: flipped photo / flipped wish label / pulled coaster / peeking stamp tags
  document.addEventListener('click', (e) => {
    const t = e.target;
    if (!(t instanceof Element)) return;
    if (t.closest('.hp-seal')) return; // collecting is handled above
    if (t.closest('#hpPhotoFlip') || (t.id === 'pmImg' && activeRecipient && currentMemoryTarget() && !discoveryUi.photoBack)) {
      e.preventDefault(); toggleMemoryFlip(true, { focus: false }); return;
    }
    if (t.closest('#hpPhotoFlipBack') || (t.closest('#hpPhotoBack') && discoveryUi.photoBack)) {
      e.preventDefault(); toggleMemoryFlip(false, { focus: t.closest('#hpPhotoFlipBack') !== null }); return;
    }
    if (t.closest('#hpWishFlip') || t.closest('#hpWishPlate')) {
      if (activeRecipient && wishesExist() && !discoveryUi.wishOpen) { e.preventDefault(); toggleWishTag(true, { focus: t.closest('#hpWishFlip') !== null }); }
      return;
    }
    if (t.closest('#hpWishFlipBack') || (t.closest('#hpWishBack') && discoveryUi.wishOpen)) {
      e.preventDefault(); toggleWishTag(false, { focus: t.closest('#hpWishFlipBack') !== null }); return;
    }
    if (t.closest('#hpCoasterPull')) {
      e.preventDefault(); toggleRitualCoaster(true, { focus: true }); return;
    }
    const peekPull = t.closest('[data-hp-peek-pull]');
    if (peekPull) {
      e.preventDefault(); togglePeek(peekPull.getAttribute('data-hp-peek-pull'), true, { focus: true }); return;
    }
  });

  window.addEventListener('love:identity', syncIdentity);
  window.addEventListener('love:cloud-ready', () => { if (activeRecipient) startCloudSession(); });
  window.addEventListener('love:page', (e) => {
    if (!activeRecipient) return;
    const page = e && e.detail && e.detail.page;
    if (page) {
      discoveryUi.photoBack = false;
      discoveryUi.wishOpen = false;
      discoveryUi.ritualOut = false;
      discoveryUi.keepsakeOut = false;
      discoveryUi.melodyOut = false;
    }
    refreshDiscovery();
  });
  window.addEventListener('love:photo-open', (e) => {
    const idx = e && e.detail && typeof e.detail.index === 'number' ? e.detail.index : null;
    discoveryUi.photoIndex = idx;
    discoveryUi.photoBack = false;
    if (activeRecipient) syncMemoryDiscovery();
  });
  document.addEventListener('tou:view', () => {
    if (!activeRecipient) return;
    discoveryUi.melodyOut = false;
    syncMelodyDiscovery();
  });
  window.addEventListener('love:milktea-open', () => {
    if (!activeRecipient) return;
    discoveryUi.ritualOut = !!state.stamps.ritual;
    const mount = document.getElementById('hpMilkTeaMount');
    if (mount) mount.innerHTML = '';
    syncRitualDiscovery();
  });
  window.addEventListener('online', () => {
    if (!activeRecipient) return;
    cloudRetryCount = 0;
    if (!cloudSession || cloudSession.status !== 'online') startCloudSession();
  });
  window.addEventListener('beforeprint', onBeforePrint);
  window.addEventListener('afterprint', onAfterPrint);
  window.addEventListener('storage', (e) => {
    if (!activeRecipient || e.key !== localKey(cfg.recipientId) || !e.newValue) return;
    try {
      const stored = sanitizeStored(JSON.parse(e.newValue), cfg.recipientId);
      let changed = false;
      for (const id of STAMP_IDS) if (stored.stamps[id] && !state.stamps[id]) { state.stamps[id] = stored.stamps[id]; changed = true; }
      if (stored.coupon && (!state.coupon || (state.coupon.status !== 'redeemed' && stored.coupon.status === 'redeemed'))) { state.coupon = stored.coupon; changed = true; }
      if (changed) {
        refreshDiscovery(); updateNav();
        if (overlayState.open && overlayState.stage === 'passport') renderPassport();
      }
    } catch (err) { /* ignore malformed cross-tab payload */ }
  });

  // Public, read-mostly API for the site owner / verification tools.
  window.HolidayPost = {
    open: (stage) => openOverlay(stage),
    close: () => closeOverlay(),
    syncIdentity,
    refreshDiscovery,
    printCertificate,
    getSnapshot: () => ({
      active: activeRecipient,
      recipientId: cfg.recipientId,
      stamps: { ...state.stamps },
      coupon: state.coupon ? { ...state.coupon } : null,
      sync: state.sync,
      overlay: { open: overlayState.open, stage: overlayState.stage, face: overlayState.face, opening: overlayState.opening }
    }),
    getConfig: () => ({ ...cfg })
  };

  syncIdentity();
}

if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init, { once: true });
else init();
