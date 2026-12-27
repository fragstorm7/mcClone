import { memo, useEffect, useMemo, useState } from 'react';
import { ENCH, ITEM_LIST, POTION_IDS, POTION_ITEMS, Stack, displayName, mk } from '../lib/data';
import { STATION_IDS, act, catalogPick, setHover, getHover, openViewer, useGame, voidCursor, game } from '../lib/store';
import { StackView } from './ui';

type Entry = { s: Stack; name: string };
const TABS: [string, string][] = [['stations', '🛠 Stations'], ['building', 'Building'], ['colored', 'Colored'], ['natural', 'Natural'], ['functional', 'Functional'], ['redstone', 'Redstone'], ['tools', 'Tools'], ['combat', 'Combat'], ['food', 'Food'], ['ingredients', 'Ingredients'], ['eggs', 'Spawn Eggs'], ['operator', 'Operator'], ['potions', 'Potions'], ['books', 'Ench. Books']];

let cache: Record<string, Entry[]> | null = null;
function build() {
  if (cache) return cache;
  const c: Record<string, Entry[]> = {};
  const add = (cat: string, s: Stack) => (c[cat] ||= []).push({ s, name: displayName(s).toLowerCase() });
  for (const id of STATION_IDS) add('stations', mk(id));
  for (const it of ITEM_LIST) {
    if (POTION_ITEMS.includes(it.id)) continue;
    if (it.id === 'filled_map') add(it.c, mk(it.id, 1, { z: 0 }));
    else add(it.c, mk(it.id));
  }
  for (const t of POTION_ITEMS) for (const p of POTION_IDS) add('potions', mk(t, 1, { p }));
  for (const e of ENCH) for (let lv = 1; lv <= e.max; lv++) add('books', mk('enchanted_book', 1, { e: { [e.id]: lv } }));
  cache = c;
  return c;
}

function HeldTools() {
  useGame();
  if (!game.cursor) return <span />;
  return <button className="mc-btn" onClick={() => act(voidCursor)}>Delete held ({game.cursor.n}× {game.cursor.id.replace(/_/g, ' ')})</button>;
}
export const Catalog = memo(function Catalog() {
  const [tab, setTab] = useState('stations');
  const [q, setQ] = useState('');
  const [rm, setRm] = useState(false);
  const [lim, setLim] = useState(400);
  const data = useMemo(build, []);
  const list = useMemo(() => {
    const qq = q.trim().toLowerCase();
    if (!qq) return data[tab] || [];
    const out: { e: Entry; sc: number }[] = [];
    for (const k of Object.keys(data)) {
      if (k === 'stations') continue;
      for (const e of data[k]) {
        let sc = -1;
        if (e.name === qq) sc = 0; else if (e.name.startsWith(qq)) sc = 1; else if (e.name.includes(' ' + qq)) sc = 2; else if (e.name.includes(qq) || e.s.id.includes(qq.replace(/ /g, '_'))) sc = 3;
        if (sc >= 0) out.push({ e, sc });
      }
    }
    return out.sort((a, b) => a.sc - b.sc || a.e.name.length - b.e.name.length).map((x) => x.e);
  }, [q, tab, data]);
  const shown = list.slice(0, lim);
  useEffect(() => { const h = getHover(); if (h.stack && !list.slice(0, lim).some((e) => e.s.id === h.stack!.id)) setHover(null); }, [q, tab, lim, list]);
  return (
    <div className="mc-panel flex flex-col h-full min-h-0">
      <div className="flex items-center justify-between mb-2">
        <h3 className="text-[#3f3f3f] text-lg leading-none">Item Catalog <span className="text-xs text-[#666]">({list.length})</span></h3>
        <label className="text-xs flex items-center gap-1 text-[#333] cursor-pointer select-none"><input type="checkbox" checked={rm} onChange={(e) => setRm(e.target.checked)} />click = recipes</label>
      </div>
      <input value={q} onChange={(e) => { setQ(e.target.value); setLim(400); }} placeholder="Search all items…" className="px-2 py-1 mb-2 bg-black text-white border-2 border-[#555] outline-none" />
      <div className="flex flex-wrap gap-1 mb-2">
        {TABS.map(([id, label]) => (
          <button key={id} onClick={() => { setTab(id); setQ(''); setLim(400); }} className={`text-[11px] px-1.5 py-0.5 border-2 ${tab === id && !q ? 'bg-[#a8a8ff] border-white' : 'bg-[#c6c6c6] border-[#555] hover:bg-[#e6e6e6]'}`}>{label} <span className="opacity-60">{data[id]?.length}</span></button>
        ))}
      </div>
      <div className="overflow-y-auto min-h-0 flex-1 bg-[#8b8b8b] p-[2px]" onContextMenu={(e) => e.preventDefault()} onMouseEnter={() => { const a = document.activeElement as HTMLElement; if (a && a.tagName === 'INPUT' && (a as HTMLInputElement).type !== 'checkbox') a.blur(); }}>
        <div className="flex flex-wrap content-start">
          {shown.map((e, i) => (
            <div key={i} className="mc-slot" style={{ width: 40, height: 40 }}
              onMouseDown={(ev) => { ev.preventDefault(); if (rm) { openViewer(e.s.id, 'make'); return; } act(() => catalogPick(e.s, ev.button === 2 ? 2 : 0, ev.shiftKey)); }}
              onMouseEnter={() => setHover(e.s)} onMouseMove={() => { if (getHover().stack !== e.s) setHover(e.s); }} onMouseLeave={() => setHover(null)}>
              <StackView s={e.s} size={32} showCount={false} />
            </div>
          ))}
        </div>
        {list.length > lim && <button className="mc-btn m-2" onClick={() => setLim(lim + 600)}>Show more ({list.length - lim})</button>}
      </div>
      <div className="flex items-center justify-between mt-2 text-[11px] text-[#444]">
        <span>Click: stack · Right-click: 1 · Shift: to inventory · Hover + <b>R</b> recipes / <b>U</b> uses</span>
        <HeldTools />
      </div>
    </div>
  );
});
