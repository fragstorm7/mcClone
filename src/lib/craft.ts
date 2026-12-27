import {
  ENCH, ENCH_BY, ITEMS, RECIPES, PATTERNS, PATTERN_ITEM, DYE_COLS, TAGS,
  Stack, Recipe, matches, mk, clone, maxDur, hasEnchants, enchantability, displayName, same,
} from './data';

// ---------------- indexes ----------------
export const COOK: Record<string, Recipe[]> = { smelt: [], blast: [], smoke: [], camp: [] };
export const CUT: Recipe[] = [];
export const SMITH: Recipe[] = [];
export const BREW: Recipe[] = [];
const SHAPED: Recipe[] = [], SHAPELESS: Recipe[] = [], OTHER: Recipe[] = [];
for (const r of RECIPES) {
  if (COOK[r.t]) COOK[r.t].push(r);
  else if (r.t === 'cut') CUT.push(r);
  else if (r.t === 'smt' || r.t === 'trim') SMITH.push(r);
  else if (r.t === 'brew') BREW.push(r);
  else if (r.t === 'sh') {
    let rows: any[][] = r.p;
    while (!rows[0].some(Boolean)) rows = rows.slice(1);
    while (!rows[rows.length - 1].some(Boolean)) rows = rows.slice(0, -1);
    const cols = rows[0].map((_: any, c: number) => c).filter((c: number) => rows.some((row) => row[c]));
    const c0 = Math.min(...cols), c1 = Math.max(...cols);
    rows = rows.map((row) => row.slice(c0, c1 + 1));
    r.pt = rows; r.h = rows.length; r.w = rows[0].length; SHAPED.push(r);
  }
  else if (r.t === 'sl') SHAPELESS.push(r);
  else OTHER.push(r);
}
export const cookFor = (kind: string, s: Stack | null): Recipe | undefined => (s ? COOK[kind].find((r) => matches(r.i, s.id)) : undefined);
export const cutFor = (s: Stack | null): Recipe[] => (s ? CUT.filter((r) => matches(r.i, s.id)) : []);

// ---------------- fuel ----------------
export function fuelTime(id: string): number {
  const t: Record<string, number> = { lava_bucket: 20000, coal_block: 16000, dried_kelp_block: 4001, blaze_rod: 2400, coal: 1600, charcoal: 1600, stick: 100, bamboo: 50, scaffolding: 50, bowl: 100, dead_bush: 100, bamboo_mosaic: 300, wooden_sword: 200, wooden_pickaxe: 200, wooden_axe: 200, wooden_shovel: 200, wooden_hoe: 200, wooden_spear: 200, bow: 300, fishing_rod: 300, ladder: 300, crafting_table: 300, bookshelf: 300, chiseled_bookshelf: 300, note_block: 300, jukebox: 300, loom: 300, composter: 300, fletching_table: 300, cartography_table: 300, smithing_table: 300, lectern: 300, daylight_detector: 300, barrel: 300, chest: 300, trapped_chest: 300, mangrove_roots: 300, shield: 300, crossbow: 300 };
  if (id in t) return t[id];
  if (/^(crimson|warped)_/.test(id)) return /(fungus|roots)/.test(id) ? 0 : 0;
  if (/_boat$|_raft$|chest_boat$|chest_raft$/.test(id)) return 1200;
  if (/_(log|wood|planks|stem|hyphae)$/.test(id) || /^stripped_/.test(id)) return 300;
  if (/_slab$/.test(id) && /(oak|spruce|birch|jungle|acacia|cherry|mangrove|bamboo|pale_oak)/.test(id)) return 150;
  if (/(oak|spruce|birch|jungle|acacia|cherry|mangrove|bamboo|pale_oak)_(stairs|fence|fence_gate|door|trapdoor|pressure_plate)$/.test(id)) return 300;
  if (/_button$/.test(id) && /(oak|spruce|birch|jungle|acacia|cherry|mangrove|bamboo|pale_oak)/.test(id)) return 100;
  if (/_sign$|_hanging_sign$|_banner$/.test(id) && !/(crimson|warped)/.test(id)) return id.endsWith('_banner') ? 300 : 200;
  if (/_sapling$|_propagule$/.test(id)) return 100;
  if (/_wool$/.test(id)) return 100;
  if (/_carpet$/.test(id) && TAGS['wool_carpets']?.has(id)) return 67;
  return 0;
}
export const fuelRemainder = (id: string): string | null => (id === 'lava_bucket' ? 'bucket' : null);

// ---------------- crafting ----------------
export type CraftResult = { out: Stack; use: number[]; keep?: number[] };
export const dyeColorOf = (id: string): number | null => { const c = id.replace(/_dye$/, ''); const h = DYE_COLS[c]; return h ? parseInt(h, 16) : null; };
function mixColors(base: number | undefined, dyes: number[]) {
  let r = 0, g = 0, b = 0, mx = 0, n = 0;
  const add = (c: number) => { const cr = (c >> 16) & 255, cg = (c >> 8) & 255, cb = c & 255; r += cr; g += cg; b += cb; mx += Math.max(cr, cg, cb); n++; };
  if (base !== undefined) add(base);
  dyes.forEach(add);
  const ar = r / n, ag = g / n, ab = b / n, am = mx / n, mxa = Math.max(ar, ag, ab);
  const f = am / mxa;
  return ((Math.floor(ar * f) & 255) << 16) | ((Math.floor(ag * f) & 255) << 8) | (Math.floor(ab * f) & 255);
}

function matchShapeless(ings: any[], cells: { i: number; s: Stack }[]): number[] | null {
  if (ings.length !== cells.length) return null;
  const used = new Array(cells.length).fill(false);
  const assign: number[] = [];
  const go = (k: number): boolean => {
    if (k === ings.length) return true;
    for (let c = 0; c < cells.length; c++) {
      if (used[c] || !matches(ings[k], cells[c].s.id)) continue;
      used[c] = true; assign[k] = c;
      if (go(k + 1)) return true;
      used[c] = false;
    }
    return false;
  };
  return go(0) ? cells.map((c) => c.i) : null;
}

export function matchCraft(grid: (Stack | null)[], w: number, h: number): CraftResult | null {
  const cells: { i: number; s: Stack }[] = [];
  grid.forEach((s, i) => { if (s) cells.push({ i, s }); });
  if (!cells.length) return null;
  const all = cells.map((c) => c.i);
  // shaped
  let minR = 99, maxR = -1, minC = 99, maxC = -1;
  for (const c of cells) { const r = Math.floor(c.i / w), col = c.i % w; minR = Math.min(minR, r); maxR = Math.max(maxR, r); minC = Math.min(minC, col); maxC = Math.max(maxC, col); }
  const bh = maxR - minR + 1, bw = maxC - minC + 1;
  for (const r of SHAPED) {
    if (r.w !== bw || r.h !== bh) continue;
    for (const mirror of [false, true]) {
      let ok = true;
      for (let y = 0; y < bh && ok; y++) for (let x = 0; x < bw; x++) {
        const px = mirror ? bw - 1 - x : x;
        const ing = r.pt[y][px];
        const s = grid[(minR + y) * w + minC + x];
        if (!ing) { if (s) { ok = false; break; } } else if (!s || !matches(ing, s.id)) { ok = false; break; }
      }
      if (ok) {
        const out = mk(r.r.id, r.r.n);
        return { out, use: all };
      }
    }
  }
  // shapeless
  for (const r of SHAPELESS) {
    if (r.i.length !== cells.length) continue;
    const u = matchShapeless(r.i, cells);
    if (u) return { out: mk(r.r.id, r.r.n), use: all };
  }
  // others
  for (const r of OTHER) {
    const res = matchOther(r, cells, grid, w, h);
    if (res) return res;
  }
  return null;
}

function matchOther(r: Recipe, cells: { i: number; s: Stack }[], grid: (Stack | null)[], w: number, h: number): CraftResult | null {
  const all = cells.map((c) => c.i);
  switch (r.t) {
    case 'tr': {
      if (cells.length !== 2) return null;
      for (const [a, b] of [[0, 1], [1, 0]]) {
        if (matches(r.i, cells[a].s.id) && matches(r.m, cells[b].s.id) && cells[a].s.id !== r.r.id) {
          const out = clone(cells[a].s)!; out.id = r.r.id; out.n = r.r.n || 1; return { out, use: all };
        }
      }
      return null;
    }
    case 'dye': {
      const tg = cells.filter((c) => matches(r.tg, c.s.id));
      const dyes = cells.filter((c) => c.s.id.endsWith('_dye'));
      if (tg.length !== 1 || dyes.length < 1 || tg.length + dyes.length !== cells.length) return null;
      const out = clone(tg[0].s)!; out.n = 1;
      out.col = mixColors(tg[0].s.col ?? ITEMS[out.id]?.dt, dyes.map((d) => dyeColorOf(d.s.id)!));
      return { out, use: all };
    }
    case 'imbue': {
      if (cells.length !== 9 || w !== 3 || h !== 3) return null;
      const c = grid[4];
      if (!c || !matches(r.s, c.id)) return null;
      for (let i = 0; i < 9; i++) if (i !== 4 && !(grid[i] && matches(r.m, grid[i]!.id))) return null;
      return { out: mk('tipped_arrow', 8, { p: c.p || 'water' }), use: all };
    }
    case 'pot': {
      if (w !== 3 || h !== 3) return null;
      const pos = [1, 3, 5, 7];
      if (cells.length !== 4 || !pos.every((p) => grid[p] && matches(r.i, grid[p]!.id))) return null;
      return { out: mk('decorated_pot', 1, { sh: [grid[7]!.id, grid[3]!.id, grid[5]!.id, grid[1]!.id] }), use: all };
    }
    case 'banner': {
      if (cells.length !== 2) return null;
      const a = cells.find((c) => c.s.id === r.b && c.s.bp?.length), b = cells.find((c) => c.s.id === r.b && !c.s.bp?.length);
      if (!a || !b) return null;
      const out = clone(a.s)!; out.n = 1;
      return { out, use: [b.i], keep: [a.i] };
    }
    case 'sp': return matchSpecial(r.k, cells, grid, w, h);
  }
  return null;
}

function matchSpecial(k: string, cells: { i: number; s: Stack }[], grid: (Stack | null)[], w: number, h: number): CraftResult | null {
  const all = cells.map((c) => c.i);
  const ids = cells.map((c) => c.s.id);
  switch (k) {
    case 'repairitem': {
      if (cells.length !== 2 || ids[0] !== ids[1]) return null;
      const md = maxDur(ids[0]);
      if (!md || (!cells[0].s.d && !cells[1].s.d)) return null;
      const rem = md - (cells[0].s.d || 0) + md - (cells[1].s.d || 0) + Math.floor(md * 0.05);
      const out = mk(ids[0], 1, { d: md - Math.min(md, rem) });
      const e: Record<string, number> = {};
      for (const [id, lv] of Object.entries(cells[0].s.e || {})) if (cells[1].s.e?.[id]) e[id] = Math.max(lv, cells[1].s.e[id]);
      if (Object.keys(e).length) out.e = e;
      if (!out.d) delete out.d;
      return { out, use: all };
    }
    case 'bookcloning': {
      const wb = cells.filter((c) => c.s.id === 'written_book'), wr = cells.filter((c) => c.s.id === 'writable_book');
      if (wb.length !== 1 || !wr.length || wb.length + wr.length !== cells.length || (wb[0].s.gen || 0) >= 2) return null;
      const out = clone(wb[0].s)!; out.n = wr.length; out.gen = (out.gen || 0) + 1;
      return { out, use: wr.map((c) => c.i), keep: [wb[0].i] };
    }
    case 'mapextending': {
      if (w !== 3 || h !== 3 || cells.length !== 9) return null;
      const m = grid[4];
      if (!m || m.id !== 'filled_map' || (m.z || 0) >= 4 || m.lk) return null;
      for (let i = 0; i < 9; i++) if (i !== 4 && grid[i]?.id !== 'paper') return null;
      const out = clone(m)!; out.n = 1; out.z = (m.z || 0) + 1;
      return { out, use: all };
    }
    case 'shielddecoration': {
      if (cells.length !== 2) return null;
      const sh = cells.find((c) => c.s.id === 'shield' && !c.s.bp), bn = cells.find((c) => c.s.id.endsWith('_banner'));
      if (!sh || !bn) return null;
      const out = clone(sh.s)!; out.n = 1; out.bp = bn.s.bp || []; out.col = undefined; (out as any).bc = bn.s.id.replace('_banner', '');
      return { out, use: all };
    }
    case 'firework_rocket': {
      const paper = cells.filter((c) => c.s.id === 'paper'), gp = cells.filter((c) => c.s.id === 'gunpowder'), st = cells.filter((c) => c.s.id === 'firework_star');
      if (paper.length !== 1 || gp.length < 1 || gp.length > 3 || paper.length + gp.length + st.length !== cells.length) return null;
      return { out: mk('firework_rocket', 3, { fw: gp.length }), use: all };
    }
    case 'firework_star': {
      const gp = cells.filter((c) => c.s.id === 'gunpowder'), dy = cells.filter((c) => c.s.id.endsWith('_dye'));
      const shape = cells.filter((c) => ['fire_charge', 'gold_nugget', 'feather', 'creeper_head', 'skeleton_skull', 'wither_skeleton_skull', 'zombie_head', 'player_head', 'piglin_head', 'dragon_head'].includes(c.s.id));
      const fxs = cells.filter((c) => c.s.id === 'diamond' || c.s.id === 'glowstone_dust');
      if (gp.length !== 1 || !dy.length || gp.length + dy.length + shape.length + fxs.length !== cells.length || shape.length > 1) return null;
      const names: string[] = [];
      if (shape[0]) names.push({ fire_charge: 'Large Ball', gold_nugget: 'Star-shaped', feather: 'Burst' }[shape[0].s.id] || 'Creeper-shaped'); else names.push('Small Ball');
      if (fxs.some((c) => c.s.id === 'diamond')) names.push('Trail');
      if (fxs.some((c) => c.s.id === 'glowstone_dust')) names.push('Twinkle');
      const out = mk('firework_star', 1, { col: mixColors(undefined, dy.map((d) => dyeColorOf(d.s.id)!)), fx: names.join(', ') });
      return { out, use: all };
    }
    case 'firework_star_fade': {
      const st = cells.filter((c) => c.s.id === 'firework_star'), dy = cells.filter((c) => c.s.id.endsWith('_dye'));
      if (st.length !== 1 || !dy.length || st.length + dy.length !== cells.length) return null;
      const out = clone(st[0].s)!; out.n = 1; out.fade = mixColors(undefined, dy.map((d) => dyeColorOf(d.s.id)!));
      return { out, use: all };
    }
  }
  return null;
}

export const CRAFT_REMAINDER: Record<string, string> = { milk_bucket: 'bucket', honey_bottle: 'glass_bottle', water_bucket: 'bucket', lava_bucket: 'bucket' };

// ---------------- smithing ----------------
const TRIM_MATS: Record<string, string> = { iron_ingot: 'iron', copper_ingot: 'copper', gold_ingot: 'gold', lapis_lazuli: 'lapis', emerald: 'emerald', diamond: 'diamond', netherite_ingot: 'netherite', redstone: 'redstone', amethyst_shard: 'amethyst', quartz: 'quartz', resin_brick: 'resin' };
export function smithCompute(tp: Stack | null, base: Stack | null, add: Stack | null): Stack | null {
  if (!tp || !base || !add) return null;
  for (const r of SMITH) {
    if (!matches(r.tp, tp.id) || !matches(r.b, base.id) || !matches(r.a, add.id)) continue;
    const out = clone(base)!; out.n = 1;
    if (r.t === 'smt') { out.id = r.r.id; return out; }
    const mat = TRIM_MATS[add.id] || add.id;
    if (out.tr && out.tr.pat === r.pat && out.tr.mat === mat) return null;
    out.tr = { pat: r.pat, mat };
    return out;
  }
  return null;
}

// ---------------- enchanting ----------------
export function mulberry(seed: number) {
  let a = seed >>> 0;
  return () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
const compat = (a: any, b: any) => a.id !== b.id && !a.ex.includes(b.id) && !b.ex.includes(a.id);
export type EnchOpt = { cost: number; ench: [string, number][]; hint: string };
export function canTable(s: Stack | null) {
  if (!s || hasEnchants(s)) return false;
  if (s.id === 'book') return true;
  return ENCH.some((e) => e.table && e.pr.includes(s.id));
}
function pickEnch(rng: () => number, s: Stack, power: number): [string, number][] {
  const ab = enchantability(s.id);
  const rnd = (n: number) => Math.floor(rng() * n);
  let level = power + 1 + rnd(Math.floor(ab / 4) + 1) + rnd(Math.floor(ab / 4) + 1);
  const bonus = (rng() + rng() - 1) * 0.15;
  level = Math.max(1, Math.round(level * (1 + bonus)));
  const isBook = s.id === 'book';
  let avail: { e: any; lv: number }[] = [];
  for (const e of ENCH) {
    if (!e.table || (!isBook && !e.pr.includes(s.id))) continue;
    for (let lv = e.max; lv >= 1; lv--) {
      if (level >= e.min[0] + e.min[1] * (lv - 1) && level <= e.mx[0] + e.mx[1] * (lv - 1)) { avail.push({ e, lv }); break; }
    }
  }
  if (!avail.length) return [];
  const weighted = (list: typeof avail) => { let t = list.reduce((a, b) => a + b.e.w, 0); let r = rng() * t; for (const x of list) { r -= x.e.w; if (r < 0) return x; } return list[0]; };
  const chosen = [weighted(avail)];
  let lvl = level;
  while (rnd(50) <= lvl) {
    const last = chosen[chosen.length - 1];
    avail = avail.filter((x) => compat(x.e, last.e));
    if (!avail.length) break;
    chosen.push(weighted(avail));
    lvl = Math.floor(lvl / 2);
  }
  let res = chosen.map((c) => [c.e.id, c.lv] as [string, number]);
  if (isBook && res.length > 1) res.splice(rnd(res.length), 1);
  return res;
}
export function enchOptions(s: Stack | null, shelves: number, seed: number): EnchOpt[] | null {
  if (!canTable(s)) return null;
  const rng = mulberry(seed);
  const b = Math.min(15, shelves);
  const base = 1 + Math.floor(rng() * 8) + (b >> 1) + Math.floor(rng() * (b + 1));
  const costs = [Math.max(Math.floor(base / 3), 1), Math.floor((base * 2) / 3) + 1, Math.max(base, b * 2)];
  return costs.map((c, j) => {
    if (c < j + 1) return { cost: 0, ench: [], hint: '' };
    const ench = pickEnch(mulberry(seed + j), s!, c);
    const first = ench[0];
    return { cost: c, ench, hint: first ? `${ENCH_BY[first[0]].n}${ENCH_BY[first[0]].max > 1 ? ' ' + ['', 'I', 'II', 'III', 'IV', 'V'][first[1]] : ''} ...?` : '' };
  });
}
export function applyEnch(s: Stack, ench: [string, number][]): Stack {
  const out = clone(s)!;
  if (out.id === 'book') out.id = 'enchanted_book';
  out.e = Object.fromEntries(ench);
  return out;
}

// ---------------- anvil ----------------
const REPAIR: [RegExp, (id: string) => boolean][] = [
  [/^wooden_/, (m) => m.endsWith('_planks')],
  [/^stone_/, (m) => ['cobblestone', 'cobbled_deepslate', 'blackstone'].includes(m)],
  [/^(iron|chainmail)_/, (m) => m === 'iron_ingot'],
  [/^golden_/, (m) => m === 'gold_ingot'],
  [/^diamond_/, (m) => m === 'diamond'],
  [/^netherite_/, (m) => m === 'netherite_ingot'],
  [/^copper_/, (m) => m === 'copper_ingot'],
  [/^leather_/, (m) => m === 'leather'],
  [/^turtle_helmet$/, (m) => m === 'turtle_scute'],
  [/^elytra$/, (m) => m === 'phantom_membrane'],
  [/^shield$/, (m) => m.endsWith('_planks')],
  [/^mace$/, (m) => m === 'breeze_rod'],
  [/^wolf_armor$/, (m) => m === 'armadillo_scute'],
];
export const repairMat = (id: string, mat: string) => REPAIR.some(([re, f]) => re.test(id) && f(mat));
export type AnvilRes = { out: Stack; cost: number; useRight: number; tooExpensive: boolean };
export function anvilCompute(left: Stack | null, right: Stack | null, name: string): AnvilRes | null {
  if (!left) return null;
  const out = clone(left)!; out.n = 1;
  let cost = 0, useRight = 0, changed = false, enchCost = 0;
  const tax = (left.rc || 0) + (right?.rc || 0);
  const md = maxDur(left.id);
  if (right) {
    const rBook = right.id === 'enchanted_book';
    if (md && (out.d || 0) > 0 && repairMat(left.id, right.id)) {
      let dmg = out.d!; const step = Math.floor(md / 4); let n = 0;
      while (dmg > 0 && n < right.n) { dmg = Math.max(0, dmg - step); n++; cost++; }
      out.d = dmg; if (!dmg) delete out.d; useRight = n; changed = n > 0;
    } else {
      const sameItem = left.id === right.id;
      if (!sameItem && !(rBook && true)) return null;
      if (!sameItem && !rBook) return null;
      if (md && sameItem) {
        const rem = md - (left.d || 0) + md - (right.d || 0) + Math.floor(md * 0.12);
        const nd = md - Math.min(md, rem);
        if (nd !== (left.d || 0)) { changed = true; cost += 2; }
        out.d = nd; if (!nd) delete out.d;
      }
      if (right.e) {
        const e: Record<string, number> = { ...(out.e || {}) };
        let any = false;
        for (const [id, lv] of Object.entries(right.e)) {
          const en = ENCH_BY[id]; if (!en) continue;
          const ok = left.id === 'enchanted_book' || en.sup.includes(left.id);
          const conflict = Object.keys(e).some((k) => k !== id && ENCH_BY[k] && !compat(en, ENCH_BY[k]));
          if (!ok) continue;
          if (conflict) { cost += 1; continue; }
          const cur = e[id] || 0;
          let nl = cur === lv ? lv + 1 : Math.max(cur, lv);
          if (nl > en.max) nl = en.max;
          if (nl === cur) continue;
          e[id] = nl; any = true;
          const base = rBook ? Math.max(1, Math.floor(en.an / 2)) : en.an;
          enchCost += base * nl;
        }
        if (any) { out.e = e; changed = true; cost += enchCost; }
      }
      if (!changed) return null;
      useRight = right.n > 1 && !sameItem ? 1 : 1;
    }
  }
  const nm = name.trim();
  if (nm && nm !== displayName(left)) { out.nm = nm; cost += 1; changed = true; }
  else if (!nm && left.nm && !right) { delete out.nm; cost += 1; changed = true; }
  if (!changed) return null;
  if (right && cost > 0) out.rc = Math.max(left.rc || 0, right.rc || 0) * 2 + 1;
  cost += tax;
  return { out, cost: Math.max(1, cost), useRight, tooExpensive: cost >= 40 };
}

// ---------------- grindstone ----------------
export function grindCompute(a: Stack | null, b: Stack | null): { out: Stack; xp: number } | null {
  if (!a && !b) return null;
  const strip = (s: Stack) => {
    const o = clone(s)!; o.n = 1; delete o.rc;
    let xp = 0;
    if (o.e) { const keep: Record<string, number> = {}; for (const [id, lv] of Object.entries(o.e)) { const en = ENCH_BY[id]; if (en?.curse) keep[id] = lv; else if (en) xp += en.min[0] + en.min[1] * (lv - 1); } if (Object.keys(keep).length) o.e = keep; else delete o.e; }
    if (o.id === 'enchanted_book' && !o.e) o.id = 'book';
    return { o, xp };
  };
  let out: Stack, xp = 0;
  if (a && b) {
    if (a.id !== b.id) return null;
    const md = maxDur(a.id);
    if (!md && a.id !== 'enchanted_book') return null;
    const sa = strip(a), sb = strip(b);
    out = sa.o; xp = sa.xp + sb.xp;
    if (md) { const rem = md - (a.d || 0) + md - (b.d || 0) + Math.floor(md * 0.05); out.d = md - Math.min(md, rem); if (!out.d) delete out.d; }
    if (sb.o.e) out.e = { ...(out.e || {}), ...sb.o.e };
  } else {
    const s = (a || b)!;
    if (!hasEnchants(s) && !s.nm) return null;
    const r = strip(s); out = r.o; xp = r.xp;
    if (!hasEnchants(s)) return null;
  }
  const rng = Math.ceil(xp / 2);
  return { out, xp: xp ? rng + Math.floor(Math.random() * (rng + 1)) : 0 };
}

// ---------------- loom / pattern ----------------
export function patternItem(pid: string): string | null {
  const f = Object.entries(PATTERN_ITEM).find(([, p]) => p === pid);
  if (!f) return null;
  const id = f[0] + '_banner_pattern';
  return ITEMS[id] ? id : null;
}
export function availablePatterns(item: Stack | null) {
  return PATTERNS.filter((p) => p.free || (item && patternItem(p.id) === item.id));
}

// ---------------- composter ----------------
export function compostChance(id: string): number {
  if (/^(cake|pumpkin_pie)$/.test(id)) return 100;
  if (/^(baked_potato|bread|cookie|hay_block|brown_mushroom_block|red_mushroom_block|mushroom_stem|nether_wart_block|warped_wart_block|flowering_azalea|flowering_azalea_leaves_x)$/.test(id)) return 85;
  if (/^(apple|azalea|beetroot|big_dripleaf|carrot|cocoa_beans|fern|lily_pad|melon|moss_block|brown_mushroom|red_mushroom|nether_wart|potato|poisonous_potato|pumpkin|carved_pumpkin|crimson_fungus|warped_fungus|crimson_roots|warped_roots|sea_pickle|shroomlight|spore_blossom|wheat|large_fern|tall_grass_x|dandelion|poppy|blue_orchid|allium|azure_bluet|.*_tulip|oxeye_daisy|cornflower|lily_of_the_valley|torchflower|open_eyeblossom|closed_eyeblossom|wither_rose|sunflower|lilac|rose_bush|peony|pitcher_plant|flowering_azalea_leaves|cherry_leaves_x|pink_petals|wildflowers|golden_dandelion)$/.test(id)) return 65;
  if (/^(cactus|dried_kelp_block|flowering_azalea_leaves|glow_lichen|melon_slice|nether_sprouts|sugar_cane|tall_grass|twisting_vines|vine|weeping_vines)$/.test(id)) return 50;
  if (/(_leaves$|_sapling$|_propagule$|_seeds$)/.test(id) || /^(dried_kelp|glow_berries|short_grass|hanging_roots|kelp|moss_carpet|pale_moss_carpet|pale_hanging_moss|seagrass|small_dripleaf|sweet_berries|bush|firefly_bush|leaf_litter|short_dry_grass|tall_dry_grass|cactus_flower|dead_bush_x|bamboo_x|wheat_seeds)$/.test(id)) return 30;
  return 0;
}

// ---------------- brewing ----------------
export function brewFor(bottle: Stack | null, reagent: Stack | null): Recipe | undefined {
  if (!bottle || !reagent) return undefined;
  return BREW.find((r) => r.ii === bottle.id && r.ip === (bottle.p || 'water') && matches(r.re, reagent.id));
}
export const isBrewIngredient = (id: string) => BREW.some((r) => matches(r.re, id));
export const isBottle = (s: Stack) => ['potion', 'splash_potion', 'lingering_potion'].includes(s.id);
export { same };
