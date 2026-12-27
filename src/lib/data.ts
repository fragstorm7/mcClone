import raw from '../data/game.json';
import atlasUrl from '../assets/atlas.png';

export type Stack = {
  id: string;
  n: number;
  d?: number; // damage
  e?: Record<string, number>; // enchantments
  p?: string; // potion id
  col?: number; // dye / potion / firework colour override
  nm?: string; // custom name
  tr?: { pat: string; mat: string }; // armor trim
  rc?: number; // anvil repair cost penalty
  bp?: { p: string; c: string }[]; // banner patterns
  box?: (Stack | null)[]; // shulker contents
  sh?: string[]; // pot sherds
  z?: number; // map zoom
  lk?: boolean; // locked map
  fw?: number; // firework flight
  fx?: string; // firework star shape
  fade?: number; // firework fade colour
  gen?: number;
};
export type Stats = {
  hd?: number; br?: number; lt?: number; gr?: number; tl?: string; hr?: string;
  ad?: number; asp?: number; ms?: number; ml?: number; ar?: number; at?: number; kb?: number;
  en?: number; fd?: number; fs?: number; dur?: number; tier?: string; arm?: number; animal?: number; rng?: number;
};
export type Item = { id: string; n: string; s: number; c: string; i?: number; m?: number; d?: number; o?: number; ob?: number; rt?: string; dt?: number; st: Stats };
export type Ing = string | string[] | null;
export type Recipe = any;
export type FaceData = [number, number, number, number, number];
export type ElementData = [number, number, number, number, number, number, FaceData | null, FaceData | null, FaceData | null];
export type TipLine = { t: string; c?: string; v?: string };

export const COLS: number = (raw as any).cols;
export const ROWS: number = (raw as any).rows;
export const CELL: number = (raw as any).cell;
export const ATLAS = atlasUrl;
export const MODELS: ElementData[][] = (raw as any).models;
export const ITEMS: Record<string, Item> = {};
for (const it of (raw as any).items as Item[]) ITEMS[it.id] = it;
export const ITEM_LIST: Item[] = (raw as any).items;
export const RECIPES: Recipe[] = (raw as any).recipes;
export const ENCH: any[] = (raw as any).ench;
export const ENCH_BY: Record<string, any> = Object.fromEntries(ENCH.map((e) => [e.id, e]));
export const PATTERNS: { id: string; n: string; free: boolean }[] = (raw as any).patterns;
export const PATTERN_ITEM: Record<string, string> = (raw as any).patternItem;
export const FX: Record<string, string> = (raw as any).fx;
export const POT_NAMES: Record<string, Record<string, string>> = (raw as any).potNames;
export const TRIM_NAMES: Record<string, string> = (raw as any).trimNames;
export const DYE_COLS: Record<string, string> = (raw as any).dyeCols;
export const COLORS = Object.keys(DYE_COLS);
export const TAGS: Record<string, Set<string>> = {};
for (const [k, v] of Object.entries((raw as any).tags as Record<string, string[]>)) TAGS[k] = new Set(v);

export function tagList(name: string): string[] { return [...(TAGS[name] || [])]; }
export function matches(ing: Ing | undefined, id: string): boolean {
  if (!ing) return false;
  if (Array.isArray(ing)) return ing.some((x) => matches(x, id));
  if (ing[0] === '#') return !!TAGS[ing.slice(1)]?.has(id);
  return ing === id;
}
export function expandIng(ing: Ing): string[] {
  if (!ing) return [];
  if (Array.isArray(ing)) return [...new Set(ing.flatMap(expandIng))];
  if (ing[0] === '#') return tagList(ing.slice(1));
  return [ing];
}

export const roman = (n: number) => ['', 'I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X'][n] || String(n);
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

// ---------- potions ----------
type PB = { c: number; fx: string; d: number; l?: number; s?: number; sa?: number; inst?: boolean; extra?: string };
const PBASE: Record<string, PB> = {
  night_vision: { c: 0x1f1fa1, fx: 'night_vision', d: 180, l: 480 },
  invisibility: { c: 0x7f8392, fx: 'invisibility', d: 180, l: 480 },
  leaping: { c: 0x22ff4c, fx: 'jump_boost', d: 180, l: 480, s: 90 },
  fire_resistance: { c: 0xe49a3a, fx: 'fire_resistance', d: 180, l: 480 },
  swiftness: { c: 0x7cafc6, fx: 'speed', d: 180, l: 480, s: 90 },
  slowness: { c: 0x5a6c81, fx: 'slowness', d: 90, l: 240, s: 20, sa: 3 },
  turtle_master: { c: 0x8b8fc5, fx: 'slowness', d: 20, l: 40, s: 20, sa: 3, extra: 'resistance' },
  water_breathing: { c: 0x2e5299, fx: 'water_breathing', d: 180, l: 480 },
  healing: { c: 0xf82423, fx: 'instant_health', d: 0, inst: true },
  harming: { c: 0xa9656a, fx: 'instant_damage', d: 0, inst: true },
  poison: { c: 0x87a363, fx: 'poison', d: 45, l: 90, s: 21 },
  regeneration: { c: 0xcd5cab, fx: 'regeneration', d: 45, l: 90, s: 22 },
  strength: { c: 0xffc700, fx: 'strength', d: 180, l: 480, s: 90 },
  weakness: { c: 0x484d48, fx: 'weakness', d: 90, l: 240 },
  luck: { c: 0x59c106, fx: 'luck', d: 300 },
  slow_falling: { c: 0xf3cfb9, fx: 'slow_falling', d: 90, l: 240 },
  wind_charged: { c: 0xbdc9ff, fx: 'wind_charged', d: 180 },
  weaving: { c: 0x78695a, fx: 'weaving', d: 180 },
  oozing: { c: 0x99ffa3, fx: 'oozing', d: 180 },
  infestation: { c: 0x8c9b8b, fx: 'infested', d: 180 },
  freezing: { c: 0x8fd3ff, fx: 'slowness', d: 90, l: 240 },
};
const WATER = 0x385dc6;
export function potionBase(p: string) { return p.replace(/^(long_|strong_)/, ''); }
export function potionColor(p?: string) { const b = PBASE[potionBase(p || 'water')]; return b ? b.c : WATER; }
export function potionEffects(p: string): string[] {
  const base = potionBase(p), b = PBASE[base];
  if (!b) return [];
  const long = p.startsWith('long_'), strong = p.startsWith('strong_');
  const sec = long ? b.l ?? b.d : strong ? b.s ?? b.d : b.d;
  const lv = b.sa !== undefined ? b.sa + 1 : strong ? 2 : 1;
  const t = b.inst ? '' : ` (${Math.floor(sec / 60)}:${String(Math.round(sec % 60)).padStart(2, '0')})`;
  const lines = [`${FX[b.fx] || b.fx}${lv > 1 ? ' ' + roman(lv) : ''}${t}`];
  if (b.extra) lines.push(`${FX[b.extra] || b.extra} III${t}`);
  return lines;
}
export const POTION_IDS: string[] = (() => {
  const s = new Set<string>(['water', 'mundane', 'thick', 'awkward']);
  for (const r of RECIPES) if (r.t === 'brew') { s.add(r.ip); s.add(r.op); }
  return [...s];
})();
export const POTION_ITEMS = ['potion', 'splash_potion', 'lingering_potion', 'tipped_arrow'];
export function potName(type: string, p: string) {
  const nm = POT_NAMES[p]?.[type];
  if (nm) return nm;
  const base = type === 'tipped_arrow' ? 'Arrow of ' : type === 'potion' ? 'Potion of ' : type === 'splash_potion' ? 'Splash Potion of ' : 'Lingering Potion of ';
  return base + p.replace(/_/g, ' ');
}

// ---------- stacks ----------
export const itemName = (id: string) => ITEMS[id]?.n || id;
export function maxStack(s: Stack) { const it = ITEMS[s.id]; return it ? it.s : 64; }
export function maxDur(id: string) { return ITEMS[id]?.d || 0; }
export function mk(id: string, n = 1, extra: Partial<Stack> = {}): Stack {
  const s: Stack = { id, n, ...extra };
  if (POTION_ITEMS.includes(id) && !s.p) s.p = 'water';
  return s;
}
export function stackKey(s: Stack) {
  const { n, ...rest } = s;
  void n;
  return Object.keys(rest).length === 1 ? s.id : JSON.stringify(rest);
}
export const same = (a: Stack | null, b: Stack | null) => !!a && !!b && stackKey(a) === stackKey(b);
export const clone = (s: Stack | null): Stack | null => (s ? JSON.parse(JSON.stringify(s)) : null);
export function displayName(s: Stack): string {
  if (s.nm) return s.nm;
  if (POTION_ITEMS.includes(s.id)) return potName(s.id, s.p || 'water');
  return itemName(s.id);
}
export function hasEnchants(s: Stack) { return !!s.e && Object.keys(s.e).length > 0; }
export function statLines(st: Stats | undefined, it?: Item): TipLine[] {
  const L: TipLine[] = [];
  if (!st) return L;
  const add = (t: string, v: string) => L.push({ t: t + ': ', c: '#9d9d9d', v });
  if (st.ad !== undefined) add('Attack Damage', String(st.ad));
  if (st.asp !== undefined) add('Attack Speed', String(st.asp));
  if (st.ar !== undefined) add(st.animal ? 'Armor (pet)' : 'Armor', String(st.ar));
  if (st.at !== undefined && (st.ar !== undefined)) add('Armor Toughness', String(st.at));
  if (st.kb !== undefined) add('Knockback Resistance', Math.round(st.kb * 100) + '%');
  if (st.ms !== undefined) add('Mining Speed', String(st.ms));
  if (st.ml !== undefined) add('Mining Level', ['Wood', 'Stone', 'Iron', 'Diamond', 'Netherite'][st.ml] || String(st.ml));
  if (st.hd !== undefined) add('Hardness', String(st.hd));
  if (st.br !== undefined) add('Blast Resistance', String(st.br));
  if (st.tl) add('Preferred Tool', cap(st.tl) + (st.hr ? ` (${cap(st.hr)} or better)` : ''));
  else if (st.hr) add('Harvest Tier', cap(st.hr));
  if (st.lt !== undefined) add('Light Level', String(st.lt));
  if (st.gr) L.push({ t: 'Falls with gravity', c: '#9d9d9d' });
  if (st.fd !== undefined) add('Hunger', `${st.fd} · Saturation ${st.fs}`);
  if (st.en) add('Enchantability', String(st.en));
  if (st.rng) L.push({ t: 'Ranged weapon', c: '#9d9d9d' });
  if (it?.d) add('Max Durability', String(it.d));
  if (it && it.s > 1) add('Stack Size', String(it.s));
  return L;
}
export function tooltipLines(s: Stack): TipLine[] {
  const L: TipLine[] = [];
  const it = ITEMS[s.id];
  const rare = hasEnchants(s) || s.id === 'enchanted_golden_apple' || s.id === 'nether_star' || s.id === 'elytra';
  L.push({ t: displayName(s), c: s.nm ? '#ffff55' : rare ? '#ff55ff' : s.id === 'golden_apple' || s.id === 'enchanted_book' || s.id.endsWith('_music_disc') ? '#ffff55' : '#ffffff' });
  if (POTION_ITEMS.includes(s.id)) {
    const fx = potionEffects(s.p || 'water');
    if (!fx.length) L.push({ t: 'No Effects', c: '#aaaaaa' });
    fx.forEach((f) => L.push({ t: f, c: s.p === 'harming' || s.p?.endsWith('harming') || s.p?.includes('poison') || s.p?.includes('slowness') || s.p?.includes('weakness') ? '#ff5555' : '#5555ff' }));
  }
  if (s.e) for (const [id, lv] of Object.entries(s.e)) { const en = ENCH_BY[id]; L.push({ t: (en?.n || id) + (en && en.max === 1 ? '' : ' ' + roman(lv)), c: en?.curse ? '#ff5555' : '#aaaaaa' }); }
  if (s.tr) { L.push({ t: 'Upgrade:', c: '#aaaaaa' }); L.push({ t: ' ' + (TRIM_NAMES[s.tr.pat] || s.tr.pat), c: '#6a9bd8' }); L.push({ t: ' ' + (TRIM_NAMES['m_' + s.tr.mat] || s.tr.mat) + ' Material', c: '#6a9bd8' }); }
  if (s.bp) s.bp.forEach((b) => L.push({ t: `${b.c.replace(/_/g, ' ').replace(/\b\w/g, (m) => m.toUpperCase())} ${PATTERNS.find((p) => p.id === b.p)?.n || b.p}`, c: '#aaaaaa' }));
  if (s.sh) s.sh.forEach((b) => L.push({ t: b ? itemName(b) : 'Brick', c: '#aaaaaa' }));
  if (s.z) L.push({ t: `Scaling at 1:${1 << s.z}`, c: '#aaaaaa' });
  if (s.lk) L.push({ t: 'Locked', c: '#aaaaaa' });
  if (s.fw) L.push({ t: `Flight Duration: ${s.fw}`, c: '#aaaaaa' });
  if (s.fx) L.push({ t: `Shape: ${s.fx}`, c: '#aaaaaa' });
  if (s.box) { const c = s.box.filter(Boolean) as Stack[]; c.slice(0, 5).forEach((b) => L.push({ t: `${displayName(b)} x${b.n}`, c: '#aaaaaa' })); if (c.length > 5) L.push({ t: `... and ${c.length - 5} more`, c: '#aaaaaa' }); }
  // in-game stats
  L.push(...statLines(it?.st, it));
  const md = maxDur(s.id);
  if (md && s.d) L.push({ t: `Durability: ${md - s.d} / ${md}`, c: '#ffffff' });
  if (it) L.push({ t: 'minecraft:' + s.id, c: '#555555' });
  return L;
}

export function enchantability(id: string): number {
  if (id === 'book') return 1;
  return ITEMS[id]?.st?.en || 0;
}
