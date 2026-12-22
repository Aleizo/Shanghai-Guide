'use strict';
const G = JSON.parse(document.getElementById('data').textContent);
const $ = s => document.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const spotById = id => G.spots.find(s => s.id === id);
const catById = id => G.categories.find(c => c.id === id);
const zh = (text, cls = '') => `<span lang="zh-Hans" class="${cls}">${esc(text)}</span>`;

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
let hotel = store.get('sh_hotel', null) || (G.hotels.length === 1 ? G.hotels[0] : null);
const savedSpots = () => saved.map(spotById).filter(Boolean);

/* ---------- Shanghai time and opening hours ---------- */
const DAY = 1440;
const DAY_NAMES = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
function shanghaiNow() {
  const d = new Date(Date.now() + 8 * 3600e3);          // China has one time zone and no daylight saving
  return { day: d.getUTCDay(), min: d.getUTCHours() * 60 + d.getUTCMinutes() };
}
function clock(m) {
  m = ((m % DAY) + DAY) % DAY;
  if (m === 0) return 'midnight';
  if (m === 720) return 'noon';
  const h = Math.floor(m / 60), r = m % 60;
  return `${h % 12 || 12}${r ? ':' + String(r).padStart(2, '0') : ''} ${h < 12 ? 'AM' : 'PM'}`;
}
// open: true / false / null when the guide doesn't know
function status(spot, now = shanghaiNow()) {
  if (spot.week === 'always') return { open: true, text: 'Open any time', short: 'Any time' };
  if (spot.week === 'unknown') return { open: null, text: 'Check hours', short: 'Check hours' };
  for (const back of [0, 1]) {                           // yesterday's hours can run past midnight
    const t = now.min + back * DAY;
    for (const [s, e] of spot.week[(now.day - back + 7) % 7]) {
      if (t < s || t >= e) continue;
      if (spot.last_entry && t >= spot.last_entry) continue;
      const end = spot.last_entry ?? e;
      return { open: true, soon: end - t <= 45, text: spot.last_entry ? `Open, last entry ${clock(end)}` : `Open until ${clock(end)}`, short: `Until ${clock(end)}` };
    }
  }
  for (let i = 0; i < 8; i++) {
    const d = (now.day + i) % 7;
    const next = spot.week[d].find(([s]) => i > 0 || s > now.min);
    if (!next) continue;
    const when = i === 0 ? '' : i === 1 ? ' tomorrow' : ` ${DAY_NAMES[d]}`;
    return { open: false, wait: i * DAY + next[0] - now.min, text: `Closed, opens ${clock(next[0])}${when}`, short: `Opens ${clock(next[0])}${when}` };
  }
  return { open: false, wait: Infinity, text: 'Closed', short: 'Closed' };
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
const partOfDay = m => m < 300 ? 'late' : m < 690 ? 'morning' : m < 1020 ? 'afternoon' : m < 1320 ? 'evening' : 'late';

/* ---------- icons ---------- */
const icon = (d, fill = 'none') => `<svg viewBox="0 0 24 24" fill="${fill}" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
const I = {
  explore: icon('<circle cx="12" cy="12" r="9"/><path d="m15.5 8.5-2 5-5 2 2-5z"/>'),
  save: icon('<path d="M6 4h12v16l-6-4-6 4z"/>'),
  saveOn: icon('<path d="M6 4h12v16l-6-4-6 4z"/>', 'currentColor'),
  kit: icon('<path d="M12 3 5 6v5c0 4.5 2.9 8.3 7 10 4.100-1.700 7-5.500 7-10V6z"/><path d="m9 12 2 2 4-4"/>'),
  back: icon('<path d="m15 5-7 7 7 7"/>'),
  close: icon('<path d="M6 6l12 12M18 6 6 18"/>'),
  car: icon('<path d="M4 16v-4l2-5h12l2 5v4zM4 12h16M7 16v2M17 16v2"/>'),
  map: icon('<path d="M12 21c4-4.500 6-7.800 6-11a6 6 0 0 0-12 0c0 3.200 2 6.500 6 11z"/><circle cx="12" cy="10" r="2"/>'),
  call: icon('<path d="M5 4h4l1.500 4.500L8 10a12 12 0 0 0 6 6l1.500-2.500L20 15v4a1 1 0 0 1-1 1A15 15 0 0 1 4 5a1 1 0 0 1 1-1z"/>'),
  copy: icon('<rect x="9" y="9" width="11" height="11" rx="2"/><path d="M5 15V5a1 1 0 0 1 1-1h9"/>'),
  search: icon('<circle cx="11" cy="11" r="6"/><path d="m20 20-4.500-4.500"/>'),
  hotel: icon('<path d="M3 19V6M3 15h18v4M21 15v-2a3 3 0 0 0-3-3h-8v5"/><circle cx="6.500" cy="11.500" r="1.500"/>'),
  next: icon('<path d="m9 5 7 7-7 7"/>'),
};

/* ---------- pieces ---------- */
function photo(spot, cls) {
  const cat = catById(spot.category);
  const word = spot.cover || spot.cn.replace(/[^\u4e00-\u9fff]/g, '').slice(0, 2);
  return `<span class="photo ${cls} c-${esc(spot.category)}"><span class="cover" lang="zh-Hans" aria-hidden="true">${esc(word || cat.emoji)}</span>${
    spot.photo ? `<img src="${esc(spot.photo)}" alt="" loading="lazy" decoding="async">` : ''}</span>`;
}
function badge(spot, form = 'short') {
  const s = status(spot);
  return `<span class="status ${s.open === true ? (s.soon ? 'soon' : 'open') : s.open === false ? 'shut' : ''}" data-status="${spot.id}" data-form="${form}">${s[form]}</span>`;
}
const saveButton = spot => {
  const on = saved.includes(spot.id);
  return `<button class="save" data-do="save" data-id="${spot.id}" aria-pressed="${on}" aria-label="Save ${esc(spot.name)}">${on ? I.saveOn : I.save}</button>`;
};
const row = (spot, note = '') => `
  <li class="row" data-row="${spot.id}">
    <a href="#/spot/${spot.id}">
      ${photo(spot, 'thumb')}
      <span class="row-text">
        <strong>${esc(spot.name)}</strong>
        <span class="sub">${esc(note || spot.summary)}</span>
        <span class="meta">${badge(spot)}<span>${esc(spot.price)}</span><span class="area">${esc(G.areas[spot.area])}</span></span>
      </span>
    </a>${saveButton(spot)}
  </li>`;
const rows = list => `<ul class="rows">${list.map(s => row(s)).join('')}</ul>`;
const topbar = (title, extra = '') => `<header class="topbar"><button class="icon" data-do="back" aria-label="Back">${I.back}</button><h1>${title}</h1>${extra}</header>`;

/* ---------- screens ---------- */
function hotelCard() {
  if (hotel) return `
    <div class="hotel">
      <a class="hotel-go" href="#/show/hotel">${I.hotel}<span><strong>Back to the hotel</strong><span class="sub">${esc(hotel.name)}</span></span><span class="pill">Show driver</span></a>
      <a class="quiet" href="#/hotel">Change</a>
    </div>`;
  return `
    <div class="hotel empty"><a class="hotel-go" href="#/hotel">${I.hotel}<span><strong>Where are you staying?</strong><span class="sub">Add it once, then get back with one tap</span></span>${I.next}</a></div>`;
}

function nowPicks() {
  const part = partOfDay(shanghaiNow().min);
  const list = G.spots.map(s => ({ s, st: status(s) }));
  const open = list.filter(x => x.st.open && !x.st.soon);
  const fits = open.filter(x => x.s.good.includes(part)).sort((a, b) => a.s.good.length - b.s.good.length);  // most fitting first
  if (fits.length >= 2) {
    // one from each category first, so the list isn't four bars in a row
    const seen = new Set(), first = [], rest = [];
    for (const x of fits) (seen.has(x.s.category) ? rest : first).push(x), seen.add(x.s.category);
    return { title: { morning: 'Good this morning', afternoon: 'Good this afternoon', evening: 'Good this evening', late: 'Still going' }[part], spots: [...first, ...rest].slice(0, 4).map(x => x.s) };
  }
  return { title: 'Opening next', spots: list.filter(x => x.st.open === false).sort((a, b) => a.st.wait - b.st.wait).slice(0, 4).map(x => x.s) };
}

function homeView() {
  const now = shanghaiNow(), picks = nowPicks();
  const openCount = G.spots.filter(s => status(s, now).open).length;
  return `
    <header class="masthead">
      <p class="time">Shanghai, <span data-clock>${DAY_NAMES[now.day]} ${clock(now.min)}</span></p>
      <h1>${esc(G.title)}</h1>
      <p class="tagline">${esc(G.tagline)}</p>
    </header>
    <a class="searchlink" href="#/list?focus=1">${I.search}<span>Search dumplings, jazz, Bund…</span></a>
    ${hotelCard()}
    <section>
      <div class="head"><h2>${picks.title}</h2><a href="#/list?open=1">All open now (${openCount})</a></div>
      ${rows(picks.spots)}
    </section>
    <section>
      <div class="head"><h2>Browse</h2><a href="#/list">All ${G.spots.length} places</a></div>
      <div class="cats">
        ${G.categories.map(c => `<a class="cat" href="#/list?cat=${c.id}"><span class="emoji" aria-hidden="true">${c.emoji}</span><strong>${esc(c.title)}</strong><span class="sub">${esc(c.subtitle)}</span></a>`).join('')}
        <a class="cat" href="#/kit"><span class="emoji" aria-hidden="true">🧭</span><strong>Survival Kit</strong><span class="sub">Phrases, airport rides, setup</span></a>
      </div>
    </section>
    <section>
      <div class="head"><h2>Ready-made days</h2></div>
      <div class="days">${G.days.map(d => `<a class="day" href="#/day/${d.id}"><span><strong>${esc(d.title)}</strong><span class="sub">${esc(d.subtitle)}</span></span>${I.next}</a>`).join('')}</div>
    </section>
    <p class="fine">Hours and prices checked ${esc(G.checked)}. They can change on public holidays, so call first if it matters.</p>`;
}

const haystack = s => [s.name, s.cn, s.summary, s.why, s.tip, s.address, s.address_cn, G.areas[s.area], catById(s.category).title, catById(s.category).subtitle].join(' ').toLowerCase().replace(/[’']/g, '');
function matches(f) {
  const words = (f.q || '').toLowerCase().replace(/[’']/g, '').split(/\s+/).filter(Boolean);
  return G.spots.filter(s =>
    (!f.cat || s.category === f.cat) && (!f.area || s.area === f.area) &&
    (!f.open || status(s).open) && words.every(w => haystack(s).includes(w)));
}
function resultsHTML(f) {
  const list = matches(f);
  if (list.length) return `<p class="count">${list.length} ${list.length === 1 ? 'place' : 'places'}</p>${rows(list)}`;
  return `<div class="nothing"><strong>Nothing fits all of that.</strong><p>${f.open ? 'Some places may just be closed right now.' : 'Try “jazz”, “dumplings” or “tailor”.'}</p><button class="btn" data-do="clear">Clear filters</button></div>`;
}
function listView(f) {
  const chip = (key, value, label) => `<button class="chip" data-do="filter" data-key="${key}" data-value="${value}" aria-pressed="${f[key] === value}">${esc(label)}</button>`;
  const cat = catById(f.cat);
  return `
    ${topbar(cat ? `${cat.emoji} ${esc(cat.title)}` : 'All places')}
    <div class="search">${I.search}<input id="q" type="search" value="${esc(f.q || '')}" placeholder="Search" aria-label="Search places" autocomplete="off" enterkeyhint="search"></div>
    <div class="chips" role="group" aria-label="Filters">
      ${chip('open', '1', 'Open now')}
      ${Object.entries(G.areas).filter(([id]) => G.spots.some(s => s.area === id)).map(([id, label]) => chip('area', id, label)).join('')}
    </div>
    <div class="chips" role="group" aria-label="Category">
      ${G.categories.map(c => chip('cat', c.id, `${c.emoji} ${c.title.split(' & ')[0]}`)).join('')}
    </div>
    <div id="results">${resultsHTML(f)}</div>`;
}

function savedView() {
  const list = savedSpots();
  return `
    <header class="masthead"><h1>My shortlist</h1><p class="tagline">Kept on this phone.</p></header>
    ${list.length ? rows(list) : `<div class="nothing"><strong>Nothing saved yet</strong><p>Tap the bookmark next to any place to keep it here.</p><a class="btn" href="#/list">See all places</a></div>`}`;
}

function kitView() {
  const phrase = p => `<a class="phrase" href="#/show/${p.id}"><span><strong>${esc(p.en)}</strong>${zh(p.cn, 'cn')}</span>${I.next}</a>`;
  const ride = r => `<a class="phrase" href="#/show/${r.id}"><span><strong>${esc(r.name)}</strong>${zh(r.cn, 'cn')}</span>${I.next}</a>`;
  const ready = G.checklist.filter(c => checked.includes(c.id)).length;
  return `
    <header class="masthead"><h1>Survival Kit</h1><p class="tagline">Tap a card and hold up your phone.</p></header>
    <section><div class="head"><h2>Rides</h2></div>${hotelCard()}<div class="phrases">${G.rides.map(ride).join('')}</div></section>
    ${G.phrases.map(g => `<section><div class="head"><h2>${esc(g.group)}</h2></div><div class="phrases">${g.items.map(phrase).join('')}</div></section>`).join('')}
    <section><div class="head"><h2>Emergency</h2></div>
      <div class="sos">${G.emergency.map(e => `<a href="tel:${esc(e.number)}"><strong>${esc(e.number)}</strong><span>${esc(e.label)}</span></a>`).join('')}</div></section>
    <section><div class="head"><h2>Before you land</h2><span class="sub" id="ready">${ready} of ${G.checklist.length} done</span></div>
      <div class="checks">${G.checklist.map(c => `
        <label class="check"><input type="checkbox" data-check="${c.id}" ${checked.includes(c.id) ? 'checked' : ''}>
        <span><strong>${esc(c.title)}</strong><span class="sub">${esc(c[DEVICE] || c.detail)}</span></span></label>`).join('')}</div></section>`;
}

function dayView(day) {
  return `
    ${topbar(esc(day.title))}
    <p class="lead">${esc(day.subtitle)}</p>
    <ol class="stops">${day.stops.map(s => {
      const spot = s.spot && spotById(s.spot);
      return `<li><span class="when">${esc(s.time)}</span>${spot ? `<ul class="rows">${row(spot, s.text)}</ul>` : `<p class="step">${esc(s.text)}</p>`}</li>`;
    }).join('')}</ol>
    <button class="btn wide" data-do="save-day" data-id="${day.id}">${I.save} Save this day</button>`;
}

function hotelView() {
  const h = hotel || {};
  return `
    ${topbar('Your hotel')}
    ${G.hotels.length ? `<p class="lead">Pick yours.</p><div class="phrases">${G.hotels.map((x, i) => `<button class="phrase" data-do="pick-hotel" data-i="${i}"><span><strong>${esc(x.name)}</strong>${zh(x.cn, 'cn')}</span>${I.next}</button>`).join('')}</div><p class="lead">Staying somewhere else?</p>`
      : '<p class="lead">Paste the Chinese name and address from your booking, or ask the front desk to type them in for you.</p>'}
    <form id="hotel-form" class="form">
      <label>Hotel name<input name="name" required maxlength="80" value="${esc(h.name)}" autocomplete="off"></label>
      <label>Name in Chinese<input name="cn" maxlength="60" lang="zh-Hans" value="${esc(h.cn)}" placeholder="酒店名称" autocomplete="off"></label>
      <label>Address in Chinese<textarea name="address_cn" required rows="2" maxlength="160" lang="zh-Hans" placeholder="酒店地址">${esc(h.address_cn)}</textarea></label>
      <p class="error" id="hotel-error" role="alert"></p>
      <button class="btn wide">Save hotel</button>
      <p class="fine">Stays on this phone. Nothing is sent anywhere.</p>
    </form>`;
}

function spotView(spot) {
  return `
    <div class="hero">${photo(spot, 'big')}
      <button class="icon float" data-do="back" aria-label="Back">${I.back}</button>${saveButton(spot)}
    </div>
    <div class="body">
      <h1>${esc(spot.name)}</h1>
      <p class="cn">${zh(spot.cn)}</p>
      <p class="facts">${badge(spot, 'text')}<span>${esc(spot.price)}</span><span>${esc(G.areas[spot.area])}</span></p>
      <div class="actions ${spot.phone ? 'three' : ''}">
        <a class="btn primary" href="#/show/${spot.id}">${I.car} Show driver</a>
        <a class="btn" href="${esc(maps.main(spot))}" target="_blank" rel="noopener">${I.map} Map</a>
        ${spot.phone ? `<a class="btn" href="tel:${esc(spot.phone.replace(/\s/g, ''))}">${I.call} Call</a>` : ''}
      </div>
      <p class="why">${esc(spot.why)}</p>
      <div class="tip"><h2>Insider tip</h2><p>${esc(spot.tip)}</p></div>
      <dl class="info">
        ${hoursTable(spot)}
        ${spot.last_entry ? `<div><dt>Last entry</dt><dd>${clock(spot.last_entry)}</dd></div>` : ''}
        ${spot.hours_note ? `<div><dt>${Array.isArray(spot.week) ? 'Note' : 'When'}</dt><dd>${esc(spot.hours_note)}</dd></div>` : ''}
        ${spot.cost ? `<div><dt>Cost</dt><dd>${esc(spot.cost)}</dd></div>` : ''}
        <div><dt>Address</dt><dd>${esc(spot.address)}<br>${zh(spot.address_cn)}<br>
          <button class="textbtn" data-do="copy" data-key="${spot.id}">Copy for DiDi</button>
          ${maps.alt ? `<a class="textbtn" href="${esc(maps.alt(spot))}" target="_blank" rel="noopener">Open in ${maps.altName}</a>` : ''}</dd></div>
        ${spot.phone ? `<div><dt>Phone</dt><dd>${esc(spot.phone)}</dd></div>` : ''}
      </dl>
      <p class="fine">Checked ${esc(spot.checked || G.checked)}.${spot.credit ? ` Photo: ${esc(spot.credit)}.` : ''}</p>
    </div>`;
}

/* ---------- the card you hold up ---------- */
function cardFor(key) {
  if (key === 'hotel') return hotel && { ...hotel, cn: hotel.cn || hotel.address_cn, address_cn: hotel.cn ? hotel.address_cn : '', ride: true };
  const place = spotById(key) || G.rides.find(r => r.id === key);
  if (place) return { ...place, ride: true };
  const p = G.phrases.flatMap(g => g.items).find(x => x.id === key);
  return p && { name: p.en, cn: p.cn, note: p.say };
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
      ${c.ride ? `<p class="ask" lang="zh-Hans">师傅您好，请送我到：</p>` : ''}
      ${pieces(c.cn, 'say')}
      ${c.address_cn ? pieces(c.address_cn, 'addr') : ''}
      <p class="en">${esc(c.name)}${c.ride && c.note ? `<br>${esc(c.note)}` : ''}${!c.ride && c.note ? `<br><i>${esc(c.note)}</i>` : ''}</p>
    </div>
    ${c.ride ? `<button class="btn light" data-do="copy" data-key="${esc(key)}">${I.copy} Copy for DiDi</button>` : '<span></span>'}`;
}
let wakeLock = null;
async function keepAwake(on) {
  try {
    if (on && !wakeLock && document.visibilityState === 'visible') wakeLock = await navigator.wakeLock?.request('screen');
    else if (!on && wakeLock) { await wakeLock.release(); wakeLock = null; }
  } catch { wakeLock = null; }
}

/* ---------- routing: every screen has an address, so Back always works ---------- */
function parse(hash = location.hash) {
  const [p, query = ''] = hash.replace(/^#\/?/, '').split('?');
  const [name = '', id] = p.split('/');
  const q = Object.fromEntries(new URLSearchParams(query));
  if (name === 'spot' && spotById(id)) return { name, id };
  if (name === 'show' && cardFor(id)) return { name, id };
  if (name === 'day' && G.days.some(d => d.id === id)) return { name, id };
  if (name === 'list') return { name, f: { cat: catById(q.cat) ? q.cat : undefined, area: G.areas[q.area] ? q.area : undefined, open: q.open === '1' ? '1' : undefined, q: q.q || undefined }, focus: q.focus };
  if (['saved', 'kit', 'hotel'].includes(name)) return { name };
  return { name: 'home' };
}
const listHash = f => { const s = new URLSearchParams(Object.entries(f).filter(([, v]) => v)).toString(); return '#/list' + (s ? '?' + s : ''); };

let browseKey = null, spotShown = null, cardShown = null, filters = {}, lastFocus = null;
const scrolls = new Map();

function drawBrowse(r) {
  const el = $('#browse');
  el.innerHTML = r.name === 'list' ? listView(filters) : r.name === 'saved' ? savedView() : r.name === 'kit' ? kitView()
    : r.name === 'day' ? dayView(G.days.find(d => d.id === r.id)) : r.name === 'hotel' ? hotelView() : homeView();
  el.dataset.view = r.name;
}
let browseRoute = null;
function showBrowse(r) {
  const el = $('#browse');
  const key = r.name + (r.id || '') + (r.name === 'list' ? (r.f.cat || '') : '');
  if (r.name === 'list') filters = r.f;
  if (browseKey !== null) scrolls.set(browseKey, el.scrollTop);
  const same = key === browseKey;
  browseRoute = r;
  drawBrowse(r);
  el.scrollTop = same || goingBack ? scrolls.get(key) || 0 : 0;
  browseKey = key;
  drawTabs();
}
function drawTabs() {
  const n = browseRoute?.name;
  const tab = (name, href, label, ic, on) => `<a href="${href}" ${on ? 'aria-current="page"' : ''}>${ic}<span>${label}</span></a>`;
  const count = savedSpots().length;
  $('#tabs').innerHTML = tab('home', '#/', 'Explore', I.explore, ['home', 'list', 'day'].includes(n))
    + tab('saved', '#/saved', `Saved${count ? ` (${count})` : ''}`, I.save, n === 'saved')
    + tab('kit', '#/kit', 'Survival', I.kit, ['kit', 'hotel'].includes(n));
}

let goingBack = false, position = history.state?.i ?? 0;
function route() {
  const i = history.state?.i;
  goingBack = i !== undefined && i < position;
  position = i ?? position + 1;
  if (i === undefined) history.replaceState({ i: position }, '');
  const r = parse();
  const card = r.name === 'show', spot = r.name === 'spot';
  // a shared link can land straight on a place or a card: give it a page to sit on
  if ((card || spot) && !browseRoute) showBrowse({ name: 'home' });

  if (card) {
    lastFocus = document.activeElement;
    $('#card').innerHTML = cardView(r.id);
    $('#card').hidden = false;
    $('#card').scrollTop = 0;
    $('#card button').focus({ preventScroll: true });
    cardShown = r.id;
  } else if (cardShown) {
    $('#card').hidden = true;
    cardShown = null;
    if (lastFocus?.isConnected) lastFocus.focus({ preventScroll: true });
  }
  $('#app').inert = card;
  keepAwake(card);
  if (card) return;

  const detail = $('#detail');
  if (spot) {
    if (spotShown !== r.id) { detail.innerHTML = spotView(spotById(r.id)); detail.scrollTop = 0; }
    spotShown = r.id;
  } else {
    const wasList = spotShown && browseRoute && JSON.stringify(browseRoute) === JSON.stringify(r);
    spotShown = null;
    if (!wasList) showBrowse(r); else tick();
  }
  detail.hidden = !spot;
  document.body.classList.toggle('has-detail', spot);
  $$('[data-row]').forEach(el => el.classList.toggle('current', el.dataset.row === spotShown));
  fit();
  document.title = spot ? `${spotById(r.id).name} · ${G.title}` : G.title;
  if (r.focus) { history.replaceState(history.state, '', listHash(filters)); browseRoute = parse(); $('#q')?.focus(); }
}
// On a narrow screen the place covers the list, so take the list out of tab order. Runs again on fold and unfold.
const wide = matchMedia('(min-width: 600px)');
function fit() { $('#browse').inert = !!spotShown && !wide.matches; }
wide.addEventListener('change', fit);

function back() {
  if (position > 0) return history.back();
  const parent = { spot: '#/list', hotel: '#/kit' }[parse().name] || '#/';
  history.replaceState({ i: 0 }, '', parent);
  position = 0;
  route();
}

/* ---------- actions ---------- */
let toastTimer;
function toast(text, undo) {
  const el = $('#toast');
  el.innerHTML = `<span>${esc(text)}</span>${undo ? '<button>Undo</button>' : ''}`;
  if (undo) el.querySelector('button').onclick = () => { undo(); el.classList.remove('on'); };
  el.classList.add('on');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('on'), undo ? 5000 : 2200);
}
async function copy(text) {
  let ok = false;
  try { await navigator.clipboard.writeText(text); ok = true; } catch {
    const t = Object.assign(document.createElement('textarea'), { value: text, readOnly: true });
    t.style.cssText = 'position:fixed;top:0;opacity:0;font-size:16px';
    (cardShown ? $('#card') : document.body).append(t);
    t.select(); t.setSelectionRange(0, text.length);
    try { ok = document.execCommand('copy'); } catch { /* reported below */ }
    t.remove();
  }
  toast(ok ? 'Copied. Paste it into DiDi' : 'Copy failed. Press and hold the address instead');
}
function setSaved(next) {
  saved = next;
  store.set('sh_saved_ids', saved);
  $$('[data-do=save]').forEach(b => {
    const on = saved.includes(b.dataset.id);
    if (b.getAttribute('aria-pressed') !== String(on)) { b.setAttribute('aria-pressed', on); b.innerHTML = on ? I.saveOn : I.save; }
  });
  if (browseRoute.name === 'saved') { const y = $('#browse').scrollTop; drawBrowse(browseRoute); $('#browse').scrollTop = y; }
  drawTabs();
}
function setFilters(f) {
  filters = f;
  const oldCat = browseRoute.f?.cat;
  try {                                                  // Safari refuses more than 100 of these in 30 seconds
    if (spotShown) {                                     // two panes: filtering closes the open place
      history.pushState({ i: ++position }, '', listHash(f));
      spotShown = null;
      $('#detail').hidden = true;
      document.body.classList.remove('has-detail');
      document.title = G.title;
    } else history.replaceState(history.state, '', listHash(f));
  } catch { /* the list still filters, only the address lags */ }
  browseRoute = { name: 'list', f };
  if (oldCat !== f.cat) browseKey = 'list' + (f.cat || '');
  $('#results').innerHTML = resultsHTML(f);
  $$('[data-do=filter]').forEach(b => b.setAttribute('aria-pressed', f[b.dataset.key] === b.dataset.value));
  const cat = catById(f.cat);
  $('#browse .topbar h1').textContent = cat ? `${cat.emoji} ${cat.title}` : 'All places';
}
const actions = {
  back,
  save(b) {
    const id = b.dataset.id, before = saved;
    if (saved.includes(id)) { setSaved(saved.filter(x => x !== id)); toast('Removed', () => setSaved(before)); }
    else { setSaved([...saved, id]); toast('Saved'); }
  },
  'save-day'(b) {
    const before = saved, ids = G.days.find(d => d.id === b.dataset.id).stops.map(s => s.spot).filter(id => id && !saved.includes(id));
    setSaved([...saved, ...ids]);
    toast(ids.length ? `Saved ${ids.length} ${ids.length === 1 ? 'place' : 'places'}` : 'Already saved', ids.length ? () => setSaved(before) : null);
  },
  copy(b) { const c = cardFor(b.dataset.key); copy([c.cn, c.address_cn].filter(Boolean).join(' ')); },
  filter(b) { const { key, value } = b.dataset; setFilters({ ...filters, [key]: filters[key] === value ? undefined : value }); },
  clear() { setFilters({}); $('#q').value = ''; },
  'pick-hotel'(b) { saveHotel(G.hotels[+b.dataset.i]); },
};
function saveHotel(h) {
  hotel = h;
  store.set('sh_hotel', h);
  browseKey = null;
  back();
  toast('Hotel saved');
}
document.addEventListener('click', e => {
  const b = e.target.closest('[data-do]');
  if (b) { e.preventDefault(); actions[b.dataset.do](b); return; }
  // tapping the current tab goes to the top
  const a = e.target.closest('#tabs a[aria-current]');
  if (a && a.getAttribute('href') === (location.hash || '#/')) $('#browse').scrollTo({ top: 0, behavior: 'smooth' });
});
document.addEventListener('input', e => {
  if (e.target.id === 'q') setFilters({ ...filters, q: e.target.value.trim() || undefined });
});
document.addEventListener('change', e => {
  const id = e.target.dataset?.check;
  if (!id) return;
  checked = e.target.checked ? [...checked, id] : checked.filter(x => x !== id);
  store.set('sh_checklist', checked);
  $('#ready').textContent = `${G.checklist.filter(c => checked.includes(c.id)).length} of ${G.checklist.length} done`;
});
document.addEventListener('submit', e => {
  e.preventDefault();
  if (e.target.id !== 'hotel-form') return;
  const h = Object.fromEntries([...new FormData(e.target)].map(([k, v]) => [k, v.trim()]));
  if (!/[\u4e00-\u9fff]/.test(h.address_cn)) {
    $('#hotel-error').textContent = 'The address needs to be in Chinese, or the driver can’t read it.';
    e.target.address_cn.focus();
    return;
  }
  saveHotel(h);
});
document.addEventListener('keydown', e => { if (e.key === 'Escape' && (cardShown || spotShown)) back(); });
document.addEventListener('error', e => { if (e.target.tagName === 'IMG') e.target.remove(); }, true);

/* ---------- keep "open now" honest while the page stays open ---------- */
function tick() {
  $$('[data-status]').forEach(el => { el.outerHTML = badge(spotById(el.dataset.status), el.dataset.form); });
  const now = shanghaiNow(), c = $('[data-clock]');
  if (c) c.textContent = `${DAY_NAMES[now.day]} ${clock(now.min)}`;
}
let drawnAt = Date.now();
function refresh() {
  if (document.visibilityState !== 'visible') return;
  if (cardShown) keepAwake(true);
  // back after a while: rebuild the home picks too
  if (Date.now() - drawnAt > 15 * 60e3 && browseRoute.name === 'home' && !spotShown) { drawBrowse(browseRoute); drawnAt = Date.now(); } else tick();
}
setInterval(refresh, 30e3);
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') wakeLock = null; else refresh(); });

addEventListener('popstate', route);
history.scrollRestoration = 'manual';
route();
if (!SINGLE && 'serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(() => {});
