/* ============================================================
   AutoPilot AI — Marketing Dashboard
   Zero dependencies. All "AI" and "publishing" is simulated
   locally; nothing is ever sent to Facebook or TikTok.

   Sections
     0  State & helpers
     1  Media upload & preview
     2  AI caption generator
     3  Smart hashtags
     4  Platform & scheduling
     5  Post preview
     6  Publish / schedule
     7  Status table
     8  Theme (dark / light)
     9  Router (sidebar navigation)
    10  Top bar (notifications, profile, mobile menu)
    11  Overview stat cards
    12  Demo data
   ============================================================ */

(function () {
'use strict';

/* ============================================================
   0. State & helpers
   ============================================================ */

const STORE_KEY  = 'acs.queue.v1';
const STATS_KEY  = 'acs.stats.v1';
const THEME_KEY  = 'acs.theme.v1';
const SEEDED_KEY = 'acs.seeded.v1';

const $  = (sel) => document.querySelector(sel);
const $$ = (sel) => Array.from(document.querySelectorAll(sel));

const uid  = () => Math.random().toString(36).slice(2, 10);
const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];
const wait = (ms) => new Promise((res) => setTimeout(res, ms));
const pad  = (n) => String(n).padStart(2, '0');

function esc(str) {
  return String(str).replace(/[&<>"']/g, (c) => (
    { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]
  ));
}

function sample(arr, n) {
  const copy = arr.slice();
  const out = [];
  while (out.length < n && copy.length) {
    out.push(copy.splice(Math.floor(Math.random() * copy.length), 1)[0]);
  }
  return out;
}

function readStore(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch (e) {
    console.warn(`Could not read ${key}:`, e);
    return fallback;
  }
}

const state = {
  media: [],
  captions: [],
  activeCaption: null,
  tags: [],
  queue: readStore(STORE_KEY, []),
  stats: readStore(STATS_KEY, { scheduledTotal: 12, captions: 48, leads: 230 }),
  notifs: [],
  previewView: 'facebook',
  filter: 'all',
  route: 'dashboard',
};

const el = {
  // shell
  menuToggle: $('#menuToggle'), sidebar: $('#sidebar'), scrim: $('#scrim'),
  bellBtn: $('#bellBtn'), bellPanel: $('#bellPanel'), bellDot: $('#bellDot'),
  notifList: $('#notifList'), notifClear: $('#notifClear'),
  profileBtn: $('#profileBtn'), profilePanel: $('#profilePanel'),
  themeToggle: $('#themeToggle'), clock: $('#clock'),
  pageTitle: $('#pageTitle'), pageSub: $('#pageSub'),
  crumbSection: $('#crumbSection'), crumbPage: $('#crumbPage'),
  pageActions: $('#pageActions'), btnDemo: $('#btnDemo'),
  navQueueCount: $('#navQueueCount'),

  // overview cards
  statPosts: $('#statPosts'), statCaptions: $('#statCaptions'), statLeads: $('#statLeads'),

  // composer
  dropzone: $('#dropzone'), fileInput: $('#fileInput'),
  previewGrid: $('#previewGrid'), mediaCount: $('#mediaCount'),
  btnGenerate: $('#btnGenerate'), captionEmpty: $('#captionEmpty'),
  aiLoading: $('#aiLoading'), aiLoadingText: $('#aiLoadingText'),
  captionList: $('#captionList'), captionEdit: $('#captionEditWrap'),
  captionText: $('#captionText'), charCount: $('#charCount'),
  hashtagBlock: $('#hashtagBlock'), tagCloud: $('#tagCloud'),
  tagSelected: $('#tagSelected'), btnReroll: $('#btnReroll'),
  postName: $('#postName'), platform: $('#platform'), schedTime: $('#schedTime'),
  primeChips: $('#primeChips'), primeNote: $('#primeNote'),
  btnPreview: $('#btnPreview'), btnPublish: $('#btnPublish'), btnSchedule: $('#btnSchedule'),
  previewSeg: $('#previewSeg'), liveMount: $('#livePreviewMount'),

  // queue
  filterSeg: $('#filterSeg'), btnClear: $('#btnClear'),
  queueBody: $('#queueBody'), queueEmpty: $('#queueEmpty'),
  statSched: $('#statScheduled'), statPosted: $('#statPosted'),

  // modal + toasts
  modal: $('#modal'), modalBody: $('#modalBody'), modalHint: $('#modalHint'),
  modalClose: $('#modalClose'), modalBack: $('#modalBack'), modalSchedule: $('#modalSchedule'),
  toasts: $('#toasts'),
};

function save() {
  try {
    localStorage.setItem(STORE_KEY, JSON.stringify(state.queue));
    localStorage.setItem(STATS_KEY, JSON.stringify(state.stats));
  } catch (e) {
    toast('Storage full — dropping thumbnails to keep the queue.', 'warn');
    state.queue.forEach((p) => { p.thumb = null; });
    try { localStorage.setItem(STORE_KEY, JSON.stringify(state.queue)); } catch (_) {}
  }
}

/* --- Date / time --- */

function toLocalInput(d) {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}` +
         `T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

function fmtDateTime(iso) {
  const d = new Date(iso);
  const month = d.toLocaleString('en-US', { month: 'short' });
  let h = d.getHours();
  const ampm = h >= 12 ? 'PM' : 'AM';
  h = h % 12 || 12;
  return `${month} ${d.getDate()}, ${h}:${pad(d.getMinutes())} ${ampm}`;
}

function relTime(iso) {
  const diff = new Date(iso).getTime() - Date.now();
  const abs = Math.abs(diff);
  const mins = Math.round(abs / 60000);
  const hrs  = Math.round(abs / 3600000);
  const days = Math.round(abs / 86400000);

  let span;
  if (mins < 1)       span = 'less than a minute';
  else if (mins < 60) span = `${mins} min`;
  else if (hrs < 24)  span = `${hrs} hour${hrs > 1 ? 's' : ''}`;
  else                span = `${days} day${days > 1 ? 's' : ''}`;

  return diff >= 0 ? `in ${span}` : `${span} ago`;
}

function nextWeekday(weekday, hour, minute = 0) {
  const d = new Date();
  d.setSeconds(0, 0);
  d.setHours(hour, minute);
  let delta = (weekday - d.getDay() + 7) % 7;
  if (delta === 0 && d.getTime() <= Date.now()) delta = 7;
  d.setDate(d.getDate() + delta);
  return d;
}

/* --- Toast + notification feed --- */

const TOAST_ICONS = { info: 'ℹ️', ok: '✅', warn: '⚠️', err: '❌' };

function toast(msg, kind = 'info', notify = true) {
  const node = document.createElement('div');
  node.className = `toast ${kind}`;
  node.innerHTML = `<span class="t-ico">${TOAST_ICONS[kind] || TOAST_ICONS.info}</span><span>${esc(msg)}</span>`;
  el.toasts.appendChild(node);
  setTimeout(() => {
    node.classList.add('out');
    node.addEventListener('animationend', () => node.remove(), { once: true });
  }, 3400);

  if (notify) pushNotif(msg, kind);
}

/* ============================================================
   8. Theme (dark / light)
   ============================================================ */

function applyTheme(theme, announce) {
  document.documentElement.setAttribute('data-theme', theme);
  el.themeToggle.setAttribute('aria-checked', String(theme === 'dark'));
  try { localStorage.setItem(THEME_KEY, theme); } catch (e) { /* private mode */ }
  if (announce) toast(`Switched to ${theme} mode.`, 'ok', false);
}

el.themeToggle.addEventListener('click', () => {
  const next = document.documentElement.getAttribute('data-theme') === 'dark' ? 'light' : 'dark';
  applyTheme(next, true);
});

// Saved choice wins; otherwise follow the OS, defaulting to dark.
(function initTheme() {
  const saved = (() => { try { return localStorage.getItem(THEME_KEY); } catch (e) { return null; } })();
  const prefersLight = window.matchMedia && window.matchMedia('(prefers-color-scheme: light)').matches;
  applyTheme(saved || (prefersLight ? 'light' : 'dark'), false);
})();

/* ============================================================
   9. Router — sidebar navigation, no page reload
   ============================================================ */

const ROUTES = {
  dashboard: {
    section: 'Overview',
    title: 'Dashboard',
    sub: 'Plan, caption and schedule your Facebook & TikTok content.',
    actions: true,
  },
  scheduler: {
    section: 'Content',
    title: 'Content Scheduler',
    sub: 'Calendar planning and bulk scheduling.',
    actions: false,
  },
  analytics: {
    section: 'Insights',
    title: 'Analytics',
    sub: 'Reach, engagement and conversion reporting.',
    actions: false,
  },
  settings: {
    section: 'Account',
    title: 'Settings',
    sub: 'Connected accounts, team and posting defaults.',
    actions: false,
  },
};

function go(route) {
  if (!ROUTES[route]) route = 'dashboard';
  state.route = route;
  const meta = ROUTES[route];

  $$('.view').forEach((v) => { v.hidden = v.id !== `view-${route}`; });
  $$('.nav-item').forEach((n) => n.classList.toggle('active', n.dataset.route === route));

  el.crumbSection.textContent = meta.section;
  el.crumbPage.textContent    = meta.title;
  el.pageTitle.textContent    = meta.title;
  el.pageSub.textContent      = meta.sub;
  el.pageActions.hidden       = !meta.actions;

  if (location.hash.slice(1) !== route) history.replaceState(null, '', `#${route}`);
  closeSidebar();
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

$$('.nav-item').forEach((btn) => btn.addEventListener('click', () => go(btn.dataset.route)));
$$('[data-goto]').forEach((btn) => btn.addEventListener('click', () => go(btn.dataset.goto)));
window.addEventListener('hashchange', () => go(location.hash.slice(1) || 'dashboard'));

/* ============================================================
   10. Top bar — mobile menu, notifications, profile
   ============================================================ */

function openSidebar()  { el.sidebar.classList.add('open');    el.scrim.hidden = false; }
function closeSidebar() { el.sidebar.classList.remove('open'); el.scrim.hidden = true; }

el.menuToggle.addEventListener('click', () => {
  el.sidebar.classList.contains('open') ? closeSidebar() : openSidebar();
});
el.scrim.addEventListener('click', closeSidebar);

/* --- Popovers --- */

function togglePop(panel, btn) {
  const opening = panel.hidden;
  closePops();
  panel.hidden = !opening;
  btn.setAttribute('aria-expanded', String(opening));
  if (opening && panel === el.bellPanel) markNotifsRead();
}

function closePops() {
  [[el.bellPanel, el.bellBtn], [el.profilePanel, el.profileBtn]].forEach(([p, b]) => {
    p.hidden = true;
    b.setAttribute('aria-expanded', 'false');
  });
}

el.bellBtn.addEventListener('click', (e) => { e.stopPropagation(); togglePop(el.bellPanel, el.bellBtn); });
el.profileBtn.addEventListener('click', (e) => { e.stopPropagation(); togglePop(el.profilePanel, el.profileBtn); });
document.addEventListener('click', (e) => { if (!e.target.closest('.pop-wrap')) closePops(); });

el.profilePanel.addEventListener('click', (e) => {
  const item = e.target.closest('[data-account]');
  if (!item) return;
  closePops();
  const action = item.dataset.account;
  if (action === 'settings') { go('settings'); return; }
  toast(`${item.textContent.trim()} — not available in this demo.`, 'info', false);
});

/* --- Notification feed --- */

const MAX_NOTIFS = 12;

function pushNotif(text, kind = 'info') {
  state.notifs.unshift({ id: uid(), text, kind, at: Date.now(), unread: true });
  state.notifs = state.notifs.slice(0, MAX_NOTIFS);
  renderNotifs();
}

function markNotifsRead() {
  state.notifs.forEach((n) => { n.unread = false; });
  renderNotifs();
}

el.notifClear.addEventListener('click', (e) => { e.stopPropagation(); markNotifsRead(); });

function renderNotifs() {
  const unread = state.notifs.filter((n) => n.unread).length;
  el.bellDot.hidden = unread === 0;

  el.notifList.innerHTML = state.notifs.length
    ? state.notifs.map((n) => `
        <div class="notif ${n.unread ? 'unread' : ''}">
          <span class="notif-ico">${TOAST_ICONS[n.kind] || TOAST_ICONS.info}</span>
          <div>
            <div class="notif-txt">${esc(n.text)}</div>
            <div class="notif-time">${relTime(new Date(n.at).toISOString())}</div>
          </div>
        </div>`).join('')
    : '<div class="notif-empty">You are all caught up.</div>';
}

/* ============================================================
   11. Overview stat cards
   ============================================================ */

function animateNum(node, to) {
  const from = parseInt(node.textContent.replace(/\D/g, ''), 10) || 0;
  if (from === to) { node.textContent = to.toLocaleString(); return; }

  const start = performance.now();
  const dur = 620;

  function frame(now) {
    const t = Math.min(1, (now - start) / dur);
    const eased = 1 - Math.pow(1 - t, 3);            // ease-out cubic
    node.textContent = Math.round(from + (to - from) * eased).toLocaleString();
    if (t < 1) requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
}

function renderStats() {
  animateNum(el.statPosts,    state.stats.scheduledTotal);
  animateNum(el.statCaptions, state.stats.captions);
  animateNum(el.statLeads,    state.stats.leads);
  el.navQueueCount.textContent = state.queue.length;
}

/* ============================================================
   1. Media upload & preview
   ============================================================ */

const MAX_MEDIA = 10;

el.dropzone.addEventListener('click', () => el.fileInput.click());
el.dropzone.addEventListener('keydown', (e) => {
  if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); el.fileInput.click(); }
});
el.fileInput.addEventListener('change', (e) => {
  addFiles(e.target.files);
  el.fileInput.value = '';
});

['dragenter', 'dragover'].forEach((evt) =>
  el.dropzone.addEventListener(evt, (e) => { e.preventDefault(); el.dropzone.classList.add('drag'); })
);
['dragleave', 'drop'].forEach((evt) =>
  el.dropzone.addEventListener(evt, (e) => {
    e.preventDefault();
    if (evt === 'dragleave' && el.dropzone.contains(e.relatedTarget)) return;
    el.dropzone.classList.remove('drag');
  })
);
el.dropzone.addEventListener('drop', (e) => addFiles(e.dataTransfer.files));

window.addEventListener('dragover', (e) => e.preventDefault());
window.addEventListener('drop', (e) => e.preventDefault());

function addFiles(fileList) {
  const files = Array.from(fileList || []);
  if (!files.length) return;

  let rejected = 0, added = 0;

  for (const file of files) {
    const isImage = file.type.startsWith('image/');
    const isVideo = file.type.startsWith('video/');

    if (!isImage && !isVideo) { rejected++; continue; }
    if (state.media.length >= MAX_MEDIA) { toast(`Limit is ${MAX_MEDIA} files per post.`, 'warn'); break; }

    state.media.push({
      id: uid(), file,
      url: URL.createObjectURL(file),
      type: isVideo ? 'video' : 'image',
      name: file.name,
    });
    added++;
  }

  if (rejected) toast(`${rejected} file(s) skipped — images and video only.`, 'warn');
  if (!added) return;

  if (!el.postName.value.trim() && state.media.length) {
    el.postName.value = prettyName(state.media[0].name);
  }

  renderMedia();
  renderLivePreview();
  toast(`${added} file${added > 1 ? 's' : ''} added to the content hub.`, 'ok');
}

function prettyName(filename) {
  return filename
    .replace(/\.[^.]+$/, '')
    .replace(/[_\-]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/\b\w/g, (c) => c.toUpperCase())
    .slice(0, 48);
}

function removeMedia(id) {
  const i = state.media.findIndex((m) => m.id === id);
  if (i === -1) return;
  URL.revokeObjectURL(state.media[i].url);
  state.media.splice(i, 1);
  renderMedia();
  renderLivePreview();
}

function makeCover(id) {
  const i = state.media.findIndex((m) => m.id === id);
  if (i <= 0) return;
  state.media.unshift(state.media.splice(i, 1)[0]);
  renderMedia();
  renderLivePreview();
  toast('Cover image updated.', 'ok', false);
}

function renderMedia() {
  el.previewGrid.innerHTML = state.media.map((m, i) => `
    <div class="thumb ${i === 0 ? 'active' : ''}" data-id="${m.id}" title="${esc(m.name)}">
      ${m.type === 'video'
        ? `<video src="${m.url}" muted playsinline preload="metadata"></video>`
        : `<img src="${m.url}" alt="${esc(m.name)}">`}
      <span class="thumb-tag">${i === 0 ? 'COVER' : (m.type === 'video' ? 'VIDEO' : 'IMG')}</span>
      <button class="thumb-x" data-remove="${m.id}" aria-label="Remove ${esc(m.name)}">&times;</button>
    </div>`).join('');

  const n = state.media.length;
  const vids = state.media.filter((m) => m.type === 'video').length;
  el.mediaCount.textContent = n ? `${n} file${n > 1 ? 's' : ''}${vids ? ` · ${vids} video` : ''}` : 'No media';
  el.btnGenerate.disabled = n === 0;
}

el.previewGrid.addEventListener('click', (e) => {
  const rm = e.target.closest('[data-remove]');
  if (rm) { removeMedia(rm.dataset.remove); return; }
  const thumb = e.target.closest('.thumb');
  if (thumb) makeCover(thumb.dataset.id);
});

/* ============================================================
   2. AI caption generator (simulated)
   ============================================================ */

const PRODUCTS = [
  { key: 'raya',    match: /raya|eid|lebaran|kurta|jubah/i, noun: 'Baju Raya collection',     short: 'Baju Raya' },
  { key: 'batik',   match: /batik|canting|terap/i,          noun: 'Batik collection',         short: 'Batik' },
  { key: 'kurung',  match: /kurung|kebaya|kebarung/i,       noun: 'Baju Kurung range',        short: 'Baju Kurung' },
  { key: 'sampin',  match: /sampin|songket|tanjak/i,        noun: 'Sampin & Songket set',     short: 'Songket' },
  { key: 'tudung',  match: /tudung|shawl|hijab|bawal/i,     noun: 'Tudung range',             short: 'Tudung' },
  { key: 'kain',    match: /kain|fabric|meter|pasang/i,     noun: 'Kain Batik by the metre',  short: 'Kain Batik' },
  { key: 'default', match: /.*/,                            noun: 'Batik collection',         short: 'Batik' },
];

function detectProduct() {
  const haystack = state.media.map((m) => m.name).join(' ') + ' ' + el.postName.value;
  return PRODUCTS.find((p) => p.match.test(haystack)) || PRODUCTS[PRODUCTS.length - 1];
}

const TEMPLATES = {
  a: {
    label: 'Option A',
    note: 'Urgency / Sales — best for conversion campaigns',
    lines: [
      (p) => `Raya is coming! \u{1F525} Our ${p.noun} is moving FAST — limited stock, order now before it's gone!`,
      (p) => `⚡ LAST CALL for the ${p.noun}! Only a few pieces left in each size. DM "NAK" and we reserve it for you today.`,
      (p) => `Stok ${p.short} tinggal sikit je! \u{1F631} Promo hujung minggu — free postage West Malaysia. Order sekarang sebelum sold out!`,
      (p) => `\u{1F6A8} FLASH SALE — ${p.noun} at factory price for 48 hours only. Once the timer stops, the price goes back up.`,
    ],
  },
  b: {
    label: 'Option B',
    note: 'Casual / Social — best for reach and comments',
    lines: [
      (p) => `Check out this new ${p.short} style! \u{1F60D} Do you think it looks good for weddings? Comment your favourite colour below \u{1F447}`,
      (p) => `POV: you found the ${p.short} that matches the whole family \u{1F46A}✨ Would you wear this to open house?`,
      (p) => `Okay, honest question — this ${p.short} for majlis or for daily wear? \u{1F914} Team A or Team B? Let us know!`,
      (p) => `New arrival alert! \u{1F440} We couldn't decide on a favourite from the ${p.noun}, so you pick for us — 1, 2 or 3?`,
    ],
  },
  c: {
    label: 'Option C',
    note: 'Professional / Catalog — best for wholesale & B2B',
    lines: [
      (p) => `Premium ${p.noun} 2026. Direct from factory. Contact us for wholesale pricing and bulk orders.`,
      (p) => `${p.noun} — handcrafted, colour-fast, 100% cotton. Retail and wholesale enquiries welcome. WhatsApp for the full catalogue.`,
      (p) => `Now open for corporate & bulk orders: ${p.noun}. Custom sizing, own-branding and staff uniform packages available.`,
      (p) => `Introducing the 2026 ${p.noun}. Made in Malaysia, shipped nationwide. Request a quotation for orders above 20 pieces.`,
    ],
  },
};

const CTA = [
  '\n\n\u{1F4F2} WhatsApp: 011-2345 6789',
  '\n\n\u{1F517} Link in bio to order.',
  '\n\n\u{1F4CD} Kilang Desa Murni Batik — open daily 9am–6pm.',
  '\n\n\u{1F69A} Free shipping for orders above RM150.',
];

const LOADING_STEPS = [
  'Analysing media…',
  'Detecting product & style…',
  'Writing 3 caption variations…',
  'Ranking hashtags by reach…',
];

let generating = false;

el.btnGenerate.addEventListener('click', generateCaptions);

async function generateCaptions() {
  if (generating) return;
  if (!state.media.length) { toast('Upload at least one image or video first.', 'warn'); return; }

  generating = true;
  el.btnGenerate.disabled = true;
  el.captionEmpty.hidden = true;
  el.captionList.hidden = true;
  el.aiLoading.hidden = false;

  const product = detectProduct();

  for (const step of LOADING_STEPS) {
    el.aiLoadingText.textContent = step;
    await wait(420 + Math.random() * 260);
  }

  const cta = pick(CTA);
  state.captions = ['a', 'b', 'c'].map((key) => ({
    key,
    label: TEMPLATES[key].label,
    note:  TEMPLATES[key].note,
    text:  pick(TEMPLATES[key].lines)(product) + (key === 'b' ? '' : cta),
  }));

  el.aiLoading.hidden = true;
  el.captionList.hidden = false;
  renderCaptions();

  if (!state.activeCaption) chooseCaption('a');
  generateTags(product);

  state.stats.captions += 3;
  save();
  renderStats();

  generating = false;
  el.btnGenerate.disabled = false;
  el.btnGenerate.innerHTML = '<span class="spark">&#10022;</span> Regenerate Captions';
  toast('3 caption variations ready.', 'ok');
}

function renderCaptions() {
  el.captionList.innerHTML = state.captions.map((c, i) => `
    <div class="cap ${state.activeCaption === c.key ? 'active' : ''}"
         data-key="${c.key}" style="animation-delay:${i * 70}ms">
      <span class="cap-badge ${c.key}">${c.label}</span>
      <div class="cap-body">
        <p>${esc(c.text)}</p>
        <span>${esc(c.note)}</span>
      </div>
    </div>`).join('');
}

el.captionList.addEventListener('click', (e) => {
  const card = e.target.closest('.cap');
  if (card) chooseCaption(card.dataset.key);
});

function chooseCaption(key) {
  const cap = state.captions.find((c) => c.key === key);
  if (!cap) return;
  state.activeCaption = key;
  el.captionText.value = cap.text;
  el.captionEdit.hidden = false;
  renderCaptions();
  updateCharCount();
  renderLivePreview();
}

el.captionText.addEventListener('input', () => { updateCharCount(); renderLivePreview(); });

function updateCharCount() {
  const n = el.captionText.value.length;
  el.charCount.textContent = n;
  el.charCount.parentElement.style.color = n > 2200 ? 'var(--amber-text)' : '';
}

/* ============================================================
   3. Smart hashtag generator
   ============================================================ */

const TAG_BANK = {
  core:   ['#BatikMalaysia', '#BatikModern', '#KilangBatik', '#MadeInMalaysia', '#BatikLovers'],
  trend:  ['#OOTD', '#FashionMalaysia', '#TrendingNow', '#FYP', '#ViralMalaysia', '#SupportLokal'],
  raya:   ['#BajuRaya2026', '#RayaCollection', '#SedondonRaya', '#BajuRayaFamily', '#RayaSale'],
  batik:  ['#BatikPrint', '#BatikCanting', '#BatikTerap', '#BatikEksklusif'],
  kurung: ['#BajuKurung', '#KebayaModen', '#KurungRiau', '#BajuKurungModen'],
  sampin: ['#Songket', '#SampinRaya', '#PakaianTradisional', '#Tanjak'],
  tudung: ['#TudungBawal', '#ShawlMalaysia', '#HijabStyle'],
  kain:   ['#KainBatik', '#KainPasang', '#FabricMalaysia'],
  sales:  ['#PromoRaya', '#BorongMurah', '#HargaKilang', '#ReadyStock', '#FreeShipping'],
};

function generateTags(product) {
  const productTags = TAG_BANK[product.key] || [];
  const chosen = [
    ...sample(TAG_BANK.core, 3),
    ...sample(productTags, Math.min(3, productTags.length)),
    ...sample(TAG_BANK.trend, 2),
    ...sample(TAG_BANK.sales, 2),
  ];

  const unique = [...new Set(chosen)].slice(0, 10);
  state.tags = unique.map((text, i) => ({ text, active: i < 8 }));

  el.hashtagBlock.hidden = false;
  renderTags();
  renderLivePreview();
}

function renderTags() {
  el.tagCloud.innerHTML = state.tags.map((t, i) => `
    <button class="tag ${t.active ? 'active' : ''}" data-tag="${esc(t.text)}"
            style="animation-delay:${i * 35}ms">${esc(t.text)}</button>`).join('');
  el.tagSelected.textContent = activeTags().length;
}

const activeTags = () => state.tags.filter((t) => t.active).map((t) => t.text);

el.tagCloud.addEventListener('click', (e) => {
  const btn = e.target.closest('[data-tag]');
  if (!btn) return;
  const tag = state.tags.find((t) => t.text === btn.dataset.tag);
  if (!tag) return;
  tag.active = !tag.active;
  renderTags();
  renderLivePreview();
});

el.btnReroll.addEventListener('click', () => {
  generateTags(detectProduct());
  toast('Fresh hashtag set generated.', 'ok', false);
});

/* ============================================================
   4. Platform selection & scheduling
   ============================================================ */

(function initSchedule() {
  const d = new Date();
  d.setSeconds(0, 0);
  if (d.getHours() >= 20) d.setDate(d.getDate() + 1);
  d.setHours(20, 0);
  el.schedTime.value = toLocalInput(d);
  el.schedTime.min = toLocalInput(new Date());
})();

const PRESETS = {
  tonight:  () => { const d = new Date(); d.setSeconds(0, 0); d.setHours(20, 0);
                    if (d <= new Date()) d.setDate(d.getDate() + 1); return d; },
  tomorrow: () => { const d = new Date(); d.setSeconds(0, 0); d.setDate(d.getDate() + 1);
                    d.setHours(20, 30); return d; },
  friday:   () => nextWeekday(5, 21, 0),
  weekend:  () => nextWeekday(6, 20, 0),
};

el.primeChips.addEventListener('click', (e) => {
  const chip = e.target.closest('[data-preset]');
  if (!chip) return;
  el.schedTime.value = toLocalInput(PRESETS[chip.dataset.preset]());
  $$('#primeChips .chip').forEach((c) => c.classList.toggle('active', c === chip));
  checkPrimeTime();
  renderLivePreview();
});

el.schedTime.addEventListener('change', () => {
  $$('#primeChips .chip').forEach((c) => c.classList.remove('active'));
  checkPrimeTime();
  renderLivePreview();
});

el.platform.addEventListener('change', () => {
  setPreviewView(el.platform.value === 'tiktok' ? 'tiktok' : 'facebook');
  checkPrimeTime();
});

el.postName.addEventListener('input', renderLivePreview);

function checkPrimeTime() {
  const val = el.schedTime.value;
  if (!val) { el.primeNote.textContent = ''; el.primeNote.className = 'prime-note'; return; }

  const d = new Date(val);
  const h = d.getHours();
  const isWeekend = d.getDay() === 0 || d.getDay() === 6;

  if (d.getTime() < Date.now()) {
    el.primeNote.className = 'prime-note warn';
    el.primeNote.textContent = '⚠️ That time is in the past — this will publish immediately when scheduled.';
  } else if (h >= 20 && h < 23) {
    el.primeNote.className = 'prime-note good';
    el.primeNote.textContent = `✅ Prime time — ${fmtDateTime(d.toISOString())} is peak scrolling hours${isWeekend ? ' on a weekend' : ''}. Expect the strongest reach.`;
  } else if (h >= 12 && h < 14) {
    el.primeNote.className = 'prime-note good';
    el.primeNote.textContent = '✅ Lunch-break window — solid engagement, second only to 8–10 PM.';
  } else if (h < 7) {
    el.primeNote.className = 'prime-note warn';
    el.primeNote.textContent = '⚠️ Very low activity before 7 AM. Consider a 8–10 PM slot instead.';
  } else {
    el.primeNote.className = 'prime-note';
    el.primeNote.textContent = 'Off-peak slot. Prime time is 8–10 PM — use a preset above for the best reach.';
  }
}
checkPrimeTime();

/* ============================================================
   5. Post preview — live sidebar + modal
   ============================================================ */

el.previewSeg.addEventListener('click', (e) => {
  const btn = e.target.closest('.seg-btn');
  if (btn) setPreviewView(btn.dataset.view);
});

function setPreviewView(view) {
  state.previewView = view;
  $$('#previewSeg .seg-btn').forEach((b) => b.classList.toggle('active', b.dataset.view === view));
  renderLivePreview();
}

function draft() {
  return {
    name:     el.postName.value.trim() || 'Untitled post',
    caption:  el.captionText.value.trim(),
    tags:     activeTags(),
    media:    state.media,
    platform: el.platform.value,
    at:       el.schedTime.value,
  };
}

function mediaHTML(media) {
  if (!media.length) return '';
  const shown = media.slice(0, 4);
  const extra = media.length - shown.length;

  const cells = shown.map((m, i) => {
    if (i === 3 && extra > 0) {
      return `<div class="mock-more" style="background-image:url('${m.type === 'image' ? m.url : ''}');
              background-size:cover;background-position:center">+${extra}</div>`;
    }
    return m.type === 'video'
      ? `<video src="${m.url}" muted loop autoplay playsinline></video>`
      : `<img src="${m.url}" alt="">`;
  }).join('');

  return `<div class="mock-media n${Math.min(shown.length, 4)}">${cells}</div>`;
}

function mockHTML(view, d) {
  const isTikTok = view === 'tiktok';
  const when = d.at ? fmtDateTime(new Date(d.at).toISOString()) : 'Not scheduled';
  const brand = 'Kilang Desa Murni Batik';

  if (!d.media.length && !d.caption) {
    return `<div class="mock ${isTikTok ? 'tiktok' : ''}">
              <div class="mock-placeholder">Upload media and generate a caption to see the preview.</div>
            </div>`;
  }

  return `
    <div class="mock ${isTikTok ? 'tiktok' : ''}">
      <div class="mock-head">
        <div class="mock-avatar">${isTikTok ? 'TT' : 'KD'}</div>
        <div>
          <div class="mock-name">${isTikTok ? '@desamurnibatik' : esc(brand)}</div>
          <div class="mock-meta">${esc(when)} · ${isTikTok ? 'TikTok' : 'Facebook'} · \u{1F30F}</div>
        </div>
      </div>
      ${d.caption ? `<div class="mock-caption">${esc(d.caption)}</div>` : ''}
      ${d.tags.length ? `<div class="mock-tags">${esc(d.tags.join(' '))}</div>` : ''}
      ${mediaHTML(d.media)}
      <div class="mock-bar">
        ${isTikTok
          ? '<span>❤️ 0</span><span>\u{1F4AC} 0</span><span>\u{1F517} Share</span>'
          : '<span>\u{1F44D} Like</span><span>\u{1F4AC} Comment</span><span>↪ Share</span>'}
      </div>
    </div>`;
}

function renderLivePreview() {
  el.liveMount.innerHTML = mockHTML(state.previewView, draft());
}

/* --- Modal --- */

el.btnPreview.addEventListener('click', openPreview);
el.modalClose.addEventListener('click', closeModal);
el.modalBack.addEventListener('click', closeModal);
el.modal.addEventListener('click', (e) => { if (e.target === el.modal) closeModal(); });
document.addEventListener('keydown', (e) => {
  if (e.key !== 'Escape') return;
  closeModal();
  closePops();
  closeSidebar();
});

el.modalSchedule.addEventListener('click', () => { closeModal(); schedulePost(); });

function openPreview() {
  const d = draft();
  if (!d.media.length && !d.caption) {
    toast('Nothing to preview yet — upload media and write a caption.', 'warn', false);
    return;
  }

  const views = d.platform === 'both' ? ['facebook', 'tiktok'] : [d.platform];
  el.modalBody.style.gridTemplateColumns = views.length > 1 ? '1fr 1fr' : '1fr';
  el.modalBody.innerHTML = views.map((v) => `
    <div>
      <div class="modal-col-label">${v === 'tiktok' ? 'TikTok' : 'Facebook'}</div>
      ${mockHTML(v, d)}
    </div>`).join('');

  const issues = validate(d);
  el.modalHint.textContent = issues.length
    ? `⚠️ ${issues[0]}`
    : `${d.caption.length} characters · ${d.tags.length} hashtags · ${d.media.length} media file(s)`;

  el.modalSchedule.hidden = false;
  el.modalBack.textContent = 'Keep editing';
  el.modal.hidden = false;
}

function closeModal() { el.modal.hidden = true; }

/* ============================================================
   6. Publish / Schedule
   ============================================================ */

function validate(d) {
  const issues = [];
  if (!d.media.length) issues.push('No media attached.');
  if (!d.caption)      issues.push('Caption is empty.');
  if (!d.at)           issues.push('No date & time selected.');
  return issues;
}

el.btnSchedule.addEventListener('click', schedulePost);
el.btnPublish.addEventListener('click', publishNow);

async function schedulePost() {
  const d = draft();
  const issues = validate(d);
  if (issues.length) { toast(issues[0], 'warn', false); return; }

  el.btnSchedule.disabled = true;
  const when = new Date(d.at);
  const post = await buildPost(d, when.toISOString(),
                               when.getTime() <= Date.now() ? 'pending' : 'scheduled');

  state.queue.unshift(post);
  bumpStats();
  save();
  renderQueue(post.id);
  renderStats();
  toast(`"${post.name}" scheduled for ${fmtDateTime(post.at)}.`, 'ok');
  resetComposer();
  el.btnSchedule.disabled = false;
}

async function publishNow() {
  const d = draft();
  const issues = validate(d).filter((i) => !i.startsWith('No date'));
  if (issues.length) { toast(issues[0], 'warn', false); return; }

  el.btnPublish.disabled = true;
  const post = await buildPost(d, new Date().toISOString(), 'pending');
  state.queue.unshift(post);
  bumpStats();
  save();
  renderQueue(post.id);
  renderStats();
  toast(`Publishing now… uploading media to ${platformLabel(post.platform)}.`, 'info');

  resetComposer();

  await wait(2400);
  const live = state.queue.find((p) => p.id === post.id);
  if (live && live.status === 'pending') {
    live.status = 'posted';
    save();
    renderQueue(live.id);
    toast(`"${live.name}" is live on ${platformLabel(live.platform)}.`, 'ok');
  }
  el.btnPublish.disabled = false;
}

/** Dummy projection: each post is modelled as ~15–25 estimated leads. */
function bumpStats() {
  state.stats.scheduledTotal += 1;
  state.stats.leads += 15 + Math.floor(Math.random() * 11);
}

async function buildPost(d, atISO, status) {
  return {
    id: uid(),
    name: d.name,
    caption: d.caption,
    tags: d.tags,
    platform: d.platform,
    at: atISO,
    status,
    kind: d.media[0] ? d.media[0].type : null,
    count: d.media.length,
    thumb: d.media[0] ? await makeThumb(d.media[0]) : null,
  };
}

/**
 * Object URLs die on reload, so bake a small JPEG data URL for the
 * queue table instead. Resolves null if the frame can't be read.
 */
function makeThumb(item) {
  return new Promise((resolve) => {
    const SIZE = 120;
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = SIZE;
    const ctx = canvas.getContext('2d');

    const draw = (source, w, h) => {
      try {
        const scale = Math.max(SIZE / w, SIZE / h);   // cover
        const dw = w * scale, dh = h * scale;
        ctx.drawImage(source, (SIZE - dw) / 2, (SIZE - dh) / 2, dw, dh);
        resolve(canvas.toDataURL('image/jpeg', 0.72));
      } catch (e) {
        resolve(null);
      }
    };

    const bail = setTimeout(() => resolve(null), 4000);

    if (item.type === 'image') {
      const img = new Image();
      img.onload  = () => { clearTimeout(bail); draw(img, img.naturalWidth, img.naturalHeight); };
      img.onerror = () => { clearTimeout(bail); resolve(null); };
      img.src = item.url;
    } else {
      const video = document.createElement('video');
      video.muted = true;
      video.playsInline = true;
      video.preload = 'metadata';
      video.onloadeddata = () => { clearTimeout(bail); draw(video, video.videoWidth, video.videoHeight); };
      video.onerror = () => { clearTimeout(bail); resolve(null); };
      video.src = item.url;
      video.onloadedmetadata = () => {
        try { video.currentTime = Math.min(0.5, video.duration / 4); } catch (e) { /* seek unsupported */ }
      };
    }
  });
}

function resetComposer() {
  state.media.forEach((m) => URL.revokeObjectURL(m.url));
  state.media = [];
  state.captions = [];
  state.activeCaption = null;
  state.tags = [];

  el.postName.value = '';
  el.captionText.value = '';
  el.captionList.innerHTML = '';
  el.captionList.hidden = true;
  el.captionEdit.hidden = true;
  el.hashtagBlock.hidden = true;
  el.captionEmpty.hidden = false;
  el.btnGenerate.innerHTML = '<span class="spark">&#10022;</span> Generate AI Caption';

  renderMedia();
  updateCharCount();
  renderLivePreview();
}

/* ============================================================
   7. Dashboard status table
   ============================================================ */

const platformLabel = (p) =>
  p === 'both' ? 'Facebook + TikTok' : p === 'tiktok' ? 'TikTok' : 'Facebook';

function platformBadges(p) {
  const fb = '<span class="plat-badge fb">Facebook</span>';
  const tt = '<span class="plat-badge tt">TikTok</span>';
  return `<span class="plat">${p === 'both' ? fb + tt : p === 'tiktok' ? tt : fb}</span>`;
}

const STATUS_META = {
  scheduled: { icon: '✅', text: 'Scheduled' },
  pending:   { icon: '⚠️', text: 'Pending' },
  posted:    { icon: '✅', text: 'Posted' },
};

el.filterSeg.addEventListener('click', (e) => {
  const btn = e.target.closest('.seg-btn');
  if (!btn) return;
  state.filter = btn.dataset.filter;
  $$('#filterSeg .seg-btn').forEach((b) => b.classList.toggle('active', b === btn));
  renderQueue();
});

el.btnClear.addEventListener('click', () => {
  if (!state.queue.length) return;
  if (!confirm(`Remove all ${state.queue.length} post(s) from the queue?`)) return;
  state.queue = [];
  save();
  renderQueue();
  renderStats();
  toast('Queue cleared.', 'ok', false);
});

el.queueBody.addEventListener('click', (e) => {
  const btn = e.target.closest('[data-act]');
  if (!btn) return;
  const post = state.queue.find((p) => p.id === btn.dataset.id);
  if (!post) return;

  if (btn.dataset.act === 'delete') {
    state.queue = state.queue.filter((p) => p.id !== post.id);
    save();
    renderQueue();
    renderStats();
    toast(`"${post.name}" removed from the queue.`, 'ok', false);
  } else if (btn.dataset.act === 'now') {
    post.status = 'posted';
    post.at = new Date().toISOString();
    save();
    renderQueue(post.id);
    toast(`"${post.name}" published immediately.`, 'ok');
  } else if (btn.dataset.act === 'view') {
    viewPost(post);
  }
});

function viewPost(post) {
  const d = {
    name: post.name,
    caption: post.caption,
    tags: post.tags || [],
    at: post.at,
    platform: post.platform,
    media: post.thumb ? [{ type: 'image', url: post.thumb, name: post.name }] : [],
  };
  const views = post.platform === 'both' ? ['facebook', 'tiktok'] : [post.platform];
  el.modalBody.style.gridTemplateColumns = views.length > 1 ? '1fr 1fr' : '1fr';
  el.modalBody.innerHTML = views.map((v) => `
    <div>
      <div class="modal-col-label">${v === 'tiktok' ? 'TikTok' : 'Facebook'}</div>
      ${mockHTML(v, d)}
    </div>`).join('');
  el.modalHint.textContent =
    `${STATUS_META[post.status].text} · ${fmtDateTime(post.at)} · ${post.count} media file(s)`;

  // Viewing an existing post — the footer's schedule action belongs to the draft, not this.
  el.modalSchedule.hidden = true;
  el.modalBack.textContent = 'Close';
  el.modal.hidden = false;
}

function renderQueue(flashId) {
  const rows = state.queue.filter((p) => state.filter === 'all' || p.status === state.filter);

  el.queueEmpty.hidden = rows.length > 0;
  el.queueEmpty.textContent = state.queue.length
    ? `No "${state.filter}" posts.`
    : 'Nothing in the queue yet. Schedule your first post above.';

  el.queueBody.innerHTML = rows.map((p) => {
    const meta = STATUS_META[p.status] || STATUS_META.pending;
    const thumb = p.thumb
      ? `<img class="cell-thumb" src="${p.thumb}" alt="">`
      : `<div class="cell-thumb ph">${p.kind === 'video' ? '\u{1F3AC}' : '\u{1F5BC}️'}</div>`;

    return `
      <tr data-row="${p.id}" class="${p.id === flashId ? 'flash' : ''}">
        <td>
          <div class="cell-post">
            ${thumb}
            <div>
              <div class="cell-name">${esc(p.name)}</div>
              <div class="cell-sub">${esc(p.caption || '')}</div>
            </div>
          </div>
        </td>
        <td>${platformBadges(p.platform)}</td>
        <td>
          <div class="time-main">${fmtDateTime(p.at)}</div>
          <div class="time-rel">${relTime(p.at)}</div>
        </td>
        <td><span class="status ${p.status}">${meta.icon} ${meta.text}</span></td>
        <td>
          <div class="row-actions">
            <button class="icon-btn" data-act="view" data-id="${p.id}" title="Preview">&#128065;</button>
            ${p.status !== 'posted'
              ? `<button class="icon-btn" data-act="now" data-id="${p.id}" title="Publish now">&#9889;</button>`
              : ''}
            <button class="icon-btn danger" data-act="delete" data-id="${p.id}" title="Delete">&times;</button>
          </div>
        </td>
      </tr>`;
  }).join('');

  el.statSched.textContent  = state.queue.filter((p) => p.status === 'scheduled').length;
  el.statPosted.textContent = state.queue.filter((p) => p.status === 'posted').length;
  el.navQueueCount.textContent = state.queue.length;
}

/**
 * The scheduler tick: anything whose time has arrived goes out.
 * Runs every 15 s and once on load, so posts scheduled in a previous
 * session are picked up correctly.
 */
function tick() {
  const now = Date.now();
  let changed = false;

  state.queue.forEach((p) => {
    if (p.status === 'scheduled' && new Date(p.at).getTime() <= now) {
      p.status = 'posted';
      changed = true;
      toast(`\u{1F680} "${p.name}" went live on ${platformLabel(p.platform)}.`, 'ok');
    }
  });

  if (changed) save();
  renderQueue();   // also refreshes the relative times
}

/* ============================================================
   12. Demo data
   ============================================================ */

const DEMO_POSTS = [
  { name: 'Baju Raya Video',        platform: 'tiktok',   hours:  32, status: 'scheduled',
    caption: 'POV: you found the Baju Raya that matches the whole family 👪✨',
    tags: ['#BajuRaya2026', '#SedondonRaya', '#FYP'], kind: 'video' },
  { name: 'Batik Premium Catalog',  platform: 'facebook', hours:  56, status: 'scheduled',
    caption: 'Premium Batik collection 2026. Direct from factory. Contact us for wholesale pricing.',
    tags: ['#BatikMalaysia', '#HargaKilang', '#MadeInMalaysia'], kind: 'image' },
  { name: 'Songket Wedding Set',    platform: 'both',     hours:  80, status: 'scheduled',
    caption: 'Sampin & Songket set — handcrafted for the big day. WhatsApp for the full catalogue.',
    tags: ['#Songket', '#PakaianTradisional', '#SupportLokal'], kind: 'image' },
  { name: 'Kain Pasang Promo',      platform: 'facebook', hours: -20, status: 'posted',
    caption: '⚡ FLASH SALE — Kain Batik by the metre at factory price for 48 hours only.',
    tags: ['#KainBatik', '#PromoRaya', '#ReadyStock'], kind: 'image' },
  { name: 'Tudung Bawal Restock',   platform: 'tiktok',   hours: -44, status: 'posted',
    caption: 'New arrival alert! 👀 Tudung range restocked — 1, 2 or 3?',
    tags: ['#TudungBawal', '#OOTD', '#ViralMalaysia'], kind: 'video' },
];

function seedDemo(announce) {
  const now = Date.now();
  const demo = DEMO_POSTS.map((d) => ({
    id: uid(),
    name: d.name,
    caption: d.caption,
    tags: d.tags,
    platform: d.platform,
    at: new Date(now + d.hours * 3600000).toISOString(),
    status: d.status,
    kind: d.kind,
    count: d.kind === 'video' ? 1 : 3,
    thumb: null,
  }));

  state.queue = demo.concat(state.queue);
  save();
  renderQueue();
  renderStats();
  if (announce) toast(`${demo.length} demo posts loaded into the queue.`, 'ok');
}

el.btnDemo.addEventListener('click', () => seedDemo(true));

/* ============================================================
   Boot
   ============================================================ */

function clock() {
  const d = new Date();
  el.clock.textContent =
    d.toLocaleDateString('en-GB', { weekday: 'short', day: '2-digit', month: 'short' }) +
    `  ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

// First ever visit: fill the dashboard so it doesn't look empty.
if (!readStore(SEEDED_KEY, false)) {
  seedDemo(false);
  try { localStorage.setItem(SEEDED_KEY, 'true'); } catch (e) { /* private mode */ }
}

// A few starter notifications so the bell isn't empty on first load.
[
  ['Weekly report is ready — reach is up 12%.', 'info'],
  ['TikTok account connected successfully.', 'ok'],
  ['2 posts are queued for tonight\'s prime time slot.', 'info'],
].forEach(([text, kind]) => pushNotif(text, kind));

go(location.hash.slice(1) || 'dashboard');
renderMedia();
renderQueue();
renderStats();
renderLivePreview();
clock();
tick();

setInterval(clock, 20000);
setInterval(tick, 15000);

window.addEventListener('beforeunload', () => {
  state.media.forEach((m) => URL.revokeObjectURL(m.url));
});

})();
