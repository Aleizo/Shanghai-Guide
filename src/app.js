'use strict';
const G = JSON.parse(document.getElementById('data').textContent);
const $ = s => document.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const spotById = id => G.spots.find(s => s.id === id);
const catById = id => G.categories.find(c => c.id === id);
const zh = text => `<span lang="zh-Hans">${esc(text)}</span>`;

/* ---------- device ---------- */
const UA = navigator.userAgent;
const DEVICE = /Android/i.test(UA) ? 'android' : /iPhone|iPad|iPod|Macintosh/i.test(UA) ? 'iphone' : 'other';
const maps = (() => {
  const q = p => encodeURIComponent(`${p.cn.replace(/（.*?）/g, '')} ${p.address_cn}`);
  const apple = p => `https://maps.apple.com/?q=${q(p)}`;
  const amap = p => `https://uri.amap.com/search?keyword=${q(p)}&city=310000&src=guide&callnative=1`;
  return DEVICE === 'android'
    ? { main: amap, name: 'Amap', alt: null }
    : { main: apple, name: 'Apple Maps', alt: amap, altName: 'Amap' };
})();

/* ---------- saved on this phone ---------- */
const store = {
  get(k, fallback) { try { return JSON.parse(localStorage.getItem(k)) ?? fallback; } catch { return fallback; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* private mode: keep going without saving */ } },
};
let saved = store.get('sh_saved_ids', []);
let checked = store.get('sh_checklist', []);

/* ---------- opening hours ---------- */
const DAY = 1440;
const DAY_NAMES = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
function clock(m) {
  m = ((m % DAY) + DAY) % DAY;
  if (m === 0) return 'midnight';
  if (m === 720) return 'noon';
  const h = Math.floor(m / 60), r = m % 60;
  return `${h % 12 || 12}${r ? ':' + String(r).padStart(2, '0') : ''} ${h < 12 ? 'AM' : 'PM'}`;
}
function hoursTable(spot) {
  if (!Array.isArray(spot.week)) return '';
  const say = r => r.length ? r.map(([s, e]) => `${clock(s)} – ${clock(e)}`).join(', ') : 'Closed';
  const rows = [];
  for (const d of [1, 2, 3, 4, 5, 6, 0]) {
    const text = say(spot.week[d]), last = rows.at(-1);
    if (last?.text === text) last.to = d; else rows.push({ from: d, to: d, text });
  }
  const label = r => rows.length === 1 ? 'Every day' : r.from === r.to ? DAY_NAMES[r.from] : `${DAY_NAMES[r.from]} – ${DAY_NAMES[r.to]}`;
  return rows.map(r => `<div><dt>${label(r)}</dt><dd>${r.text}</dd></div>`).join('');
}

/* ---------- icons ---------- */
const icon = (d, fill = 'none') => `<svg viewBox="0 0 24 24" fill="${fill}" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
const I = {
  explore: icon('<circle cx="12" cy="12" r="9"/><path d="m15.5 8.5-2 5-5 2 2-5z"/>'),
  save: icon('<path d="M6 4h12v16l-6-4-6 4z"/>'),
  saveOn: icon('<path d="M6 4h12v16l-6-4-6 4z"/>', 'currentColor'),
  kit: icon('<path d="M12 3 5 6v5c0 4.500 2.900 8.300 7 10 4.100-1.700 7-5.500 7-10V6z"/><path d="m9 12 2 2 4-4"/>'),
  back: icon('<path d="m15 5-7 7 7 7"/>'),
  close: icon('<path d="M6 6l12 12M18 6 6 18"/>'),
  car: icon('<path d="M4 16v-4l2-5h12l2 5v4zM4 12h16M7 16v2M17 16v2"/>'),
  map: icon('<path d="M12 21c4-4.500 6-7.800 6-11a6 6 0 0 0-12 0c0 3.200 2 6.500 6 11z"/><circle cx="12" cy="10" r="2"/>'),
  search: icon('<circle cx="11" cy="11" r="6"/><path d="m20 20-4.500-4.500"/>'),
};

/* ---------- pieces ---------- */
const img = (file, lazy = true) => file ? `<img src="${SINGLE ? G.photos[file] : 'photos/' + encodeURIComponent(file)}" alt=""${lazy ? ' loading="lazy"' : ''} decoding="async">` : '';
const saveButton = s => {
  const on = saved.includes(s.id);
  return `<button class="round save" data-do="save" data-id="${s.id}" aria-pressed="${on}" aria-label="Save ${esc(s.name)}">${on ? I.saveOn : I.save}</button>`;
};
const card = s => `
  <li class="card" data-row="${s.id}">
    <a href="#/spot/${s.id}">${img(s.photo)}<span class="label"><strong>${esc(s.name)}</strong><span>${esc(s.summary)}</span></span></a>${saveButton(s)}
  </li>`;
const cards = list => `<ul class="cards">${list.map(card).join('')}</ul>`;
const topbar = title => `<header class="topbar"><button class="icon" data-do="back" aria-label="Back">${I.back}</button><h1>${esc(title)}</h1></header>`;

/* ---------- screens ---------- */
const homeView = () => `
  <header class="hero">${img(G.cover, false)}<h1>${esc(G.title)}</h1><a class="round" href="#/search" aria-label="Search">${I.search}</a></header>
  <div class="tiles">${G.categories.map(c => `<a class="tile" href="#/cat/${c.id}">${img(c.photo, false)}<strong>${esc(c.title)}</strong></a>`).join('')}</div>`;
const catView = id => topbar(catById(id).title) + cards(G.spots.filter(s => s.category === id));
const savedView = () => {
  const list = saved.map(spotById).filter(Boolean);
  return `<header class="topbar plain"><h1>Saved</h1></header>` + (list.length ? cards(list) : `<p class="empty">${I.save}<br>Tap the bookmark on a photo to keep it here.</p>`);
};
let query = '';
const find = () => {
  const plain = t => t.toLowerCase().replace(/[’']/g, '');
  const words = plain(query).split(/\s+/).filter(Boolean).map(w => w.length > 3 ? w.replace(/s$/, '') : w);
  return G.spots.filter(s => { const all = plain([s.name, s.cn, s.summary, s.why, s.tip, s.address, catById(s.category).title].join(' ')); return words.every(w => all.includes(w)); });
};
const resultsHTML = () => { const list = find(); return list.length ? cards(list) : '<p class="empty">Nothing found. Try “jazz” or “tailor”.</p>'; };
const searchView = () => `
  <header class="topbar"><button class="icon" data-do="back" aria-label="Back">${I.back}</button>
    <input id="q" type="search" value="${esc(query)}" placeholder="Jazz, dumplings, Bund…" aria-label="Search" autocomplete="off" enterkeyhint="search"></header>
  <div id="results">${resultsHTML()}</div>`;
const kitView = () => `
  <header class="topbar plain"><h1>Survival Kit</h1></header>
  <h2>Show a phrase</h2>
  <div class="phrases">${G.phrases.map(p => `<a href="#/show/${p.id}"><strong>${zh(p.cn)}</strong><span>${esc(p.en)}</span></a>`).join('')}</div>
  <h2>Before you land</h2>
  <div class="checks">${G.checklist.map(c => `<label><input type="checkbox" data-check="${c.id}" ${checked.includes(c.id) ? 'checked' : ''}><span><strong>${esc(c.title)}</strong><span>${esc(c[DEVICE] || c.detail)}</span></span></label>`).join('')}</div>`;

const line = (name, value) => value ? `<div><dt>${name}</dt><dd>${value}</dd></div>` : '';
const spotView = s => `
  <div class="photo">${img(s.photo, false)}<button class="round float" data-do="back" aria-label="Back">${I.back}</button>${saveButton(s)}</div>
  <div class="body">
    <h1>${esc(s.name)}</h1>
    <p class="summary">${esc(s.summary)}</p>
    <div class="actions">
      <a class="btn primary" href="${esc(maps.main(s))}" target="_blank" rel="noopener">${I.map} Map</a>
      <a class="btn" href="#/show/${s.id}">${I.car} Show driver</a>
    </div>
    <details>
      <summary>Hours and tips</summary>
      <p>${esc(s.why)}</p>
      <p>${esc(s.tip)}</p>
      <dl>
        ${hoursTable(s)}
        ${line('Last entry', s.last_entry && clock(s.last_entry))}
        ${line(Array.isArray(s.week) ? 'Note' : 'When', esc(s.hours_note))}
        ${line('Cost', esc(s.cost))}
        ${line('Phone', s.phone && `<a href="tel:${esc(s.phone.replace(/\s/g, ''))}">${esc(s.phone)}</a>`)}
        ${line('Address', `${esc(s.address)}<br>${zh(s.address_cn)}`)}
      </dl>
      ${maps.alt ? `<a class="alt" href="${esc(maps.alt(s))}" target="_blank" rel="noopener">Open in ${maps.altName}</a>` : ''}
      ${s.credit ? `<p class="credit">Photo: ${esc(s.credit)}</p>` : ''}
    </details>
  </div>`;

/* ---------- the card you hold up ---------- */
function cardFor(key) {
  const s = spotById(key);
  if (s) return { ...s, ride: true };
  const p = G.phrases.find(x => x.id === key);
  return p && { name: p.en, cn: p.cn };
}
function pieces(text, cls) {
  const parts = text.trim().replace(/（/g, ' （').split(/\s+/);
  const width = s => [...s].reduce((n, ch) => n + (ch.charCodeAt(0) > 255 ? 1 : .6), 0);
  return `<p class="${cls}" lang="zh-Hans" style="--n:${Math.max(...parts.map(width)) + .5}">${parts.map(p => `<span>${esc(p)}</span>`).join(' ')}</p>`;
}
function cardView(key) {
  const c = cardFor(key);
  return `
    <button class="icon" data-do="back" aria-label="Close">${I.close}</button>
    <div class="card-main">
      ${c.ride ? '<p class="ask" lang="zh-Hans">请送我到</p>' : ''}
      ${pieces(c.cn, 'say')}
      ${c.address_cn ? pieces(c.address_cn, 'addr') : ''}
      <p class="en">${esc(c.name)}</p>
    </div>
    ${c.ride ? `<button class="btn light" data-do="copy" data-key="${esc(key)}">Copy for DiDi</button>` : '<span></span>'}`;
}
let wakeLock = null;
async function keepAwake(on) {
  try {
    if (on && !wakeLock && document.visibilityState === 'visible') wakeLock = await navigator.wakeLock?.request('screen');
    else if (!on && wakeLock) { await wakeLock.release(); wakeLock = null; }
  } catch { wakeLock = null; }
}


/* ---------- routing: every screen has an address, so Back always works ---------- */
function parse() {
  const [name = '', id] = location.hash.replace(/^#\/?/, '').split('/');
  if (name === 'spot' && spotById(id)) return { name, id };
  if (name === 'show' && cardFor(id)) return { name, id };
  if (name === 'cat' && catById(id)) return { name, id };
  if (['saved', 'kit', 'search'].includes(name)) return { name };
  return { name: 'home' };
}
let browse = null, spotShown = null, cardShown = null, lastFocus = null;
let goingBack = false, position = history.state?.i ?? 0;
const scrolls = new Map();

const views = { home: homeView, cat: catView, saved: savedView, kit: kitView, search: searchView };
function draw() {
  $('#browse').innerHTML = views[browse.name](browse.id);
  $('#browse').dataset.view = browse.name;
}
function showBrowse(r) {
  const el = $('#browse'), key = x => x.name + (x.id || '');
  if (browse) scrolls.set(key(browse), el.scrollTop);
  if (r.name === 'search' && !goingBack) query = '';
  browse = r;
  draw();
  el.scrollTop = goingBack ? scrolls.get(key(r)) || 0 : 0;
  const tab = (href, label, ic, on) => `<a href="${href}" ${on ? 'aria-current="page"' : ''}>${ic}<span>${label}</span></a>`;
  $('#tabs').innerHTML = tab('#/', 'Explore', I.explore, ['home', 'cat', 'search'].includes(r.name)) + tab('#/saved', 'Saved', I.save, r.name === 'saved') + tab('#/kit', 'Survival', I.kit, r.name === 'kit');
  if (r.name === 'search' && !goingBack) $('#q').focus();
}
function route() {
  const i = history.state?.i;
  goingBack = i !== undefined && i < position;
  position = i ?? position + 1;
  if (i === undefined) history.replaceState({ i: position }, '');
  const r = parse(), isCard = r.name === 'show', isSpot = r.name === 'spot';
  // a shared link can land straight on a place: give it a page to sit on
  if ((isCard || isSpot) && !browse) showBrowse(isSpot ? { name: 'cat', id: spotById(r.id).category } : { name: 'home' });

  if (isCard) {
    lastFocus = document.activeElement;
    $('#card').innerHTML = cardView(r.id);
    $('#card').hidden = false;
    $('#card').scrollTop = 0;
    $('#card button').focus({ preventScroll: true });
  } else if (cardShown) {
    $('#card').hidden = true;
    if (lastFocus?.isConnected) lastFocus.focus({ preventScroll: true });
  }
  cardShown = isCard ? r.id : null;
  $('#app').inert = isCard;
  keepAwake(isCard);
  if (isCard) return;

  if (isSpot) {
    if (spotShown !== r.id) { $('#detail').innerHTML = spotView(spotById(r.id)); $('#detail').scrollTop = 0; }
    spotShown = r.id;
  } else {
    const under = spotShown && browse.name === r.name && browse.id === r.id;
    spotShown = null;
    if (!under) showBrowse(r);
  }
  $('#detail').hidden = !isSpot;
  document.body.classList.toggle('has-detail', isSpot);
  mark();
  fit();
  document.title = isSpot ? `${spotById(r.id).name} · ${G.title}` : G.title;
}
const mark = () => $$('[data-row]').forEach(el => el.classList.toggle('current', el.dataset.row === spotShown));
// On a narrow screen the place covers the list, so take the list out of tab order. Runs again on fold and unfold.
const wide = matchMedia('(min-width: 600px)');
function fit() { $('#browse').inert = !!spotShown && !wide.matches; }
wide.addEventListener('change', fit);

function back() {
  if (position > 0) return history.back();
  history.replaceState({ i: 0 }, '', parse().name === 'spot' ? `#/cat/${spotById(parse().id).category}` : '#/');
  route();
}

/* ---------- actions ---------- */
let toastTimer;
function toast(text) {
  const el = $('#toast');
  el.textContent = text;
  el.classList.add('on');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('on'), 2200);
}
async function copy(text) {
  let ok = false;
  try { await navigator.clipboard.writeText(text); ok = true; } catch {
    const t = Object.assign(document.createElement('textarea'), { value: text, readOnly: true });
    t.style.cssText = 'position:fixed;top:0;opacity:0;font-size:16px';
    $('#card').append(t);
    t.select(); t.setSelectionRange(0, text.length);
    try { ok = document.execCommand('copy'); } catch { /* reported below */ }
    t.remove();
  }
  toast(ok ? 'Copied' : 'Copy failed. Press and hold the address');
}
const actions = {
  back,
  save(b) {
    const id = b.dataset.id;
    saved = saved.includes(id) ? saved.filter(x => x !== id) : [...saved, id];
    store.set('sh_saved_ids', saved);
    $$('[data-do=save]').forEach(x => { const on = saved.includes(x.dataset.id); x.setAttribute('aria-pressed', on); x.innerHTML = on ? I.saveOn : I.save; });
    if (browse.name === 'saved') { const y = $('#browse').scrollTop; draw(); mark(); $('#browse').scrollTop = y; }
  },
  copy(b) { const c = cardFor(b.dataset.key); copy(`${c.cn} ${c.address_cn}`); },
};
document.addEventListener('click', e => {
  const b = e.target.closest('[data-do]');
  if (b) { e.preventDefault(); actions[b.dataset.do](b); }
});
document.addEventListener('input', e => {
  if (e.target.id !== 'q') return;
  query = e.target.value.trim();
  $('#results').innerHTML = resultsHTML();
  mark();
});
document.addEventListener('change', e => {
  const id = e.target.dataset?.check;
  if (!id) return;
  checked = e.target.checked ? [...checked, id] : checked.filter(x => x !== id);
  store.set('sh_checklist', checked);
});
document.addEventListener('keydown', e => { if (e.key === 'Escape' && (cardShown || spotShown)) back(); });
document.addEventListener('error', e => { if (e.target.tagName === 'IMG') e.target.remove(); }, true);
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') wakeLock = null; else if (cardShown) keepAwake(true); });

addEventListener('popstate', route);
history.scrollRestoration = 'manual';
route();
if (!SINGLE && 'serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(() => {});
