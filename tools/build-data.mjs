// Extracts items / block models / stats / recipes / textures from the Minecraft 26.4 client jar into src/data + src/assets
import fs from 'fs';
import path from 'path';
import { createRequire } from 'module';
const require = createRequire('/tmp/mc/');
const { PNG } = require('pngjs');

const ROOT = '/tmp/mc/jar';
const A = ROOT + '/assets/minecraft';
const D = ROOT + '/data/minecraft';
const OUT = process.argv[2] || '/tmp/mc/out';
fs.mkdirSync(OUT, { recursive: true });
const rj = (p) => JSON.parse(fs.readFileSync(p, 'utf8'));
const strip = (s) => (typeof s === 'string' ? s.replace(/^minecraft:/, '') : s);
const lang = rj(A + '/lang/en_us.json');
const mcd = '/tmp/mc/node_modules/minecraft-data/minecraft-data/data/pc/26.1/';
const mcItems = rj(mcd + 'items.json');
const mcFoods = rj(mcd + 'foods.json');
const mcBlocks = rj(mcd + 'blocks.json');
const mcItemName = Object.fromEntries(mcItems.map((i) => [i.id, i.name]));
const stackMap = {};
for (const i of mcItems) stackMap[i.name] = i.stackSize;
const foodMap = Object.fromEntries(mcFoods.map((f) => [f.name, f]));

// ---------- tags ----------
const tagCache = {};
function expandTag(name, kind = 'item') {
  const key = kind + ':' + name;
  if (tagCache[key]) return tagCache[key];
  const f = `${D}/tags/${kind}/${name}.json`;
  if (!fs.existsSync(f)) { tagCache[key] = []; return []; }
  const j = rj(f);
  const out = new Set();
  for (let v of j.values || []) {
    if (typeof v === 'object') v = v.id;
    if (v.startsWith('#')) expandTag(strip(v.slice(1)), kind).forEach((x) => out.add(x));
    else out.add(strip(v));
  }
  tagCache[key] = [...out];
  return tagCache[key];
}

const itemIds = fs.readdirSync(A + '/items').filter((f) => f.endsWith('.json')).map((f) => f.slice(0, -5)).sort();
const nameOf = (id) => lang['item.minecraft.' + id] || lang['block.minecraft.' + id] || id.split('_').map((w) => w[0].toUpperCase() + w.slice(1)).join(' ');

// ---------- atlas (native resolution cells, 16x16) ----------
const CELL = 16;
const cells = [];
const cellMap = new Map();
function addCell(key, buf16) { if (cellMap.has(key)) return cellMap.get(key); const i = cells.length; cells.push(buf16); cellMap.set(key, i); return i; }
function to16(t) {
  const h = Math.min(t.w, t.h);
  const out = Buffer.alloc(CELL * CELL * 4);
  for (let y = 0; y < CELL; y++) for (let x = 0; x < CELL; x++) {
    const sx = Math.min(t.w - 1, Math.floor((x * h) / CELL)), sy = Math.min(t.h - 1, Math.floor((y * h) / CELL));
    const s = (sy * t.w + sx) * 4, d = (y * CELL + x) * 4;
    out[d] = t.data[s]; out[d + 1] = t.data[s + 1]; out[d + 2] = t.data[s + 2]; out[d + 3] = t.data[s + 3];
  }
  return out;
}
const texCache = {};
function loadTex(ref) {
  if (!ref) return null;
  ref = strip(ref);
  if (ref in texCache) return texCache[ref];
  const f = `${A}/textures/${ref}.png`;
  if (!fs.existsSync(f)) return (texCache[ref] = null);
  const png = PNG.sync.read(fs.readFileSync(f));
  return (texCache[ref] = { w: png.width, h: png.height, data: png.data });
}
function loadRaw(file) { return loadTex(file); }
function crop(t, x, y, w, h) {
  if (!t) return null;
  const out = { w, h, data: Buffer.alloc(w * h * 4) };
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
    const s = ((y + j) * t.w + (x + i)) * 4, d = (j * w + i) * 4;
    for (let k = 0; k < 4; k++) out.data[d + k] = t.data[s + k];
  }
  return out;
}
const vstack = (a, b) => ({ w: a.w, h: a.h + b.h, data: Buffer.concat([a.data, b.data]) });
const colInt = (v) => [(v >> 16) & 255, (v >> 8) & 255, v & 255];
const hex = (h) => [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)];
const DYE = { white: 'F9FFFE', orange: 'F9801D', magenta: 'C74EBD', light_blue: '3AB3DA', yellow: 'FED83D', lime: '80C71F', pink: 'F38BAA', gray: '474F52', light_gray: '9D9D97', cyan: '169C9C', purple: '8932B8', blue: '3C44AA', brown: '835432', green: '5E7C16', red: 'B02E26', black: '1D1D21' };
const WHITE = 0xffffff;
function tintBuf(buf, int) {
  const [r, g, b] = colInt(int);
  const o = Buffer.from(buf);
  for (let i = 0; i < o.length; i += 4) { o[i] = (o[i] * r) / 255; o[i + 1] = (o[i + 1] * g) / 255; o[i + 2] = (o[i + 2] * b) / 255; }
  return o;
}
function texCell(ref, tint = WHITE) {
  ref = strip(ref);
  const t = loadTex(ref);
  if (!t) return -1;
  let b = to16(t);
  if (tint !== WHITE) b = tintBuf(b, tint);
  return addCell(`${ref}|${tint}`, b);
}
function rawCell(key, t) { if (!t) return -1; return addCell('raw:' + key, to16(t)); }
const blitInto = (dst, src) => { for (let i = 0; i < dst.length; i += 4) if (src[i + 3] > 0) { dst[i] = src[i]; dst[i + 1] = src[i + 1]; dst[i + 2] = src[i + 2]; dst[i + 3] = Math.max(dst[i + 3], src[i + 3]); } };

function grassColor(temp, down) {
  const cm = loadRaw('colormap/grass');
  if (!cm) return [121, 192, 90];
  const x = Math.round((1 - temp) * 255), y = Math.round((1 - temp * down) * 255);
  const i = (y * 256 + x) * 4;
  return [cm.data[i], cm.data[i + 1], cm.data[i + 2]];
}
function tintInt(t) {
  if (!t) return { rt: null, col: WHITE };
  const ty = strip(t.type);
  if (ty === 'constant') return { rt: null, col: (t.value ?? WHITE) & 0xffffff };
  if (ty === 'grass') { const c = grassColor(t.temperature ?? 0.5, t.downfall ?? 1); return { rt: null, col: (c[0] << 16) | (c[1] << 8) | c[2] }; }
  if (ty === 'foliage') return { rt: null, col: (72 << 16) | (181 << 8) | 24 };
  if (ty === 'dye' || ty === 'potion' || ty === 'firework') return { rt: ty, col: (t.default ?? -1) & 0xffffff, def: (t.default ?? -1) & 0xffffff };
  if (t.default !== undefined) return { rt: null, col: t.default & 0xffffff };
  return { rt: null, col: WHITE };
}

// ---------- model resolution ----------
const modelCache = {};
function loadModel(ref) {
  ref = strip(ref);
  if (modelCache[ref] !== undefined) return modelCache[ref];
  const f = `${A}/models/${ref}.json`;
  if (!fs.existsSync(f)) return (modelCache[ref] = null);
  const j = rj(f);
  let res = { textures: {}, elements: null, builtin: null };
  if (j.parent) {
    const p = strip(j.parent);
    if (p.startsWith('builtin/')) res.builtin = p;
    else { const pm = loadModel(p); if (pm) res = { textures: { ...pm.textures }, elements: pm.elements, builtin: pm.builtin }; }
  }
  Object.assign(res.textures, j.textures || {});
  if (j.elements) res.elements = j.elements;
  return (modelCache[ref] = res);
}
function texLookup(m, ref) {
  const unwrap = (r) => (r && typeof r === 'object' ? r.sprite : r);
  let guard = 0; ref = unwrap(ref);
  while (typeof ref === 'string' && ref.startsWith('#') && guard++ < 12) ref = unwrap(m.textures[ref.slice(1)]);
  return ref ? strip(ref) : null;
}
function pickModel(n) {
  if (!n) return null;
  const ty = strip(n.type || '');
  if (ty === 'model') return n;
  if (ty === 'special') return { special: n.model, base: n.base, tints: n.tints };
  if (ty === 'empty') return null;
  if (n.fallback) return pickModel(n.fallback);
  if (n.on_false) return pickModel(n.on_false);
  if (n.models) return pickModel(n.models[0]);
  if (n.cases) return pickModel(n.cases[0].model);
  if (n.entries) return pickModel(n.entries[0].model);
  if (n.model) return pickModel(n.model);
  return null;
}

// ---------- 3D models ----------
const models = [];
const modelMap = new Map();
const modelIdx = (els) => { const k = JSON.stringify(els); if (modelMap.has(k)) return modelMap.get(k); models.push(els); modelMap.set(k, models.length - 1); return models.length - 1; };
const DEF_UV = {
  up: (e) => [e.from[0], e.from[2], e.to[0], e.to[2]],
  north: (e) => [16 - e.to[0], 16 - e.to[1], 16 - e.from[0], 16 - e.from[1]],
  west: (e) => [e.from[2], 16 - e.to[1], e.to[2], 16 - e.from[1]],
};
function buildGeo(elements, m, tintsArr, forced) {
  const els = [];
  for (const e of elements) {
    if (!e.faces || !e.from || !e.to) continue;
    const faces = [];
    for (const dir of ['up', 'north', 'west']) {
      const f = forced ? forced[dir] : e.faces[dir];
      if (!f) { faces.push(null); continue; }
      const tref = f.cell !== undefined ? null : texLookup(m, f.texture);
      let tint = WHITE;
      if (f.tint !== undefined) tint = f.tint;
      else if (f.tintindex !== undefined && tintsArr && tintsArr[f.tintindex] !== undefined) tint = tintsArr[f.tintindex];
      const cell = f.cell !== undefined ? f.cell : texCell(tref, tint);
      if (cell < 0) { faces.push(null); continue; }
      const uv = f.uv || DEF_UV[dir](e);
      faces.push([cell, uv[0], uv[1], uv[2], uv[3]]);
    }
    if (faces.some(Boolean)) els.push([e.from[0], e.from[1], e.from[2], e.to[0], e.to[1], e.to[2], ...faces]);
  }
  return els;
}
function boxFaces(cell) { return { up: { cell, uv: [0, 0, 16, 16] }, north: { cell, uv: [0, 0, 16, 16] }, west: { cell, uv: [0, 0, 16, 16] } }; }
const box3 = (from, to, cell) => ({ from, to, faces: boxFaces(cell) });

function makeSynth(id, info) {
  // chests
  if (id === 'chest' || id === 'trapped_chest' || id === 'ender_chest' || /copper_chest$/.test(id)) {
    let file = id === 'trapped_chest' ? 'trapped' : id === 'ender_chest' ? 'ender' : 'normal';
    if (/copper_chest$/.test(id)) { file = 'copper' + id.replace('waxed_', '').replace('copper_chest', '').replace(/^_/, '_').replace('_', '_') ; file = 'copper' + id.replace('waxed_', '').replace('_chest', '').replace('copper', '').replace(/^_/, '_'); if (!fs.existsSync(`${A}/textures/entity/chest/${file}.png`)) file = 'copper'; }
    const t = loadRaw('entity/chest/' + file);
    if (!t) return false;
    const top = rawCell('chest_top_' + file, crop(t, 14, 0, 14, 14));
    const side = rawCell('chest_side_' + file, crop(t, 14, 14, 14, 14));
    info.m = modelIdx(buildGeo([box3([1, 0, 1], [15, 14, 15], { up: top, north: side, west: side })], null, null, { up: { cell: top, uv: [0, 0, 16, 16] }, north: { cell: side, uv: [0, 0, 16, 16] }, west: { cell: side, uv: [0, 0, 16, 16] } }).map((e) => [1, 0, 1, 15, 14, 15, [top, 0, 0, 16, 16], [side, 0, 0, 16, 16], [side, 0, 0, 16, 16]]));
    return true;
  }
  if (id.endsWith('shulker_box')) {
    const c = id === 'shulker_box' ? '' : '_' + id.replace('_shulker_box', '');
    const t = loadRaw('entity/shulker/shulker' + c);
    if (!t) return false;
    const top = rawCell('shulk_top' + c, crop(t, 16, 0, 16, 16));
    const side = rawCell('shulk_side' + c, vstack(crop(t, 16, 16, 16, 12), crop(t, 16, 44, 16, 4)));
    info.m = modelIdx([[0, 0, 0, 16, 16, 16, [top, 0, 0, 16, 16], [side, 0, 0, 16, 16], [side, 0, 0, 16, 16]]]);
    return true;
  }
  if (id.endsWith('_bed') && DYE[id.replace('_bed', '')]) {
    const c = id.replace('_bed', '');
    const t = loadRaw('entity/bed/' + c);
    const wool = texCell('block/' + c + '_wool');
    if (!t || wool < 0) return false;
    const top = rawCell('bed_top_' + c, crop(t, 6, 6, 16, 16));
    info.m = modelIdx([
      [0, 3, 0, 16, 9, 16, [top, 0, 0, 16, 16], [wool, 0, 4, 16, 8], [wool, 0, 4, 16, 8]],
      [0, 0, 0, 2, 3, 2, [wool, 0, 0, 16, 16], [wool, 0, 0, 16, 16], [wool, 0, 0, 16, 16]],
      [14, 0, 14, 16, 3, 16, [wool, 0, 0, 16, 16], [wool, 0, 0, 16, 16], [wool, 0, 0, 16, 16]],
    ]);
    return true;
  }
  const heads = { skeleton_skull: 'entity/skeleton/skeleton', wither_skeleton_skull: 'entity/skeleton/wither_skeleton', zombie_head: 'entity/zombie/zombie', creeper_head: 'entity/creeper/creeper', player_head: 'entity/player/wide/steve', piglin_head: 'entity/piglin/piglin', dragon_head: 'entity/enderdragon/dragon' };
  if (heads[id]) {
    const t = loadRaw(heads[id]);
    if (!t) return false;
    const top = rawCell('head_top_' + id, crop(t, 8, 0, 8, 8)), side = rawCell('head_side_' + id, crop(t, 8, 8, 8, 8));
    info.m = modelIdx([[4, 0, 4, 12, 8, 12, [top, 0, 0, 16, 16], [side, 0, 0, 16, 16], [side, 0, 0, 16, 16]]]);
    return true;
  }
  return false;
}

// ---------- per item icon/model extraction ----------
function extractItem(id) {
  const info = { fallback: null };
  const def = rj(`${A}/items/${id}.json`);
  const node = pickModel(def.model);
  // flat-only specials
  if (id.endsWith('_banner')) {
    const base = loadRaw('entity/banner/banner_base');
    const c = id.replace('_banner', '');
    if (base && DYE[c]) {
      const cl = crop(base, 1, 1, 20, 40);
      const buf = Buffer.alloc(CELL * CELL * 4);
      const tinted = tintBuf(to16(cl), parseInt(DYE[c], 16));
      for (let y = 0; y < 16; y++) for (let x = 0; x < 8; x++) { const s = (y * 16 + x + 4) * 4, d = (y * 16 + x + 4) * 4; buf[d] = tinted[s]; buf[d + 1] = tinted[s + 1]; buf[d + 2] = tinted[s + 2]; buf[d + 3] = tinted[s + 3]; }
      info.i = addCell('icon:' + id, buf);
      return info;
    }
  }
  if (id === 'trident') { info.i = texCell('item/trident'); return info; }
  if (id === 'shield') {
    const t = loadRaw('entity/shield/shield_base_nopattern');
    if (t) {
      const cl = crop(t, 1, 1, 12, 22); const buf = Buffer.alloc(CELL * CELL * 4);
      const src = to16(cl);
      for (let y = 0; y < 14; y++) for (let x = 0; x < 8; x++) { const s = ((y * 2 + 1) * 16 + x * 2 + 1) * 4, d = ((y * 2 + 2) * 16 + x * 2 + 4) * 4; buf[d] = src[s]; buf[d + 1] = src[s + 1]; buf[d + 2] = src[s + 2]; buf[d + 3] = src[s + 3]; }
      info.i = addCell('icon:shield', buf); return info;
    }
  }
  if (makeSynth(id, info)) return info;
  if (!node) { info.fallback = 'empty'; info.i = addCell('icon:' + id, Buffer.alloc(CELL * CELL * 4)); return info; }
  const modelRef = node.model || node.base;
  const m = modelRef ? loadModel(modelRef) : null;
  if (!m) { info.fallback = 'nomodel'; info.i = addCell('icon:' + id, Buffer.alloc(CELL * CELL * 4)); return info; }
  const tintsSpec = node.tints || [];
  const tintsRes = tintsSpec.map((t) => { const r = tintInt(t); return r.col; });
  const layers = Object.keys(m.textures).filter((k) => /^layer\d+$/.test(k)).sort();
  const isGen = m.builtin === 'builtin/generated' || (layers.length > 0 && !m.elements);
  if (isGen && layers.length) {
    const base = Buffer.alloc(CELL * CELL * 4), ovl = Buffer.alloc(CELL * CELL * 4);
    let hasOvl = false, rtype = null, def = null, firstOvl = 99, lastBase = -1;
    layers.forEach((l) => {
      const li = parseInt(l.slice(5));
      const tref = texLookup(m, '#' + l);
      const t = loadTex(tref); if (!t) return;
      const ti = tintInt(tintsSpec[li]);
      if (ti.rt) { hasOvl = true; firstOvl = Math.min(firstOvl, li); rtype = ti.rt; def = ti.def; blitInto(ovl, to16(t)); }
      else { lastBase = li; blitInto(base, to16(t)); }
    });
    if (hasOvl) { info.o = addCell('icon:' + id + '#o', ovl); info.ob = firstOvl < lastBase ? 1 : 0; info.rt = rtype; info.dt = def; }
    info.i = addCell('icon:' + id, base);
    return info;
  }
  if (m.elements && m.elements.length) {
    const rot45 = m.elements.every((e) => e.rotation && Math.abs(e.rotation.angle) === 45);
    if (rot45) {
      const tref = texLookup(m, '#cross') || texLookup(m, '#plant') || texLookup(m, '#crop') || texLookup(m, '#particle') || texLookup(m, '#all');
      const t = loadTex(tref);
      const tint = tintsRes[0] !== undefined ? tintsRes[0] : WHITE;
      const buf = t ? to16(t) : Buffer.alloc(CELL * CELL * 4);
      info.i = addCell('icon:' + id, tint === WHITE ? buf : tintBuf(buf, tint));
      return info;
    }
    const els = buildGeo(m.elements, m, tintsRes, null);
    if (els.length) { info.m = modelIdx(els); return info; }
  }
  const part = texLookup(m, '#particle');
  if (part) {
    const c = texCell(part, WHITE);
    info.m = modelIdx([[0, 0, 0, 16, 16, 16, [c, 0, 0, 16, 16], [c, 0, 0, 16, 16], [c, 0, 0, 16, 16]]]);
    info.fallback = 'cube';
    return info;
  }
  info.fallback = 'none';
  info.i = addCell('icon:' + id, Buffer.alloc(CELL * CELL * 4));
  return info;
}

const itemInfo = {};
const fallbacks = [];
for (const id of itemIds) {
  try {
    itemInfo[id] = extractItem(id);
    if (itemInfo[id].fallback) fallbacks.push(id + ':' + itemInfo[id].fallback);
  } catch (e) { console.log('ERR', id, e.message); itemInfo[id] = { fallback: 'err' }; }
}
console.log('fallbacks', fallbacks.length, fallbacks.join(' '));

// ---------- write atlas ----------
const COLS = 48;
const rows = Math.ceil(cells.length / COLS);
const atlas = new PNG({ width: COLS * CELL, height: rows * CELL });
cells.forEach((buf, n) => {
  const cx = (n % COLS) * CELL, cy = Math.floor(n / COLS) * CELL;
  for (let y = 0; y < CELL; y++) for (let x = 0; x < CELL; x++) {
    const s = (y * CELL + x) * 4, d = ((cy + y) * atlas.width + cx + x) * 4;
    atlas.data[d] = buf[s]; atlas.data[d + 1] = buf[s + 1]; atlas.data[d + 2] = buf[s + 2]; atlas.data[d + 3] = buf[s + 3];
  }
});
fs.writeFileSync(OUT + '/atlas.png', PNG.sync.write(atlas, { colorType: 6 }));
console.log('atlas', COLS, rows, cells.length, 'models', models.length);

// ---------- stats ----------
const TIER_DUR = { wooden: 59, stone: 131, copper: 190, iron: 250, golden: 32, diamond: 1561, netherite: 2031 };
const TIER_MS = { wooden: 2, golden: 12, stone: 4, copper: 5, iron: 6, diamond: 8, netherite: 9 };
const TIER_ML = { wooden: 0, golden: 0, stone: 1, copper: 1, iron: 2, diamond: 3, netherite: 4 };
const TIER_EN = { wooden: 15, golden: 22, stone: 5, copper: 13, iron: 14, diamond: 10, netherite: 15, leather: 15, chainmail: 12 };
const TOOL_AD = {
  sword: { wooden: 4, golden: 4, stone: 5, copper: 5, iron: 6, diamond: 7, netherite: 8 },
  axe: { wooden: 7, golden: 7, stone: 9, copper: 9, iron: 9, diamond: 9, netherite: 10 },
  pickaxe: { wooden: 2, golden: 2, stone: 3, copper: 3, iron: 4, diamond: 5, netherite: 6 },
  shovel: { wooden: 2.5, golden: 2.5, stone: 3.5, copper: 3.5, iron: 4.5, diamond: 5.5, netherite: 6.5 },
  hoe: { wooden: 1, golden: 1, stone: 1, copper: 1, iron: 1, diamond: 1, netherite: 1 },
  spear: { wooden: 1, golden: 1, stone: 2, copper: 2, iron: 3, diamond: 4, netherite: 5 },
};
const TOOL_AS = {
  sword: {}, axe: { wooden: 0.8, golden: 1.0, stone: 0.8, copper: 0.8, iron: 0.9, diamond: 1.0, netherite: 1.0 },
  pickaxe: {}, shovel: {}, hoe: { wooden: 1.0, golden: 1.0, stone: 2.0, copper: 2.0, iron: 3.0, diamond: 4.0, netherite: 4.0 },
  spear: { wooden: 1.54, golden: 1.54, stone: 1.33, copper: 1.18, iron: 1.05, diamond: 0.95, netherite: 0.87 },
};
const TOOL_AS_DEF = { sword: 1.6, pickaxe: 1.2, shovel: 1.0, axe: 0.8, hoe: 1.0, spear: 1.0 };
const ARMOR = {
  leather: { helmet: 1, chestplate: 3, leggings: 2, boots: 1, mul: 5, t: 0, en: 15 },
  golden: { helmet: 2, chestplate: 5, leggings: 3, boots: 1, mul: 7, t: 0, en: 22 },
  chainmail: { helmet: 2, chestplate: 5, leggings: 4, boots: 1, mul: 15, t: 0, en: 12 },
  copper: { helmet: 2, chestplate: 4, leggings: 3, boots: 1, mul: 11, t: 0, en: 8 },
  iron: { helmet: 2, chestplate: 6, leggings: 5, boots: 2, mul: 15, t: 0, en: 9 },
  diamond: { helmet: 3, chestplate: 8, leggings: 6, boots: 3, mul: 33, t: 2, en: 10 },
  netherite: { helmet: 3, chestplate: 8, leggings: 6, boots: 3, mul: 37, t: 3, en: 15, kb: 0.1 },
};
const SLOT_ADD = { helmet: 11, chestplate: 16, leggings: 15, boots: 13 };
const HORSE_ARMOR = { leather: [3, 0], copper: [4, 0], iron: [5, 0], golden: [7, 0], diamond: [11, 2], netherite: [19, 3, 0.1] };
const GRAV = /^(sand|red_sand|gravel|suspicious_sand|suspicious_gravel|.*_concrete_powder|anvil|chipped_anvil|damaged_anvil|pointed_dripstone)$/;
const SPECIAL = {
  mace: { ad: 6, asp: 0.6, dur: 500, en: 1 }, trident: { ad: 9, asp: 1.1, dur: 250, en: 1, ms: 1 },
  shears: { ad: 2, asp: 1, dur: 238, ms: 15, en: 1 }, bow: { dur: 384, en: 1, rng: 1 }, crossbow: { dur: 465, en: 1, rng: 1 },
  fishing_rod: { dur: 64, en: 1 }, flint_and_steel: { dur: 64, en: 1 }, shield: { dur: 336, en: 1 }, elytra: { dur: 432, en: 1 },
  brush: { dur: 64, en: 1 }, carrot_on_a_stick: { dur: 25, en: 1 }, warped_fungus_on_a_stick: { dur: 100, en: 1 },
  turtle_helmet: { ar: 2, at: 0, dur: 275, en: 9, arm: 1 }, wolf_armor: { ar: 11, at: 0, dur: 64, arm: 1 },
  copper_nautilus_armor: { ar: 4, at: 0, arm: 1 },
};
const mouse = { arm: 1 };
const blockByName = {}; for (const b of mcBlocks) blockByName[b.name] = b;
const blockAlias = { redstone: 'redstone_wire', comparator: 'comparator', repeater: 'repeater', carrot: 'carrots', potato: 'potatoes', cocoa_beans: 'cocoa', sweet_berries: 'sweet_berry_bush', torchflower_seeds: 'torchflower_crop', pitcher_pod: 'pitcher_crop', wheat_seeds: 'wheat', beetroot_seeds: 'beetroots', melon_seeds: 'melon_stem', pumpkin_seeds: 'pumpkin_stem', kelp: 'kelp', bamboo: 'bamboo' };
const mineable = {};
const mdir = D + '/tags/block/mineable';
if (fs.existsSync(mdir)) for (const f of fs.readdirSync(mdir)) { const tool = f.slice(0, -5); for (const b of expandTag('mineable/' + tool, 'block')) (mineable[b] ||= tool); }
const TIER_ORDER = ['wooden', 'golden', 'stone', 'copper', 'iron', 'diamond', 'netherite'];
function blockStat(name) {
  const b = blockByName[name]; if (!b) return null;
  const st = { hd: b.hardness ?? 0, br: b.resistance ?? 0 };
  if (b.emitLight) st.lt = b.emitLight;
  if (GRAV.test(name)) st.gr = 1;
  const tool = mineable[name];
  if (tool) st.tl = tool;
  if (b.harvestTools) {
    const tiers = Object.values(b.harvestTools).map((_, i) => null); void tiers;
    const names = Object.keys(b.harvestTools).map((k) => mcItemName[k] || '');
    const found = TIER_ORDER.filter((t) => names.some((n) => n.startsWith(t)));
    if (found.length) st.hr = found[0];
  }
  return st;
}
const ANALOGS = [
  [/_(wool_slab|wool_stairs)$/, { hd: 0.8, br: 0.8 }],
  [/_(concrete_slab|concrete_stairs)$/, { hd: 1.8, br: 1.8, tl: 'pickaxe' }],
  [/^straw_bed$/, { hd: 0.2, br: 0.2 }],
  [/(brittle_ice|packed_ice|snow_brick|ice_crystal)/, { hd: 0.5, br: 0.5, tl: 'pickaxe' }],
  [/(sulfur_spike|icicle|red_shrub|poplar_sapling)$/, { hd: 0, br: 0 }],
  [/shelf_mushroom$/, { hd: 0.2, br: 0.2 }],
  [/calcite/, { hd: 0.75, br: 0.75, tl: 'pickaxe', hr: 'wooden' }],
  [/(cinnabar|sulfur|soulshale)/, { hd: 1.5, br: 6, tl: 'pickaxe', hr: 'wooden' }],
];
function analogBlockStat(id) {
  let pm = id.match(/^(?:(?:white|orange|magenta|light_blue|yellow|lime|pink|gray|light_gray|cyan|purple|blue|brown|green|red|black)_)?poplar_(.+)$/);
  if (pm) { const o = 'oak_' + pm[1]; if (blockByName[o]) return blockStat(o); }
  pm = id.match(/^stripped_poplar_(log|wood)$/);
  if (pm) { const o = 'stripped_oak_' + pm[1]; if (blockByName[o]) return blockStat(o); }
  const noColor = id.replace(/^(white|orange|magenta|light_blue|yellow|lime|pink|gray|light_gray|cyan|purple|blue|brown|green|red|black)_/, '');
  if (noColor !== id && blockByName[noColor]) return blockStat(noColor);
  for (const [re, st] of ANALOGS) if (re.test(id)) return { ...st };
  return null;
}
function statOf(id) {
  const st = {};
  let dur = 0;
  let m = id.match(/^(wooden|stone|copper|iron|golden|diamond|netherite)_(sword|axe|pickaxe|shovel|hoe|spear)$/);
  if (m) {
    const [, tier, type] = m;
    dur = TIER_DUR[tier];
    st.ad = TOOL_AD[type][tier]; st.asp = TOOL_AS[type]?.[tier] ?? TOOL_AS_DEF[type];
    if (type !== 'sword' && type !== 'spear') { st.ms = TIER_MS[tier]; st.ml = TIER_ML[tier]; }
    else if (type === 'sword') { st.ms = 1.5; }
    st.en = TIER_EN[tier];
    st.tier = tier;
  }
  m = id.match(/^(leather|golden|chainmail|copper|iron|diamond|netherite)_(helmet|chestplate|leggings|boots)$/);
  if (m) {
    const [, mat, slot] = m; const a = ARMOR[mat];
    st.ar = a[slot]; st.at = a.t; if (a.kb) st.kb = a.kb; dur = a.mul * SLOT_ADD[slot]; st.en = a.en; st.arm = 1;
  }
  m = id.match(/^(leather|copper|iron|golden|diamond|netherite)_(horse|nautilus)_armor$/);
  if (m) { const h = HORSE_ARMOR[m[1]]; st.ar = h[0]; st.at = h[1]; if (h[2]) st.kb = h[2]; st.arm = 1; st.animal = 1; }
  if (SPECIAL[id]) { Object.assign(st, SPECIAL[id]); if (SPECIAL[id].dur) dur = SPECIAL[id].dur; }
  if (id === 'copper_nautilus_armor') { st.animal = 1; }
  const f = foodMap[id]; if (f) { st.fd = f.foodPoints; st.fs = Math.round(f.saturation * 10) / 10; }
  // block stats
  const bname = blockByName[id] ? id : blockAlias[id];
  let bs = bname ? blockStat(bname) : null;
  if (!bs) bs = analogBlockStat(id);
  if (bs) Object.assign(st, bs);
  return { st, dur };
}

// ---------- items list ----------
const TOOL_DUR_RE = /^(wooden|stone|copper|iron|golden|diamond|netherite)_(sword|axe|pickaxe|shovel|hoe|spear)$|^(leather|golden|chainmail|copper|iron|diamond|netherite)_(helmet|chestplate|leggings|boots)$/;
function stackOf(id, dur) {
  if (dur) return 1;
  if (id in stackMap) return stackMap[id];
  if (/(potion$|shulker_box$|_bed$|_boat$|_raft$|minecart$|music_disc|bundle$|^cake$|stew$|soup$|^saddle$|horse_armor$|harness$|totem|enchanted_book|written_book|^filled_map$|goat_horn|recovery_compass|ominous_bottle|_armor$)/.test(id)) return 1;
  if (/(^ender_pearl$|^snowball$|^egg$|_egg$|^bucket$|_sign$|_banner$|honey_bottle|^armor_stand$|wind_charge)/.test(id)) return 16;
  if (/_bucket$/.test(id)) return 1;
  return 64;
}
const OPERATOR = /^(command_block|chain_command_block|repeating_command_block|command_block_minecart|barrier|light|structure_block|structure_void|jigsaw|test_block|test_instance_block|debug_stick|knowledge_book|bedrock|spawner|trial_spawner|vault|reinforced_deepslate|petrified_oak_slab|infested_.*|budding_amethyst|farmland|dirt_path|frogspawn|dragon_egg|end_portal_frame|player_head)$/;
const catOf = (id, block) => {
  if (/_spawn_egg$/.test(id)) return 'eggs';
  if (OPERATOR.test(id)) return 'operator';
  if (/(_pickaxe$|_axe$|_shovel$|_hoe$|^shears$|^flint_and_steel$|^fishing_rod$|^brush$|compass|^clock$|^spyglass$|bucket|^lead$|^name_tag$|on_a_stick|^saddle$|_boat$|_raft$|minecart|^elytra$|^map$|^filled_map$|^ender_eye$|^firework_rocket$|^bone_meal$)/.test(id)) return 'tools';
  if (/(_sword$|_spear$|^bow$|^crossbow$|arrow$|^shield$|^trident$|^mace$|_helmet$|_chestplate$|_leggings$|_boots$|totem|_horse_armor$|^wolf_armor$|_harness$|wind_charge|fire_charge|nautilus_armor)/.test(id)) return 'combat';
  if (foodMap[id] || /(stew|soup|bread|cookie|pie$|^cod$|salmon|honey_bottle|^potion$)/.test(id)) return 'food';
  if (/(^redstone$|repeater|comparator|piston|observer|^hopper$|^dropper$|^dispenser$|^lever$|_button$|pressure_plate|tripwire|^tnt$|_rail$|^rail$|daylight_detector|redstone_lamp|^target$|lightning_rod|note_block|_door$|_trapdoor$|fence_gate|sculk_sensor|sculk_shrieker|^crafter$|^bell$|slime_block|honey_block|redstone_torch|redstone_block|copper_bulb|^lectern$|^jukebox$)/.test(id)) return 'redstone';
  if (/(crafting_table|furnace|smoker|chest$|^barrel$|anvil|grindstone|stonecutter|smithing_table|^loom$|cartography|fletching|brewing_stand|cauldron|composter|enchanting_table|^beacon$|_bed$|_sign$|_banner$|candle$|lantern|torch|bookshelf|campfire|conduit|decorated_pot|flower_pot|item_frame|^painting$|armor_stand|respawn_anchor|lodestone|_head$|_skull$|shulker_box|^ladder$|scaffolding|end_crystal|_pattern$|banner_pattern)/.test(id)) return 'functional';
  if (/(wool$|terracotta$|concrete$|stained_glass|_carpet$|_dye$|glazed|_candle$)/.test(id)) return 'colored';
  if (block) {
    if (/(log$|_wood$|leaves$|sapling|_ore$|^dirt|grass|sand$|gravel|flower|mushroom|vine|moss|^ice$|snow|tulip|orchid|dandelion|poppy|fern|bush|cactus|bamboo|kelp|coral|sponge|seagrass|lily|azalea|_stem$|wart_block|^netherrack|basalt$|obsidian|amethyst|dripstone|sculk|^clay$|mud$|roots|fungus|pumpkin|melon|hay_block|bone_block|propagule|cobweb|cocoon|mycelium|podzol|^deepslate$|^stone$|^granite|^diorite|^andesite|^tuff$|calcite|^end_stone|chorus|wildflower|leaf_litter|petals|dead_bush|eyeblossom|torchflower|pitcher|spore|sugar_cane|^raw_.*_block|packed_ice|blue_ice|ancient_debris|magma|^bedrock|soul_sand|soul_soil|glowstone|crying_obsidian|nylium|shroomlight|firefly|cherry_leaves|shelf$)/.test(id)) return 'natural';
    return 'building';
  }
  return 'ingredients';
};

const items = itemIds.filter((id) => id !== 'air').map((id) => {
  const info = itemInfo[id];
  const { st, dur } = statOf(id);
  const bs = blockByName[id] || blockByName[blockAlias[id]] || blockStat(id);
  const block = !!bs || !!lang['block.minecraft.' + id];
  const it = { id, n: nameOf(id), s: stackOf(id, dur), c: catOf(id, block), st };
  if (dur) it.d = dur;
  if (info.m !== undefined) it.m = info.m;
  if (info.i !== undefined) it.i = info.i;
  if (info.o !== undefined) { it.o = info.o; if (info.ob) it.ob = 1; it.rt = info.rt; it.dt = info.dt; }
  return it;
});
const catOrder = ['building', 'colored', 'natural', 'functional', 'redstone', 'tools', 'combat', 'food', 'ingredients', 'eggs', 'operator'];
items.sort((a, b) => catOrder.indexOf(a.c) - catOrder.indexOf(b.c) || a.n.localeCompare(b.n));
const itemSet = new Set(itemIds);

// ---------- recipes ----------
const usedTags = new Set();
function ing(v) {
  if (v === null || v === undefined) return null;
  if (typeof v === 'object' && !Array.isArray(v)) v = v.item || v.tag || v.id;
  if (Array.isArray(v)) return v.map((x) => ing(x)).flat();
  if (typeof v !== 'string') return null;
  if (v.startsWith('#')) { v = '#' + strip(v.slice(1)); usedTags.add(v.slice(1)); return v; }
  return strip(v);
}
const recipes = [];
const files = [];
(function walk(d) { for (const f of fs.readdirSync(d)) { const p = d + '/' + f; if (fs.statSync(p).isDirectory()) walk(p); else files.push(p); } })(D + '/recipe');
for (const p of files) {
  const j = rj(p); const t = strip(j.type); const rid = path.basename(p, '.json');
  const res = j.result ? { id: strip(j.result.id), n: j.result.count || 1 } : null;
  let r = null;
  if (t === 'crafting_shaped') r = { t: 'sh', p: j.pattern.map((row) => [...row].map((c) => (c === ' ' ? null : ing(j.key[c])))), r: res };
  else if (t === 'crafting_shapeless') r = { t: 'sl', i: j.ingredients.map(ing), r: res };
  else if (t === 'crafting_transmute') r = { t: 'tr', i: ing(j.input), m: ing(j.material), r: res };
  else if (['smelting', 'blasting', 'smoking', 'campfire_cooking'].includes(t)) r = { t: { smelting: 'smelt', blasting: 'blast', smoking: 'smoke', campfire_cooking: 'camp' }[t], i: ing(j.ingredient), r: res, xp: j.experience, time: j.cookingtime };
  else if (t === 'stonecutting') r = { t: 'cut', i: ing(j.ingredient), r: res };
  else if (t === 'smithing_transform') r = { t: 'smt', b: ing(j.base), tp: ing(j.template), a: ing(j.addition), r: res };
  else if (t === 'smithing_trim') r = { t: 'trim', b: ing(j.base), tp: ing(j.template), a: ing(j.addition), pat: strip(j.pattern) };
  else if (t === 'brewing') {
    const pot = (x) => (Array.isArray(x) ? x[0] : x);
    r = { t: 'brew', ii: strip(j.input.item), ip: strip(pot(j.input.potion_contents?.potions) || 'water'), re: ing(j.reagent), oi: strip(j.output.id), op: strip(j.output.components?.['minecraft:potion_contents']?.potion || 'water') };
  } else if (t === 'crafting_decorated_pot') r = { t: 'pot', i: ing(j.back), r: res };
  else if (t === 'crafting_dye') r = { t: 'dye', tg: ing(j.target), r: res };
  else if (t === 'crafting_imbue') r = { t: 'imbue', m: ing(j.material), s: ing(j.source), r: res };
  else if (t === 'crafting_special_bannerduplicate') r = { t: 'banner', b: ing(j.banner), r: res };
  else if (t.startsWith('crafting_special_')) r = { t: 'sp', k: t.slice(17), r: res };
  else { console.log('UNKNOWN recipe type', t, rid); continue; }
  r.id = rid; recipes.push(r);
}
const tags = {};
for (const t of [...usedTags]) tags[t] = expandTag(t);
for (const t of ['planks', 'logs', 'dyes', 'wool', 'trimmable_armor', 'trim_materials', 'shulker_boxes', 'bundles', 'banners', 'beds', 'decorated_pot_ingredients', 'decorated_pot_sherds', 'coals', 'beacon_payment_items', 'music_discs', 'candles', 'wool_carpets', 'boats'].filter((x) => !(x in tags))) tags[t] = expandTag(t);
for (const k in tags) tags[k] = tags[k].filter((x) => itemSet.has(x));

// ---------- enchantments ----------
const ench = [];
for (const f of fs.readdirSync(D + '/enchantment')) {
  const id = f.slice(0, -5); const j = rj(D + '/enchantment/' + f);
  const sup = (v) => (typeof v === 'string' ? (v.startsWith('#') ? expandTag(strip(v.slice(1))) : [strip(v)]) : (v || []).map(strip));
  let excl = [];
  if (j.exclusive_set) excl = typeof j.exclusive_set === 'string' ? (j.exclusive_set.startsWith('#') ? expandTag(strip(j.exclusive_set.slice(1)), 'enchantment') : [strip(j.exclusive_set)]) : j.exclusive_set.map(strip);
  const cost = (c) => [c.base, c.per_level_above_first];
  ench.push({ id, n: lang['enchantment.minecraft.' + id] || id, max: j.max_level, w: j.weight, min: cost(j.min_cost), mx: cost(j.max_cost), an: j.anvil_cost, ex: excl, sup: sup(j.supported_items).filter((x) => itemSet.has(x)), pr: sup(j.primary_items || j.supported_items).filter((x) => itemSet.has(x)),
    treasure: expandTag('treasure', 'enchantment').includes(id), curse: expandTag('curse', 'enchantment').includes(id), table: expandTag('in_enchanting_table', 'enchantment').includes(id) });
}

// ---------- banner patterns ----------
const patterns = [];
const noItem = expandTag('no_item_required', 'banner_pattern');
for (const f of fs.readdirSync(D + '/banner_pattern')) {
  const id = f.slice(0, -5); if (id === 'base') continue;
  patterns.push({ id, n: (lang['block.minecraft.banner.' + id + '.white'] || id).replace(/^White /, ''), free: noItem.includes(id) });
}
const patternItem = {};
const pdir = D + '/tags/banner_pattern/pattern_item';
if (fs.existsSync(pdir)) for (const f of fs.readdirSync(pdir)) patternItem[f.slice(0, -5)] = strip(rj(pdir + '/' + f).values[0]);

const fx = {};
for (const k in lang) if (k.startsWith('effect.minecraft.') && !k.includes('.description')) fx[k.slice(17)] = lang[k];
const potNames = {};
for (const k in lang) { const m = k.match(/^item\.minecraft\.(potion|splash_potion|lingering_potion|tipped_arrow)\.effect\.(.+)$/); if (m) (potNames[m[2]] ??= {})[m[1]] = lang[k]; }
const trimNames = {};
for (const k in lang) { const m = k.match(/^trim_pattern\.minecraft\.(.+)$/); if (m) trimNames[m[1]] = lang[k]; const mm = k.match(/^trim_material\.minecraft\.(.+)$/); if (mm) trimNames['m_' + mm[1]] = lang[k]; }

fs.writeFileSync(OUT + '/game.json', JSON.stringify({ items, models, recipes, tags, ench, patterns, patternItem, fx, potNames, trimNames, cols: COLS, rows, cell: CELL, dyeCols: DYE }));
console.log('items', items.length, 'flat', items.filter((i) => i.i !== undefined).length, '3d', items.filter((i) => i.m !== undefined).length, 'recipes', recipes.length, 'ench', ench.length);
const cnt = {}; items.forEach((i) => (cnt[i.c] = (cnt[i.c] || 0) + 1)); console.log(cnt);
const sz = fs.statSync(OUT + '/game.json').size; console.log('json bytes', sz, 'atlas', fs.statSync(OUT + '/atlas.png').size);
const noStats = items.filter((i) => !Object.keys(i.st).length).map((i) => i.id); console.log('items without stats', noStats.length, noStats.slice(0, 60).join(' '));
for (const id of ['stone', 'oak_planks', 'obsidian', 'iron_sword', 'diamond_pickaxe', 'golden_apple', 'netherite_chestplate', 'diamond_spear', 'oak_stairs', 'torch', 'sand']) { const it = items.find((x) => x.id === id); console.log(id, JSON.stringify(it?.st), 'm' in (it || {}) ? '3d' : 'flat'); }
