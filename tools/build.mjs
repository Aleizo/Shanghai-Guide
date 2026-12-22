// Checks guide.yml and builds the site.
//   node tools/build.mjs                 -> _site/
//   node tools/build.mjs --single FILE   -> one self-contained HTML file
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import yaml from './js-yaml.mjs';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const at = (...p) => path.join(root, ...p);
const read = p => fs.readFileSync(at(p), 'utf8');
const errors = [];
const fail = m => errors.push(m);

function stop() {
  for (const e of errors) console.error(process.env.GITHUB_ACTIONS ? `::error file=guide.yml::${e}` : `✗ ${e}`);
  console.error('\n网页没有更新，仍是上一版。按上面的提示改 guide.yml 再提交即可。');
  process.exit(1);
}

let g;
try {
  g = yaml.load(read('guide.yml'));
} catch (e) {
  fail(`guide.yml 第 ${(e.mark?.line ?? 0) + 1} 行附近格式有误：${e.reason}（检查缩进、冒号后的空格、引号是否成对）`);
  stop();
}

/* ---------- hours ---------- */
const DAYS = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'];
const mins = (t, where) => {
  const m = /^(\d{1,2}):(\d{2})$/.exec(String(t).trim());
  if (!m || +m[1] > 24 || +m[2] > 59) { fail(`${where}：时间 "${t}" 看不懂，应写成 17:30 这样`); return 0; }
  return +m[1] * 60 + +m[2];
};
function parseHours(h, where) {
  if (h === 'always' || h === 'unknown') return h;
  if (!h || typeof h !== 'object') { fail(`${where}：缺少 hours，或写法不对`); return 'unknown'; }
  const week = DAYS.map(() => null);
  for (const [key, value] of Object.entries(h)) {
    let days;
    if (key === 'daily') days = [0, 1, 2, 3, 4, 5, 6];
    else {
      const [a, b = a] = key.split('-').map(d => DAYS.indexOf(d));
      if (a < 0 || b < 0) { fail(`${where}：星期 "${key}" 看不懂，用 mon tue wed thu fri sat sun 或 daily`); continue; }
      days = [];
      for (let d = a; ; d = (d + 1) % 7) { days.push(d); if (d === b) break; }
    }
    const ranges = value === 'closed' ? [] : String(value).split(',').map(r => {
      const [s, e] = r.split('-');
      if (!e) { fail(`${where}：营业时间 "${value}" 看不懂，应写成 10:00-17:00`); return [0, 0]; }
      const a = mins(s, where); let b = mins(e, where);
      if (b <= a) b += 1440;
      return [a, b];
    });
    for (const d of days) week[d] = ranges;
  }
  week.forEach((r, i) => { if (!r) { fail(`${where}：没有写 ${DAYS[i]} 的营业时间（不营业请写 closed）`); week[i] = []; } });
  return week;
}

/* ---------- content ---------- */
for (const k of ['spots', 'categories', 'days', 'rides', 'checklist', 'phrases', 'emergency']) {
  if (!Array.isArray(g[k])) { fail(`缺少 ${k} 这一部分`); }
}
if (errors.length) stop();

const seen = new Set();
const hidden = new Set();
const cats = g.categories.map(c => c.id);
g.spots = g.spots.filter((s, i) => {
  const where = s?.name || s?.id || `第 ${i + 1} 个地点`;
  if (!/^[a-z0-9-]+$/.test(s?.id || '')) fail(`${where}：id 只能用小写字母、数字和连字符`);
  if (seen.has(s.id)) fail(`${where}：id "${s.id}" 重复了`);
  seen.add(s.id);
  if (s.show === false) { hidden.add(s.id); return false; }
  for (const k of ['name', 'cn', 'summary', 'price', 'address', 'address_cn', 'why', 'tip'])
    if (!s[k]) fail(`${where}：缺少 ${k}`);
  if (!cats.includes(s.category)) fail(`${where}：category "${s.category}" 不存在，可用 ${cats.join(' / ')}`);
  if (!g.areas?.[s.area]) fail(`${where}：area "${s.area}" 不存在，可用 ${Object.keys(g.areas || {}).join(' / ')}`);
  s.week = parseHours(s.hours, where);
  delete s.hours;
  if (s.last_entry) s.last_entry = mins(s.last_entry, where);
  s.good ||= [];
  if (s.photo && !fs.existsSync(at('photos', s.photo))) {
    console.warn(`! ${where}：photos/${s.photo} 不存在，先用文字封面代替`);
    delete s.photo;
  }
  if (s.photo && fs.statSync(at('photos', s.photo)).size > 1.5e6)
    console.warn(`! ${where}：photos/${s.photo} 超过 1.5 MB，手机上会很慢，建议压缩`);
  return true;
});
for (const d of g.days) {
  d.stops = (d.stops || []).filter(s => !hidden.has(s.spot));
  for (const s of d.stops) if (s.spot && !seen.has(s.spot)) fail(`路线 ${d.title}：找不到地点 "${s.spot}"`);
}
g.hotels ||= [];
for (const h of g.hotels) if (!h.name || !h.cn || !h.address_cn) fail(`hotels：每家都要有 name、cn、address_cn`);
if (errors.length) stop();

/* ---------- output ---------- */
const single = process.argv.indexOf('--single');
const b64 = (p, type) => `data:${type};base64,${fs.readFileSync(p).toString('base64')}`;
const mime = p => ({ '.png': 'image/png', '.webp': 'image/webp' }[path.extname(p).toLowerCase()] || 'image/jpeg');
let css = read('src/style.css');
if (single > 0) {
  css = css.replace(/url\(fonts\/([\w.]+)\)/g, (_, f) => `url(${b64(at('src/fonts', f), 'font/woff2')})`);
  for (const s of g.spots) if (s.photo) s.photo = b64(at('photos', s.photo), mime(s.photo));
} else {
  for (const s of g.spots) if (s.photo) s.photo = `photos/${s.photo}`;
}
const fill = (html, map) => html.replace(/\/\*\{(\w+)\}\*\/|\{\{(\w+)\}\}/g, (_, a, b) => map[a || b]);
const html = fill(read('src/index.html'), {
  title: g.title,
  css,
  data: JSON.stringify(g).replace(/</g, '\\u003c'),
  js: read('src/app.js'),
  single: single > 0 ? 'true' : 'false',
});

if (single > 0) {
  fs.writeFileSync(process.argv[single + 1], html);
} else {
  const out = at('_site');
  fs.rmSync(out, { recursive: true, force: true });
  fs.mkdirSync(out);
  fs.writeFileSync(path.join(out, 'index.html'), html);
  fs.cpSync(at('src/fonts'), path.join(out, 'fonts'), { recursive: true });
  fs.cpSync(at('src/icons'), path.join(out, 'icons'), { recursive: true });
  fs.copyFileSync(at('src/manifest.webmanifest'), path.join(out, 'manifest.webmanifest'));
  const photos = g.spots.filter(s => s.photo).map(s => s.photo);
  if (photos.length) fs.mkdirSync(path.join(out, 'photos'));
  for (const p of photos) fs.copyFileSync(at(p), path.join(out, p));
  const files = ['./', 'fonts/inter.woff2', 'fonts/playfair.woff2', ...photos];
  const hash = crypto.createHash('sha256').update(html);
  for (const p of photos) hash.update(fs.readFileSync(at(p)));
  fs.writeFileSync(path.join(out, 'sw.js'), fill(read('src/sw.js'), {
    version: hash.digest('hex').slice(0, 10), files: JSON.stringify(files),
  }));
}
console.log(`✓ ${g.spots.length} 个地点，${g.days.length} 条路线，${hidden.size} 个已隐藏`);
