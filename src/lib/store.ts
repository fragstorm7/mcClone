import { useSyncExternalStore } from 'react';
import {
  Stack, ITEMS, mk, clone, same, maxStack, matches, itemName, hasEnchants, tagList,
} from './data';
import {
  matchCraft, cookFor, cutFor, smithCompute, grindCompute, anvilCompute, enchOptions, applyEnch,
  fuelTime, fuelRemainder, brewFor, isBrewIngredient, isBottle, availablePatterns, patternItem, compostChance, dyeColorOf,
  CRAFT_REMAINDER, EnchOpt,
} from './craft';

export type Kind = 'crafting2' | 'crafting' | 'furnace' | 'blast' | 'smoker' | 'campfire' | 'stonecutter' | 'smithing' | 'grindstone' | 'enchanting' | 'anvil' | 'brewing' | 'loom' | 'cartography' | 'composter' | 'cauldron' | 'chest' | 'barrel' | 'ender' | 'shulker' | 'hopper' | 'dropper' | 'lectern' | 'jukebox' | 'pot' | 'chiseled' | 'fletching';
export type Station = { kind: Kind; item: string; slots: Record<string, (Stack | null)[]>; s: Record<string, any> };
type G = { n: number; out?: boolean; one?: boolean; ok?: (s: Stack) => boolean };
type Def = { title: string; g: Record<string, G>; shift?: string[]; whole?: boolean };

const isBook = (s: Stack) => ['book', 'writable_book', 'written_book', 'enchanted_book', 'knowledge_book'].includes(s.id);
export const DEF: Record<Kind, Def> = {
  crafting2: { title: 'Crafting', g: { grid: { n: 4 }, out: { n: 1, out: true } }, shift: ['grid'] },
  crafting: { title: 'Crafting Table', g: { grid: { n: 9 }, out: { n: 1, out: true } }, shift: ['grid'] },
  furnace: { title: 'Furnace', g: { in: { n: 1 }, fuel: { n: 1, ok: (s) => fuelTime(s.id) > 0 }, out: { n: 1, out: true } }, shift: ['fuel', 'in'], whole: true },
  blast: { title: 'Blast Furnace', g: { in: { n: 1 }, fuel: { n: 1, ok: (s) => fuelTime(s.id) > 0 }, out: { n: 1, out: true } }, shift: ['fuel', 'in'], whole: true },
  smoker: { title: 'Smoker', g: { in: { n: 1 }, fuel: { n: 1, ok: (s) => fuelTime(s.id) > 0 }, out: { n: 1, out: true } }, shift: ['fuel', 'in'], whole: true },
  campfire: { title: 'Campfire', g: { in: { n: 4, one: true, ok: (s) => !!cookFor('camp', s) } }, shift: ['in'] },
  stonecutter: { title: 'Stonecutter', g: { in: { n: 1 }, out: { n: 1, out: true } }, shift: ['in'] },
  smithing: { title: 'Upgrade Gear', g: { tp: { n: 1 }, base: { n: 1 }, add: { n: 1 }, out: { n: 1, out: true } }, shift: ['tp', 'base', 'add'] },
  grindstone: { title: 'Repair & Disenchant', g: { a: { n: 1 }, b: { n: 1 }, out: { n: 1, out: true } }, shift: ['a', 'b'] },
  enchanting: { title: 'Enchant', g: { item: { n: 1, one: true }, lapis: { n: 1, ok: (s) => s.id === 'lapis_lazuli' } }, shift: ['lapis', 'item'] },
  anvil: { title: 'Repair & Name', g: { l: { n: 1 }, r: { n: 1 }, out: { n: 1, out: true } }, shift: ['l', 'r'] },
  brewing: { title: 'Brewing Stand', g: { bottle: { n: 3, one: true, ok: (s) => isBottle(s) || s.id === 'glass_bottle' }, ing: { n: 1, ok: (s) => isBrewIngredient(s.id) }, fuel: { n: 1, ok: (s) => s.id === 'blaze_powder' } }, shift: ['fuel', 'ing', 'bottle'] },
  loom: { title: 'Loom', g: { banner: { n: 1, ok: (s) => s.id.endsWith('_banner') }, dye: { n: 1, ok: (s) => s.id.endsWith('_dye') }, pat: { n: 1, ok: (s) => s.id.endsWith('_banner_pattern') }, out: { n: 1, out: true } }, shift: ['banner', 'dye', 'pat'] },
  cartography: { title: 'Cartography Table', g: { map: { n: 1, ok: (s) => s.id === 'filled_map' || s.id === 'map' }, mat: { n: 1, ok: (s) => ['paper', 'map', 'glass_pane'].includes(s.id) }, out: { n: 1, out: true } }, shift: ['map', 'mat'] },
  composter: { title: 'Composter', g: { in: { n: 1, ok: (s) => compostChance(s.id) > 0 }, out: { n: 1, out: true } }, shift: ['in'], whole: true },
  cauldron: { title: 'Cauldron', g: { in: { n: 1 } }, shift: ['in'] },
  chest: { title: 'Chest', g: { c: { n: 27 } }, shift: ['c'] },
  barrel: { title: 'Barrel', g: { c: { n: 27 } }, shift: ['c'] },
  ender: { title: 'Ender Chest', g: { c: { n: 27 } }, shift: ['c'] },
  shulker: { title: 'Shulker Box', g: { c: { n: 27, ok: (s) => !s.id.endsWith('shulker_box') } }, shift: ['c'] },
  hopper: { title: 'Hopper', g: { c: { n: 5 } }, shift: ['c'] },
  dropper: { title: 'Dropper / Dispenser', g: { c: { n: 9 } }, shift: ['c'] },
  lectern: { title: 'Lectern', g: { c: { n: 1, one: true, ok: (s) => ['writable_book', 'written_book'].includes(s.id) } }, shift: ['c'] },
  jukebox: { title: 'Jukebox', g: { c: { n: 1, one: true, ok: (s) => s.id.startsWith('music_disc') } }, shift: ['c'] },
  pot: { title: 'Decorated Pot', g: { c: { n: 1 } }, shift: ['c'] },
  chiseled: { title: 'Chiseled Bookshelf', g: { c: { n: 6, one: true, ok: isBook } }, shift: ['c'] },
  fletching: { title: 'Fletching Table', g: {}, shift: [] },
};

export function kindOf(id: string): Kind | null {
  if (id === 'crafting_table' || id === 'crafter') return 'crafting';
  const m: Record<string, Kind> = { furnace: 'furnace', blast_furnace: 'blast', smoker: 'smoker', campfire: 'campfire', soul_campfire: 'campfire', stonecutter: 'stonecutter', smithing_table: 'smithing', grindstone: 'grindstone', enchanting_table: 'enchanting', anvil: 'anvil', chipped_anvil: 'anvil', damaged_anvil: 'anvil', brewing_stand: 'brewing', loom: 'loom', cartography_table: 'cartography', composter: 'composter', cauldron: 'cauldron', barrel: 'barrel', chest: 'chest', trapped_chest: 'chest', ender_chest: 'ender', hopper: 'hopper', dropper: 'dropper', dispenser: 'dropper', lectern: 'lectern', jukebox: 'jukebox', decorated_pot: 'pot', chiseled_bookshelf: 'chiseled', fletching_table: 'fletching' };
  if (m[id]) return m[id];
  if (id.endsWith('copper_chest')) return 'chest';
  if (id.endsWith('shulker_box')) return 'shulker';
  return null;
}
export const STATION_IDS = Object.keys(ITEMS).filter((id) => kindOf(id));

// ---------------- state ----------------
export const TILES = 18;
type Game = {
  inv: (Stack | null)[]; cursor: Stack | null; creative: boolean; xp: number; tiles: (Station | null)[]; open: number; speed: number;
  ender: (Stack | null)[]; personal: Station; msg: string; msgT: number;
};
const newSlots = (kind: Kind) => { const o: Record<string, (Stack | null)[]> = {}; for (const [g, d] of Object.entries(DEF[kind].g)) o[g] = new Array(d.n).fill(null); return o; };
function newStation(kind: Kind, item: string): Station {
  const st: Station = { kind, item, slots: newSlots(kind), s: {} };
  if (kind === 'enchanting') { st.s.shelves = 15; st.s.seed = Math.floor(Math.random() * 1e9); }
  if (kind === 'campfire') { st.s.lit = true; st.s.prog = [0, 0, 0, 0]; }
  if (kind === 'cauldron') { st.s.fluid = 'empty'; st.s.lv = 0; }
  if (kind === 'composter') st.s.level = 0;
  if (kind === 'ender') st.slots.c = game.ender;
  return st;
}
export const game: Game = {
  inv: new Array(36).fill(null), cursor: null, creative: true, xp: 0, tiles: new Array(TILES).fill(null), open: -1, speed: 1,
  ender: new Array(27).fill(null), personal: null as any, msg: '', msgT: 0,
};
game.personal = newStation('crafting2', 'crafting_table');

let version = 0;
const subs = new Set<() => void>();
const subscribe = (f: () => void) => { subs.add(f); return () => subs.delete(f); };
export function useGame() { useSyncExternalStore(subscribe, () => version); return game; }
let saveT: any = null;
function notify() { version++; subs.forEach((f) => f()); }
export function act(fn: () => void) { fn(); notify(); queueSave(); }
export function say(t: string) { game.msg = t; game.msgT = Date.now(); }

// hover + viewer stores
type Hover = { stack: Stack | null; extra?: string };
let hover: Hover = { stack: null };
const hsubs = new Set<() => void>();
export const setHover = (stack: Stack | null, extra?: string) => { hover = { stack, extra }; hsubs.forEach((f) => f()); };
export const getHover = () => hover;
export function useHover() { return useSyncExternalStore((f) => { hsubs.add(f); return () => hsubs.delete(f); }, () => hover); }
export type ViewerEntry = { id: string; mode: 'make' | 'use' };
let viewer: ViewerEntry[] = [];
const vsubs = new Set<() => void>();
export const openViewer = (id: string, mode: 'make' | 'use' = 'make', push = false) => { viewer = push ? [...viewer, { id, mode }] : [{ id, mode }]; vsubs.forEach((f) => f()); };
export const viewerBack = () => { viewer = viewer.slice(0, -1); vsubs.forEach((f) => f()); };
export const closeViewer = () => { viewer = []; vsubs.forEach((f) => f()); };
export function useViewer() { return useSyncExternalStore((f) => { vsubs.add(f); return () => vsubs.delete(f); }, () => viewer); }

// ---------------- XP ----------------
export const xpForLevel = (l: number) => (l <= 16 ? l * l + 6 * l : l <= 31 ? 2.5 * l * l - 40.5 * l + 360 : 4.5 * l * l - 162.5 * l + 2220);
export function levelOf(xp: number) { let l = 0; while (xpForLevel(l + 1) <= xp) l++; return l; }
export const playerLevel = () => levelOf(game.xp);
export function spendLevels(n: number) { game.xp = Math.floor(xpForLevel(Math.max(0, playerLevel() - n))); }
export function addXp(p: number) { game.xp += p; }

// ---------------- helpers ----------------
export function stationOf(key: string): Station | null {
  if (key === 'inv') return null;
  const t = +key.split(':')[0];
  return t === -1 ? game.personal : game.tiles[t];
}
export const groupOf = (key: string) => key.split(':')[1];
export function arrOf(key: string): (Stack | null)[] {
  if (key === 'inv') return game.inv;
  return stationOf(key)!.slots[groupOf(key)];
}
export const openStation = (): Station => (game.open === -1 ? game.personal : game.tiles[game.open] || game.personal);
const gdef = (st: Station, g: string) => DEF[st.kind].g[g];
const okFor = (st: Station | null, g: string, s: Stack) => !st || !gdef(st, g)?.ok || gdef(st, g).ok!(s);
const capFor = (st: Station | null, g: string, s: Stack) => (st && gdef(st, g)?.one ? 1 : maxStack(s));

function insertArr(a: (Stack | null)[], s: Stack, st: Station | null, g: string, order?: number[]): Stack | null {
  if (!okFor(st, g, s)) return s;
  const idx = order || a.map((_, i) => i);
  const cap = capFor(st, g, s);
  for (const i of idx) { const t = a[i]; if (t && same(t, s) && t.n < cap) { const m = Math.min(cap - t.n, s.n); t.n += m; s.n -= m; if (s.n <= 0) return null; } }
  for (const i of idx) { if (!a[i]) { const m = Math.min(cap, s.n); a[i] = { ...clone(s)!, n: m }; s.n -= m; if (s.n <= 0) return null; } }
  return s;
}
export function give(s: Stack): boolean {
  const left = insertArr(game.inv, clone(s)!, null, '');
  if (left) { say(`Inventory full – dropped ${left.n}× ${itemName(left.id)}`); return false; }
  return true;
}
function canFit(s: Stack) {
  let room = 0; const cap = maxStack(s);
  for (const t of game.inv) { if (!t) room += cap; else if (same(t, s)) room += cap - t.n; }
  return room >= s.n;
}

// ---------------- recalculation ----------------
export function cutList(st: Station) { return cutFor(st.slots.in[0]); }
export function loomPatterns(st: Station) { return availablePatterns(st.slots.pat[0]); }
export function cartoOp(st: Station): { out: Stack; kind: string } | null {
  const a = st.slots.map[0], b = st.slots.mat[0];
  if (!a || !b || a.id !== 'filled_map') return null;
  const o = clone(a)!; o.n = 1;
  if (b.id === 'paper') { if ((a.z || 0) >= 4 || a.lk) return null; o.z = (a.z || 0) + 1; return { out: o, kind: 'zoom' }; }
  if (b.id === 'map') { o.n = 2; return { out: o, kind: 'copy' }; }
  if (b.id === 'glass_pane') { if (a.lk) return null; o.lk = true; return { out: o, kind: 'lock' }; }
  return null;
}
export function update(st: Station) {
  const S = st.slots;
  switch (st.kind) {
    case 'crafting2': case 'crafting': {
      const w = st.kind === 'crafting' ? 3 : 2;
      const r = matchCraft(S.grid, w, w);
      S.out[0] = r ? r.out : null; st.s.r = r ? { use: r.use, keep: r.keep } : null; break;
    }
    case 'stonecutter': {
      const l = cutList(st);
      if (!(st.s.sel < l.length)) st.s.sel = 0;
      S.out[0] = l.length && S.in[0] ? mk(l[st.s.sel].r.id, l[st.s.sel].r.n) : null; break;
    }
    case 'smithing': S.out[0] = smithCompute(S.tp[0], S.base[0], S.add[0]); break;
    case 'grindstone': { const r = grindCompute(S.a[0], S.b[0]); S.out[0] = r ? r.out : null; st.s.xp = r ? r.xp : 0; break; }
    case 'anvil': {
      const r = anvilCompute(S.l[0], S.r[0], st.s.name || '');
      S.out[0] = r && !r.tooExpensive || (r && game.creative) ? r!.out : null; st.s.res = r ? { cost: r.cost, useRight: r.useRight, tooExp: r.tooExpensive } : null; break;
    }
    case 'enchanting': st.s.opts = enchOptions(S.item[0], st.s.shelves, st.s.seed) as EnchOpt[] | null; break;
    case 'loom': {
      const b = S.banner[0], d = S.dye[0];
      const avail = loomPatterns(st);
      if (!avail.some((p) => p.id === st.s.sel)) st.s.sel = null;
      if (b && d && st.s.sel && (b.bp?.length || 0) < 6) {
        const o = clone(b)!; o.n = 1; o.bp = [...(b.bp || []), { p: st.s.sel, c: d.id.replace('_dye', '') }]; S.out[0] = o;
      } else S.out[0] = null;
      break;
    }
    case 'cartography': { const r = cartoOp(st); S.out[0] = r ? r.out : null; break; }
    default: break;
  }
}
const dec = (a: (Stack | null)[], i: number, n = 1) => { const s = a[i]; if (!s) return; s.n -= n; if (s.n <= 0) a[i] = null; };

function takeConsume(st: Station) {
  const S = st.slots;
  switch (st.kind) {
    case 'crafting2': case 'crafting': {
      const r = st.s.r; if (!r) return;
      for (const i of r.use) { const s = S.grid[i]; const rem = s && CRAFT_REMAINDER[s.id]; dec(S.grid, i); if (rem) give(mk(rem)); }
      break;
    }
    case 'stonecutter': dec(S.in, 0); break;
    case 'smithing': dec(S.tp, 0); dec(S.base, 0); dec(S.add, 0); break;
    case 'grindstone': { addXp(st.s.xp || 0); if (st.s.xp) say(`+${st.s.xp} XP`); S.a[0] = null; S.b[0] = null; break; }
    case 'anvil': { const r = st.s.res; if (!game.creative) spendLevels(r.cost); S.l[0] = null; dec(S.r, 0, r.useRight || 1); break; }
    case 'loom': dec(S.banner, 0); dec(S.dye, 0); break;
    case 'cartography': dec(S.map, 0); dec(S.mat, 0); break;
    default: break;
  }
}

function clickOut(key: string, shift: boolean) {
  const st = stationOf(key)!; const out = st.slots.out;
  const res = out[0]; if (!res) return;
  if (st.kind === 'anvil' && st.s.res && !game.creative && playerLevel() < st.s.res.cost) { say(`Enchantment Cost: ${st.s.res.cost} (you have level ${playerLevel()})`); return; }
  const whole = DEF[st.kind].whole;
  const finish = () => {
    if (st.kind === 'composter') st.s.level = 0;
    if ((st.kind === 'furnace' || st.kind === 'blast' || st.kind === 'smoker') && st.s.xp) { const x = Math.floor(st.s.xp) + (Math.random() < st.s.xp % 1 ? 1 : 0); if (x) { addXp(x); say(`+${x} XP`); } st.s.xp = 0; }
  };
  if (shift) {
    for (let k = 0; k < (whole ? 1 : 64); k++) {
      const r = out[0]; if (!r) break;
      if (!canFit(r)) { say('Inventory full'); break; }
      if (st.kind === 'anvil' && !game.creative && playerLevel() < st.s.res?.cost) break;
      give(r);
      if (whole) { out[0] = null; finish(); } else { takeConsume(st); update(st); }
    }
    return;
  }
  const cur = game.cursor;
  if (cur && !(same(cur, res) && cur.n + res.n <= maxStack(cur))) return;
  if (cur) cur.n += res.n; else game.cursor = clone(res);
  if (whole) { out[0] = null; finish(); } else { takeConsume(st); update(st); }
}

// ---------------- slot clicking ----------------
export function clickSlot(key: string, i: number, button: number, shift: boolean) {
  const st = stationOf(key); const g = groupOf(key); const a = arrOf(key);
  if (st && gdef(st, g)?.out) { clickOut(key, shift); if (st) update(st); return; }
  const slot = a[i]; const cur = game.cursor;
  if (shift) { if (slot) shiftMove(key, i); }
  else if (button === 0) {
    if (!cur) { if (slot) { game.cursor = slot; a[i] = null; } }
    else if (!okFor(st, g, cur)) { /* rejected */ }
    else if (!slot) { const cap = capFor(st, g, cur); const m = Math.min(cap, cur.n); a[i] = { ...clone(cur)!, n: m }; cur.n -= m; if (cur.n <= 0) game.cursor = null; }
    else if (same(slot, cur)) { const cap = capFor(st, g, cur); const m = Math.min(cap - slot.n, cur.n); if (m > 0) { slot.n += m; cur.n -= m; if (cur.n <= 0) game.cursor = null; } }
    else if (cur.n <= capFor(st, g, cur)) { a[i] = cur; game.cursor = slot; }
  } else {
    if (!cur) { if (slot) { const h = Math.ceil(slot.n / 2); game.cursor = { ...clone(slot)!, n: h }; slot.n -= h; if (slot.n <= 0) a[i] = null; } }
    else if (!okFor(st, g, cur)) { /* rejected */ }
    else if (!slot) { a[i] = { ...clone(cur)!, n: 1 }; cur.n--; if (cur.n <= 0) game.cursor = null; }
    else if (same(slot, cur)) { if (slot.n < capFor(st, g, cur)) { slot.n++; cur.n--; if (cur.n <= 0) game.cursor = null; } }
    else if (cur.n <= capFor(st, g, cur)) { a[i] = cur; game.cursor = slot; }
  }
  if (st) update(st);
}
function shiftMove(key: string, i: number) {
  const a = arrOf(key); const s = a[i]!;
  const st = stationOf(key);
  if (key === 'inv') {
    const os = openStation();
    for (const g of DEF[os.kind].shift || []) {
      const key2 = `${game.open}:${g}`;
      const left = insertArr(os.slots[g], s, os, g);
      void key2;
      if (!left) { a[i] = null; update(os); return; }
    }
    // hotbar <-> main
    const order = i < 9 ? Array.from({ length: 27 }, (_, k) => k + 9) : Array.from({ length: 9 }, (_, k) => k);
    const left = insertArr(game.inv, s, null, '', order);
    a[i] = left;
  } else {
    const left = insertArr(game.inv, s, null, '', [...Array(9).keys(), ...Array.from({ length: 27 }, (_, k) => k + 9)]);
    a[i] = left;
    if (st) update(st);
  }
}

// ---------------- creative catalog ----------------
export function catalogPick(s: Stack, button: number, shift: boolean) {
  const full = { ...clone(s)!, n: button === 2 ? 1 : Math.max(1, maxStack(s)) };
  if (shift) { give(full); return; }
  if (game.cursor && same(game.cursor, full)) { game.cursor.n = Math.min(maxStack(full), game.cursor.n + full.n); return; }
  game.cursor = full;
}
export function voidCursor() { game.cursor = null; }

// ---------------- station placement ----------------
export function placeStation(tile: number) {
  const c = game.cursor; if (!c || game.tiles[tile]) return;
  const kind = kindOf(c.id); if (!kind) { say('That item cannot be placed as a station'); return; }
  const st = newStation(kind, c.id);
  if (kind === 'shulker' && c.box) { st.slots.c = c.box.map((x) => clone(x)); while (st.slots.c.length < 27) st.slots.c.push(null); }
  if (kind === 'composter') st.s.level = 0;
  game.tiles[tile] = st;
  if (game.creative) game.cursor = null; else { c.n--; if (c.n <= 0) game.cursor = null; }
  game.open = tile;
  update(st);
}
export function breakStation(tile: number) {
  const st = game.tiles[tile]; if (!st) return;
  const item = mk(st.item);
  if (st.kind === 'shulker') { const items = st.slots.c.filter(Boolean); if (items.length) item.box = st.slots.c.map((x) => clone(x)); }
  else if (st.kind !== 'ender') for (const arr of Object.values(st.slots)) for (const s of arr) if (s) give(s);
  if (st.kind === 'cauldron' && st.s.lv === 0) { /* nothing */ }
  give(item);
  game.tiles[tile] = null;
  if (game.open === tile) game.open = -1;
}

// ---------------- station actions ----------------
export function setSel(st: Station, key: string, v: any) { st.s[key] = v; update(st); }
export function doEnchant(st: Station, j: number) {
  const opts = st.s.opts as EnchOpt[] | null; const it = st.slots.item[0]; const lap = st.slots.lapis[0];
  if (!opts || !it || !opts[j] || !opts[j].cost) return;
  if (!game.creative) {
    if (!lap || lap.n < j + 1) { say(`Needs ${j + 1} lapis lazuli`); return; }
    if (playerLevel() < opts[j].cost) { say(`Needs experience level ${opts[j].cost}`); return; }
    dec(st.slots.lapis, 0, j + 1); spendLevels(j + 1);
  }
  st.slots.item[0] = applyEnch(it, opts[j].ench);
  st.s.seed = Math.floor(Math.random() * 1e9);
  update(st);
}
export function cauldronUse(st: Station) {
  const it = st.slots.in[0]; const s = st.s;
  if (!it) return;
  const fluidOf: Record<string, string> = { water_bucket: 'water', lava_bucket: 'lava', powder_snow_bucket: 'snow' };
  if (fluidOf[it.id] && s.lv === 0) { s.fluid = fluidOf[it.id]; s.lv = 3; st.slots.in[0] = mk('bucket'); return; }
  if (it.id === 'bucket' && s.lv === 3) { const id = { water: 'water_bucket', lava: 'lava_bucket', snow: 'powder_snow_bucket' }[s.fluid as 'water']; st.slots.in[0] = mk(id); s.lv = 0; s.fluid = 'empty'; return; }
  if (it.id === 'glass_bottle' && s.fluid === 'water' && s.lv > 0) { dec(st.slots.in, 0); give(mk('potion', 1, { p: 'water' })); s.lv--; if (!s.lv) s.fluid = 'empty'; return; }
  if (it.id === 'potion' && it.p === 'water' && (s.fluid === 'water' || s.lv === 0) && s.lv < 3) { s.fluid = 'water'; s.lv++; st.slots.in[0] = mk('glass_bottle'); return; }
  if (s.fluid === 'water' && s.lv > 0) {
    if (it.col !== undefined && /^leather_/.test(it.id)) { delete it.col; s.lv--; if (!s.lv) s.fluid = 'empty'; return; }
    if (it.id.endsWith('shulker_box') && it.id !== 'shulker_box') { it.id = 'shulker_box'; s.lv--; if (!s.lv) s.fluid = 'empty'; return; }
    if (it.bp?.length) { it.bp = it.bp.slice(0, -1); s.lv--; if (!s.lv) s.fluid = 'empty'; return; }
  }
  if (s.fluid === 'water' && s.lv > 0 && /^leather_/.test(it.id)) return;
  say('Nothing happens with that item');
}
export function cauldronDye(st: Station) {
  const it = st.slots.in[0];
  if (!it || !/^leather_(helmet|chestplate|leggings|boots|horse_armor)$/.test(it.id)) return;
  say('Use the Crafting Table to dye leather armor with dyes');
}
export function mapExplore(st: Station) { const m = st.slots.map[0]; if (m && m.id === 'map') { st.slots.map[0] = mk('filled_map', 1, { z: 0 }); update(st); } }
export function composterAdd(st: Station) {
  const it = st.slots.in[0]; if (!it || st.s.level >= 7 || st.slots.out[0]) return;
  const ch = compostChance(it.id); if (!ch) return;
  dec(st.slots.in, 0);
  if (Math.random() * 100 < ch) { st.s.level++; if (st.s.level >= 7) { st.s.level = 8; st.slots.out[0] = mk('bone_meal'); } }
}
export const colorOfDye = dyeColorOf;

// ---------------- ticking ----------------
function tickFurnace(st: Station) {
  const kind = st.kind === 'furnace' ? 'smelt' : st.kind === 'blast' ? 'blast' : 'smoke';
  const S = st.slots, s = st.s;
  const inp = S.in[0], out = S.out[0];
  const rec = cookFor(kind, inp);
  const canOut = rec && (!out || (out.id === rec.r.id && !hasEnchants(out) && out.n + rec.r.n <= maxStack(out)));
  s.burn = s.burn || 0; s.prog = s.prog || 0; s.xp = s.xp || 0;
  if (s.burn > 0) s.burn--;
  const fuel = S.fuel[0];
  if (s.burn <= 0 && rec && canOut && fuel && fuelTime(fuel.id) > 0) {
    s.burnMax = s.burn = fuelTime(fuel.id);
    const rem = fuelRemainder(fuel.id);
    fuel.n--; if (fuel.n <= 0) S.fuel[0] = rem ? mk(rem) : null;
  }
  if (s.burn > 0 && rec && canOut) {
    s.prog++; s.total = rec.time;
    if (s.prog >= rec.time) {
      s.prog = 0;
      if (out) out.n += rec.r.n; else S.out[0] = mk(rec.r.id, rec.r.n);
      dec(S.in, 0); s.xp += rec.xp || 0;
    }
  } else if (s.prog > 0) s.prog = rec ? Math.max(0, s.prog - 2) : 0;
}
function tickBrewing(st: Station) {
  const S = st.slots, s = st.s;
  s.fuel = s.fuel || 0; s.t = s.t || 0;
  if (s.fuel <= 0 && S.fuel[0]) { s.fuel = 20; dec(S.fuel, 0); }
  const ing = S.ing[0];
  const valid = !!ing && S.bottle.some((b) => b && brewFor(b, ing));
  if (s.t > 0) {
    if (!valid) { s.t = 0; return; }
    s.t--;
    if (s.t === 0) {
      S.bottle.forEach((b, i) => { const r = b && brewFor(b, ing); if (r) S.bottle[i] = mk(r.oi, 1, { p: r.op }); });
      dec(S.ing, 0);
    }
  } else if (valid && s.fuel > 0) { s.fuel--; s.t = 400; }
}
function tickCampfire(st: Station) {
  const S = st.slots.in, s = st.s;
  for (let i = 0; i < 4; i++) {
    const it = S[i]; const rec = cookFor('camp', it);
    if (it && rec && s.lit) { s.prog[i]++; if (s.prog[i] >= rec.time) { S[i] = mk(rec.r.id, 1); s.prog[i] = 0; } } else s.prog[i] = 0;
  }
}
export function activeStations(): Station[] { return [game.personal, ...game.tiles].filter(Boolean) as Station[]; }
let lastNotify = 0;
function tickAll() {
  let any = false;
  for (const st of activeStations()) {
    if (st.kind === 'furnace' || st.kind === 'blast' || st.kind === 'smoker') { if (st.slots.in[0] || st.s.burn > 0 || st.s.prog > 0) { for (let k = 0; k < game.speed; k++) tickFurnace(st); any = true; } }
    else if (st.kind === 'brewing') { if (st.slots.ing[0] || st.s.t > 0) { for (let k = 0; k < game.speed; k++) tickBrewing(st); any = true; } }
    else if (st.kind === 'campfire') { if (st.slots.in.some(Boolean)) { for (let k = 0; k < game.speed; k++) tickCampfire(st); any = true; } }
  }
  const now = Date.now();
  if (any && now - lastNotify > 90) { lastNotify = now; notify(); queueSaveSlow(); }
  if (game.msg && now - game.msgT > 4000) { game.msg = ''; notify(); }
}
setInterval(tickAll, 50);

// ---------------- persistence ----------------
const KEY = 'mc-item-sim-v1';
function queueSave() { clearTimeout(saveT); saveT = setTimeout(save, 400); }
let slowT = 0;
function queueSaveSlow() { const n = Date.now(); if (n - slowT > 3000) { slowT = n; queueSave(); } }
function save() {
  try {
    localStorage.setItem(KEY, JSON.stringify({ inv: game.inv, cursor: game.cursor, creative: game.creative, xp: game.xp, tiles: game.tiles.map((t) => (t && t.kind === 'ender' ? { ...t, slots: {} } : t)), ender: game.ender, personal: game.personal, speed: game.speed, open: game.open }));
  } catch { /* ignore */ }
}
export function load() {
  try {
    const raw = localStorage.getItem(KEY); if (!raw) return;
    const j = JSON.parse(raw);
    game.inv = j.inv; game.cursor = j.cursor; game.creative = j.creative; game.xp = j.xp; game.ender = j.ender; game.speed = j.speed || 1;
    game.tiles = j.tiles; game.personal = j.personal; game.open = j.open ?? -1;
    for (const t of game.tiles) if (t && t.kind === 'ender') t.slots = { c: game.ender };
    for (const st of activeStations()) update(st);
  } catch { /* ignore */ }
}
export function resetAll() {
  game.inv = new Array(36).fill(null); game.cursor = null; game.xp = 0; game.tiles = new Array(TILES).fill(null); game.open = -1;
  game.ender = new Array(27).fill(null); game.personal = newStation('crafting2', 'crafting_table');
}
export function starterKit() {
  const kit: [string, number][] = [['oak_log', 64], ['cobblestone', 64], ['iron_ingot', 32], ['coal', 32], ['gold_ingot', 16], ['diamond', 8], ['redstone', 32], ['lapis_lazuli', 32], ['string', 16], ['leather', 16], ['paper', 16], ['sand', 32], ['blaze_powder', 8], ['nether_wart', 8], ['glass_bottle', 6], ['sugar', 8], ['white_wool', 8], ['red_dye', 4]];
  for (const [id, n] of kit) if (ITEMS[id]) give(mk(id, n));
}
export { tagList, matches, patternItem };
