import { ReactNode, useEffect, useMemo, useState } from 'react';
import { RECIPES, Ing, Recipe, expandIng, ITEMS, itemName, mk, Stack, potName } from '../lib/data';
import { closeViewer, openViewer, setHover, useViewer, viewerBack } from '../lib/store';
import { ItemIcon } from './ui';

const MAKE = new Map<string, Recipe[]>(), USE = new Map<string, Recipe[]>();
const put = (m: Map<string, Recipe[]>, id: string, r: Recipe) => { const a = m.get(id); if (!a) m.set(id, [r]); else if (a[a.length - 1] !== r) a.push(r); };
const SPECIAL_IN: Record<string, string[]> = {
  bookcloning: ['written_book', 'writable_book'], firework_rocket: ['paper', 'gunpowder', 'firework_star'], firework_star: ['gunpowder', 'fire_charge', 'gold_nugget', 'feather', 'diamond', 'glowstone_dust', 'creeper_head', 'skeleton_skull'],
  firework_star_fade: ['firework_star'], mapextending: ['filled_map', 'paper'], repairitem: [], shielddecoration: ['shield'],
};
for (const r of RECIPES) {
  const outs: string[] = r.t === 'brew' ? [r.oi] : r.r ? [r.r.id] : [];
  let ins: string[] = [];
  switch (r.t) {
    case 'sh': ins = r.p.flat().flatMap(expandIng); break;
    case 'sl': ins = r.i.flatMap(expandIng); break;
    case 'tr': ins = [...expandIng(r.i), ...expandIng(r.m)]; break;
    case 'smelt': case 'blast': case 'smoke': case 'camp': case 'cut': ins = expandIng(r.i); break;
    case 'smt': case 'trim': ins = [...expandIng(r.tp), ...expandIng(r.b), ...expandIng(r.a)]; break;
    case 'brew': ins = [r.ii, ...expandIng(r.re)]; break;
    case 'pot': ins = expandIng(r.i); break;
    case 'dye': ins = [...expandIng(r.tg), ...Object.keys(ITEMS).filter((x) => x.endsWith('_dye'))]; break;
    case 'imbue': ins = [...expandIng(r.m), ...expandIng(r.s)]; break;
    case 'banner': ins = [r.b]; break;
    case 'sp': ins = SPECIAL_IN[r.k] || []; break;
  }
  for (const o of new Set(outs)) put(MAKE, o, r);
  for (const i of new Set(ins)) put(USE, i, r);
}

function useTick(ms: number) { const [t, setT] = useState(0); useEffect(() => { const i = setInterval(() => setT((x) => x + 1), ms); return () => clearInterval(i); }, [ms]); return t; }

function IngSlot({ ing, tick, stack, count }: { ing?: Ing; tick: number; stack?: Stack; count?: number }) {
  let s: Stack | null = stack || null;
  let label = '';
  if (!s && ing) {
    const ids = expandIng(ing);
    if (ids.length) { s = mk(ids[tick % ids.length]); if (ids.length > 1) label = `Any of ${ids.length}`; }
  }
  return (
    <div className="mc-slot cursor-pointer" style={{ width: 40, height: 40 }}
      onClick={() => s && openViewer(s.id, 'make', true)}
      onMouseEnter={() => s && setHover(s, undefined)} onMouseLeave={() => setHover(null)}
      title={label}>
      {s && <ItemIcon s={s} size={32} />}
      {count && count > 1 && <span className="mc-count">{count}</span>}
      {label && <span className="absolute -bottom-0 right-0 text-[9px] text-[#ffe14d] leading-none">∗</span>}
    </div>
  );
}
const Arr = () => <div className="text-2xl text-[#555] px-1 select-none">➜</div>;
const Pl = () => <div className="text-xl text-[#555] px-0.5">+</div>;
const Note = ({ children }: { children: ReactNode }) => <div className="text-xs text-[#444] ml-2">{children}</div>;
const STATION: Record<string, string> = { smelt: 'furnace', blast: 'blast_furnace', smoke: 'smoker', camp: 'campfire', cut: 'stonecutter', smt: 'smithing_table', trim: 'smithing_table', brew: 'brewing_stand', sh: 'crafting_table', sl: 'crafting_table' };

function Card({ r, tick }: { r: Recipe; tick: number }) {
  const station = STATION[r.t] || 'crafting_table';
  let body: ReactNode = null;
  const out = r.r ? <IngSlot ing={r.r.id} tick={0} count={r.r.n} /> : null;
  switch (r.t) {
    case 'sh': body = <><div className="grid grid-cols-3">{Array.from({ length: 9 }, (_, i) => { const y = Math.floor(i / 3), x = i % 3; return <IngSlot key={i} ing={r.p[y]?.[x]} tick={tick} />; })}</div><Arr />{out}</>; break;
    case 'sl': body = <><div className="grid grid-cols-3">{Array.from({ length: Math.max(r.i.length > 4 ? 9 : 4, 0) }, (_, i) => <IngSlot key={i} ing={r.i[i]} tick={tick} />)}</div><Arr />{out}<Note>Shapeless</Note></>; break;
    case 'tr': body = <><IngSlot ing={r.i} tick={tick} /><Pl /><IngSlot ing={r.m} tick={tick} /><Arr />{out}<Note>Keeps item data</Note></>; break;
    case 'smelt': case 'blast': case 'smoke': case 'camp': body = <><IngSlot ing={r.i} tick={tick} /><Arr /><IngSlot ing={station} tick={0} /><Arr />{out}<Note>{(r.time / 20).toFixed(1)}s · {r.xp} XP</Note></>; break;
    case 'cut': body = <><IngSlot ing={r.i} tick={tick} /><Arr /><IngSlot ing="stonecutter" tick={0} /><Arr />{out}</>; break;
    case 'smt': body = <><IngSlot ing={r.tp} tick={tick} /><IngSlot ing={r.b} tick={tick} /><IngSlot ing={r.a} tick={tick} /><Arr />{out}<Note>Smithing table</Note></>; break;
    case 'trim': body = <><IngSlot ing={r.tp} tick={tick} /><IngSlot ing={r.b} tick={tick} /><IngSlot ing={r.a} tick={tick} /><Arr /><Note>Armor with “{r.pat}” trim</Note></>; break;
    case 'brew': body = <><IngSlot stack={mk(r.ii, 1, { p: r.ip })} tick={0} /><Pl /><IngSlot ing={r.re} tick={tick} /><Arr /><IngSlot stack={mk(r.oi, 1, { p: r.op })} tick={0} /><Note>{potName(r.oi, r.op)}</Note></>; break;
    case 'pot': body = <><div className="grid grid-cols-3">{[0, 1, 2, 3, 4, 5, 6, 7, 8].map((i) => <IngSlot key={i} ing={[1, 3, 5, 7].includes(i) ? r.i : null} tick={tick} />)}</div><Arr />{out}</>; break;
    case 'dye': body = <><IngSlot ing={r.tg} tick={0} /><Pl /><IngSlot ing="#dyes" tick={tick} /><Arr />{out}<Note>Dyed (colors mix)</Note></>; break;
    case 'imbue': body = <><IngSlot ing={r.m} tick={0} /><Pl /><IngSlot ing={r.s} tick={0} /><Arr />{out}<Note>8 arrows around a lingering potion</Note></>; break;
    case 'banner': body = <><IngSlot ing={r.b} tick={0} /><Pl /><IngSlot ing={r.b} tick={0} /><Arr />{out}<Note>Copy patterns</Note></>; break;
    default: body = <><IngSlot ing={SPECIAL_IN[r.k]?.[0]} tick={tick} /><Arr />{out}<Note>{{ repairitem: 'Combine two damaged identical tools', bookcloning: 'Clone a written book', firework_rocket: 'Paper + 1-3 gunpowder (+ stars)', firework_star: 'Gunpowder + dye (+ shape, trail, twinkle)', firework_star_fade: 'Star + dye', mapextending: 'Map surrounded by 8 paper', shielddecoration: 'Shield + banner' }[r.k as string] || r.k}</Note></>;
  }
  return (
    <div className="flex items-center gap-1 bg-[#b0b0b0] border-2 border-[#777] p-2 flex-wrap">
      <div className="mr-2 flex flex-col items-center"><ItemIcon s={{ id: station }} size={24} /></div>
      {body}
    </div>
  );
}

export function RecipeViewer() {
  const v = useViewer();
  const tick = useTick(1100);
  const cur = v[v.length - 1];
  const [lim, setLim] = useState(40);
  useEffect(() => setLim(40), [cur?.id, cur?.mode]);
  const list = useMemo(() => (cur ? (cur.mode === 'make' ? MAKE : USE).get(cur.id) || [] : []), [cur]);
  if (!cur) return null;
  return (
    <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4" onMouseDown={(e) => { if (e.target === e.currentTarget) closeViewer(); }}>
      <div className="mc-panel w-full max-w-3xl max-h-[88vh] flex flex-col">
        <div className="flex items-center gap-3 mb-2">
          {v.length > 1 && <button className="mc-btn" onClick={viewerBack}>◀ Back</button>}
          <ItemIcon s={mk(cur.id)} size={32} />
          <h2 className="text-xl text-[#222] flex-1">{itemName(cur.id)}</h2>
          <button className={`mc-btn ${cur.mode === 'make' ? 'on' : ''}`} onClick={() => openViewer(cur.id, 'make', true)}>How to get ({(MAKE.get(cur.id) || []).length})</button>
          <button className={`mc-btn ${cur.mode === 'use' ? 'on' : ''}`} onClick={() => openViewer(cur.id, 'use', true)}>Uses ({(USE.get(cur.id) || []).length})</button>
          <button className="mc-btn" onClick={closeViewer}>✕</button>
        </div>
        <div className="overflow-y-auto flex flex-col gap-2 pr-1">
          {list.slice(0, lim).map((r, i) => <Card key={r.id + i} r={r} tick={tick} />)}
          {list.length > lim && <button className="mc-btn" onClick={() => setLim(lim + 60)}>Show more ({list.length - lim})</button>}
          {!list.length && <div className="text-[#333] p-6 text-center">{cur.mode === 'make' ? 'No crafting, smelting or brewing recipe — this item is found in the world, dropped by mobs or obtained in survival (use the catalog in creative).' : 'This item is not used in any recipe.'}</div>}
        </div>
        <div className="text-xs text-[#555] mt-2">Click any ingredient to see its recipes · Ingredients marked ∗ cycle through every valid item (tags).</div>
      </div>
    </div>
  );
}
