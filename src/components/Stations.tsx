import { ReactNode } from 'react';
import burnImg from '../assets/gui/burn.png';
import litImg from '../assets/gui/lit.png';
import brewImg from '../assets/gui/brew.png';
import bubblesImg from '../assets/gui/bubbles.png';
import fuelImg from '../assets/gui/fuel.png';
import { Slot, SlotGrid, OutSlot, Btn, ItemIcon, Panel } from './ui';
import {
  Station, DEF, act, game, update, cutList, loomPatterns, cartoOp, doEnchant, cauldronUse, composterAdd, mapExplore, playerLevel, setSel, breakStation, setHover, say, openViewer,
} from '../lib/store';
import { displayName, mk, itemName } from '../lib/data';

const Arrow = ({ pct = 0, w = 48 }: { pct?: number; w?: number }) => (
  <div className="relative" style={{ width: w, height: (w * 16) / 24 }}>
    <img src={burnImg} className="absolute inset-0 w-full h-full" style={{ imageRendering: 'pixelated', filter: 'brightness(0.35) saturate(0)', opacity: 0.6 }} />
    <div className="absolute inset-0 overflow-hidden" style={{ width: `${Math.min(100, pct)}%` }}>
      <img src={burnImg} style={{ imageRendering: 'pixelated', width: w, height: (w * 16) / 24, maxWidth: 'none' }} />
    </div>
  </div>
);
const Flame = ({ pct }: { pct: number }) => (
  <div className="relative" style={{ width: 28, height: 28 }}>
    <img src={litImg} className="absolute inset-0 w-full h-full" style={{ imageRendering: 'pixelated', filter: 'brightness(0.3) saturate(0)', opacity: 0.6 }} />
    <div className="absolute left-0 right-0 bottom-0 overflow-hidden" style={{ height: `${pct}%` }}>
      <img src={litImg} className="absolute bottom-0 left-0" style={{ imageRendering: 'pixelated', width: 28, height: 28, maxWidth: 'none' }} />
    </div>
  </div>
);
const Plus = () => <div className="text-3xl text-[#555] px-1 select-none">+</div>;
const Row = ({ children, className = '' }: { children: ReactNode; className?: string }) => <div className={`flex items-center gap-3 flex-wrap ${className}`}>{children}</div>;

function Crafting({ t, w }: { t: number; w: number }) {
  return (
    <Row className="justify-center">
      <SlotGrid k={`${t}:grid`} cols={w} n={w * w} />
      <Arrow pct={100} />
      <OutSlot k={`${t}:out`} />
    </Row>
  );
}

function Furnace({ st, t }: { st: Station; t: number }) {
  const s = st.s; const burnPct = s.burnMax ? ((s.burn || 0) / s.burnMax) * 100 : 0; const prog = s.total ? ((s.prog || 0) / s.total) * 100 : 0;
  return (
    <Row className="justify-center gap-5">
      <div className="flex flex-col items-center gap-1">
        <Slot k={`${t}:in`} i={0} />
        <Flame pct={burnPct} />
        <Slot k={`${t}:fuel`} i={0} />
      </div>
      <Arrow pct={prog} />
      <OutSlot k={`${t}:out`} size={60} />
      <div className="text-sm text-[#404040] w-28">
        {(s.xp || 0) > 0 && <div>XP stored: {s.xp.toFixed(1)}</div>}
        <div>{burnPct > 0 ? 'Burning…' : 'Needs fuel'}</div>
      </div>
    </Row>
  );
}

function Campfire({ st, t }: { st: Station; t: number }) {
  return (
    <div>
      <Row className="justify-center">
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className="flex flex-col items-center gap-1">
            <Slot k={`${t}:in`} i={i} />
            <div className="w-10 h-2 bg-[#555]"><div className="h-2 bg-orange-500" style={{ width: `${Math.min(100, ((st.s.prog[i] || 0) / 600) * 100)}%` }} /></div>
          </div>
        ))}
      </Row>
      <div className="flex justify-center mt-3"><Btn onClick={() => act(() => { st.s.lit = !st.s.lit; })}>{st.s.lit ? 'Extinguish' : 'Light campfire'}</Btn></div>
      <p className="text-xs text-[#555] text-center mt-2">Cooks one item per slot (600 ticks). Cooked food replaces the raw item.</p>
    </div>
  );
}

function Brewing({ st, t }: { st: Station; t: number }) {
  const s = st.s; const pct = s.t ? ((400 - s.t) / 400) * 100 : 0;
  return (
    <Row className="justify-center gap-6">
      <div className="flex flex-col items-center gap-1">
        <Slot k={`${t}:fuel`} i={0} />
        <div className="w-[36px] h-[8px] bg-[#555]"><div className="h-full" style={{ width: `${((s.fuel || 0) / 20) * 100}%`, background: '#e8a22b' }} /></div>
        <img src={fuelImg} className="hidden" />
        <span className="text-[11px] text-[#444]">{s.fuel || 0}/20 fuel</span>
      </div>
      <div className="flex flex-col items-center gap-2">
        <Slot k={`${t}:ing`} i={0} />
        <div className="relative flex items-center gap-2">
          <div className="relative w-[18px] h-[56px] bg-[#555]">
            <div className="absolute bottom-0 left-0 right-0 bg-[#3aa1ff]" style={{ height: `${pct}%` }} />
            <img src={brewImg} className="hidden" />
          </div>
          <img src={bubblesImg} className="hidden" />
        </div>
        <div className="flex gap-2">
          {[0, 1, 2].map((i) => <Slot key={i} k={`${t}:bottle`} i={i} />)}
        </div>
      </div>
      <div className="text-sm text-[#404040] w-28">
        {s.t > 0 ? `Brewing… ${(s.t / 20).toFixed(1)}s` : 'Add bottles, an ingredient and blaze powder.'}
      </div>
    </Row>
  );
}

function Stonecutter({ st, t }: { st: Station; t: number }) {
  const list = cutList(st);
  return (
    <div className="flex flex-col gap-3">
      <Row className="justify-center">
        <Slot k={`${t}:in`} i={0} />
        <Arrow pct={100} w={40} />
        <OutSlot k={`${t}:out`} />
      </Row>
      <div className="grid gap-1 max-h-48 overflow-y-auto p-1 bg-[#8b8b8b]" style={{ gridTemplateColumns: 'repeat(auto-fill,40px)' }}>
        {list.map((r, i) => (
          <button key={i} onClick={() => act(() => setSel(st, 'sel', i))} onMouseEnter={() => setHover(mk(r.r.id, r.r.n))} onMouseLeave={() => setHover(null)}
            className={`w-10 h-10 flex items-center justify-center border-2 ${st.s.sel === i ? 'bg-[#a8a8ff] border-white' : 'bg-[#c6c6c6] border-[#555] hover:bg-[#e0e0e0]'}`}><ItemIcon s={{ id: r.r.id }} size={28} /></button>
        ))}
        {!list.length && <div className="col-span-full text-xs text-[#333] p-2">Put a block (stone, planks, copper, quartz, bricks…) in the input slot.</div>}
      </div>
    </div>
  );
}

function Smithing({ t }: { t: number }) {
  return (
    <div>
      <Row className="justify-center">
        <div className="flex flex-col items-center"><Slot k={`${t}:tp`} i={0} /><span className="text-[10px] text-[#444]">Template</span></div>
        <div className="flex flex-col items-center"><Slot k={`${t}:base`} i={0} /><span className="text-[10px] text-[#444]">Base</span></div>
        <div className="flex flex-col items-center"><Slot k={`${t}:add`} i={0} /><span className="text-[10px] text-[#444]">Material</span></div>
        <Arrow pct={100} w={40} />
        <OutSlot k={`${t}:out`} />
      </Row>
      <p className="text-xs text-[#555] mt-2 text-center">Netherite upgrade: template + diamond gear + netherite ingot. Armor trims: any trim template + armor + trim material.</p>
    </div>
  );
}

function Grindstone({ st, t }: { st: Station; t: number }) {
  return (
    <div>
      <Row className="justify-center">
        <div className="flex flex-col gap-1"><Slot k={`${t}:a`} i={0} /><Slot k={`${t}:b`} i={0} /></div>
        <Arrow pct={100} w={40} />
        <OutSlot k={`${t}:out`} />
      </Row>
      <p className="text-xs text-[#555] mt-2 text-center">Removes non-curse enchantments (gives XP) or merges two damaged items. {st.s.xp ? `Will give ${st.s.xp} XP.` : ''}</p>
    </div>
  );
}

function Enchanting({ st, t }: { st: Station; t: number }) {
  const opts = st.s.opts as { cost: number; ench: [string, number][]; hint: string }[] | null;
  const lap = st.slots.lapis[0]?.n || 0; const lvl = playerLevel();
  return (
    <div className="flex flex-col gap-3">
      <Row className="justify-center items-start gap-6">
        <div className="flex flex-col gap-1 items-center"><Slot k={`${t}:item`} i={0} /><Slot k={`${t}:lapis`} i={0} /><span className="text-[10px] text-[#444]">Item / Lapis</span></div>
        <div className="flex flex-col gap-1 min-w-[260px] flex-1">
          {[0, 1, 2].map((j) => {
            const o = opts?.[j]; const ok = game.creative || (o && o.cost && lvl >= o.cost && lap >= j + 1);
            return (
              <button key={j} disabled={!o || !o.cost} onClick={() => act(() => doEnchant(st, j))}
                onMouseEnter={() => o && o.ench.length && setHover(null, o.ench.map(([id, lv]) => `${itemNameEnch(id)} ${lv}`).join(', ') + ` — ${o.cost} levels`)} onMouseLeave={() => setHover(null)}
                className={`flex items-center justify-between px-2 h-[40px] border-2 text-left ${!o || !o.cost ? 'bg-[#6b6b6b] border-[#444] text-[#999]' : ok ? 'bg-[#4a2e7a] border-[#bba3ff] text-[#d6c8ff] hover:bg-[#6a45b0]' : 'bg-[#3b2a55] border-[#665a88] text-[#7e72a0]'}`}>
                <span className="text-sm">{o && o.cost ? o.hint : '—'}</span>
                <span className="flex items-center gap-2 text-sm">{o && o.cost ? <><span className="text-[#ffe14d]">{j + 1}◆</span><span className={ok ? 'text-[#80ff20]' : 'text-[#ff5555]'}>{o.cost}</span></> : null}</span>
              </button>
            );
          })}
        </div>
      </Row>
      <label className="flex items-center gap-3 text-sm text-[#333]">
        Bookshelves around table: <b>{st.s.shelves}</b>
        <input type="range" min={0} max={15} value={st.s.shelves} onChange={(e) => act(() => setSel(st, 'shelves', +e.target.value))} className="flex-1 accent-purple-700" />
      </label>
      <p className="text-xs text-[#555]">Cost shows levels (◆ = lapis). Your level: {lvl}. {game.creative ? 'Creative: free.' : ''} Items must not be enchanted already. Use a book for enchanted books.</p>
    </div>
  );
}
const itemNameEnch = (id: string) => id.replace(/_/g, ' ');

function Anvil({ st, t }: { st: Station; t: number }) {
  const r = st.s.res;
  return (
    <div className="flex flex-col gap-3">
      <input value={st.s.name || ''} placeholder="Item name…" onChange={(e) => act(() => setSel(st, 'name', e.target.value))} className="px-2 py-1 bg-black text-white border-2 border-[#555] outline-none w-64" />
      <Row className="justify-center">
        <Slot k={`${t}:l`} i={0} /><Plus /><Slot k={`${t}:r`} i={0} /><Arrow pct={100} w={40} /><OutSlot k={`${t}:out`} />
      </Row>
      {r && <div className={`text-center text-sm ${r.tooExp && !game.creative ? 'text-[#ff4444]' : playerLevel() >= r.cost || game.creative ? 'text-[#80ff20] bg-black/70' : 'text-[#ff4444] bg-black/70'} px-2 py-1`}>{r.tooExp && !game.creative ? 'Too Expensive!' : `Enchantment Cost: ${r.cost}`}</div>}
      <p className="text-xs text-[#555]">Repair with materials (+25% each), combine two tools, apply enchanted books, rename. Prior work penalty applies.</p>
    </div>
  );
}

function Loom({ st, t }: { st: Station; t: number }) {
  const pats = loomPatterns(st);
  return (
    <div className="flex flex-col gap-3">
      <Row className="justify-center">
        <Slot k={`${t}:banner`} i={0} /><Slot k={`${t}:dye`} i={0} /><Slot k={`${t}:pat`} i={0} /><Arrow pct={100} w={40} /><OutSlot k={`${t}:out`} />
      </Row>
      <div className="grid grid-cols-3 gap-1 max-h-44 overflow-y-auto p-1 bg-[#8b8b8b]">
        {pats.map((p) => (
          <button key={p.id} onClick={() => act(() => setSel(st, 'sel', p.id))} className={`text-xs px-1 py-1 border-2 ${st.s.sel === p.id ? 'bg-[#a8a8ff] border-white' : 'bg-[#c6c6c6] border-[#555] hover:bg-[#e0e0e0]'}`}>{p.n}</button>
        ))}
      </div>
      <p className="text-xs text-[#555]">Place a banner and dye, pick a pattern. Special patterns need their Banner Pattern item in the third slot.</p>
    </div>
  );
}

function Carto({ st, t }: { st: Station; t: number }) {
  const op = cartoOp(st);
  return (
    <div>
      <Row className="justify-center">
        <div className="flex flex-col gap-1"><Slot k={`${t}:map`} i={0} /><Slot k={`${t}:mat`} i={0} /></div>
        <Arrow pct={100} w={40} /><OutSlot k={`${t}:out`} />
      </Row>
      <div className="flex justify-center mt-3 gap-2">
        {st.slots.map[0]?.id === 'map' && <Btn onClick={() => act(() => mapExplore(st))}>Explore: fill empty map</Btn>}
      </div>
      <p className="text-xs text-[#555] mt-2 text-center">Filled map + paper = zoom out · + empty map = copy · + glass pane = lock. {op ? `Action: ${op.kind}` : ''}</p>
    </div>
  );
}

function Composter({ st, t }: { st: Station; t: number }) {
  const lv = st.s.level || 0;
  return (
    <Row className="justify-center gap-6">
      <div className="flex flex-col items-center gap-2">
        <Slot k={`${t}:in`} i={0} />
        <Btn onClick={() => act(() => composterAdd(st))}>Compost 1</Btn>
        <Btn onClick={() => act(() => { for (let i = 0; i < 64; i++) composterAdd(st); })}>Compost all</Btn>
      </div>
      <div className="w-12 h-32 bg-[#4a3220] border-4 border-[#6b4a2c] relative"><div className="absolute bottom-0 left-0 right-0 bg-[#4f8a1d]" style={{ height: `${Math.min(8, lv) / 8 * 100}%` }} /></div>
      <div className="flex flex-col items-center"><OutSlot k={`${t}:out`} /><span className="text-xs text-[#444] mt-1">{lv >= 8 ? 'Ready!' : `Level ${lv}/7`}</span></div>
    </Row>
  );
}

function Cauldron({ st, t }: { st: Station; t: number }) {
  const s = st.s;
  return (
    <div className="flex flex-col gap-3 items-center">
      <div className="flex items-center gap-4">
        <div className="w-24 h-24 border-4 border-[#333] bg-[#222] relative overflow-hidden">
          <div className="absolute bottom-0 left-0 right-0" style={{ height: `${s.lv * 33}%`, background: s.fluid === 'lava' ? '#e8610c' : s.fluid === 'snow' ? '#e8f2f8' : '#3b66d6' }} />
        </div>
        <div className="flex flex-col gap-2 items-center"><Slot k={`${t}:in`} i={0} /><Btn onClick={() => act(() => cauldronUse(st))}>Use item</Btn></div>
      </div>
      <p className="text-xs text-[#555] text-center">Buckets fill/empty it, glass bottles take water, water potions refill it, and water washes leather dye, shulker box colours and banner layers. Fluid: {s.fluid} ({s.lv}/3)</p>
    </div>
  );
}

function Container({ st, t }: { st: Station; t: number }) {
  const n = st.slots.c.length;
  const cols = st.kind === 'hopper' ? 5 : st.kind === 'dropper' ? 3 : n <= 6 ? n : 9;
  return (
    <div className="flex flex-col gap-2 items-center">
      <SlotGrid k={`${t}:c`} cols={cols} n={n} />
      {st.kind === 'chest' && <Btn onClick={() => act(() => { if (n === 27) st.slots.c.push(...new Array(27).fill(null)); else if (st.slots.c.slice(27).every((x) => !x)) st.slots.c.length = 27; else say('Empty the second half first'); })}>{n === 27 ? 'Make double chest' : 'Make single chest'}</Btn>}
      {st.kind === 'jukebox' && <div className="text-sm text-[#333]">{st.slots.c[0] ? `♪ Now playing: ${displayName(st.slots.c[0]!)}` : 'Insert a music disc'}</div>}
      {st.kind === 'pot' && <div className="text-xs text-[#555]">Decorated pots store a single stack.</div>}
      {st.kind === 'ender' && <div className="text-xs text-[#555]">All Ender Chests share this inventory.</div>}
      {st.kind === 'shulker' && <div className="text-xs text-[#555]">Contents are kept when you break the box.</div>}
    </div>
  );
}

export function StationPanel({ t }: { t: number }) {
  const st = t === -1 ? game.personal : game.tiles[t];
  if (!st) return null;
  let body: ReactNode = null;
  switch (st.kind) {
    case 'crafting2': body = <Crafting t={t} w={2} />; break;
    case 'crafting': body = <Crafting t={t} w={3} />; break;
    case 'furnace': case 'blast': case 'smoker': body = <Furnace st={st} t={t} />; break;
    case 'campfire': body = <Campfire st={st} t={t} />; break;
    case 'brewing': body = <Brewing st={st} t={t} />; break;
    case 'stonecutter': body = <Stonecutter st={st} t={t} />; break;
    case 'smithing': body = <Smithing t={t} />; break;
    case 'grindstone': body = <Grindstone st={st} t={t} />; break;
    case 'enchanting': body = <Enchanting st={st} t={t} />; break;
    case 'anvil': body = <Anvil st={st} t={t} />; break;
    case 'loom': body = <Loom st={st} t={t} />; break;
    case 'cartography': body = <Carto st={st} t={t} />; break;
    case 'composter': body = <Composter st={st} t={t} />; break;
    case 'cauldron': body = <Cauldron st={st} t={t} />; break;
    case 'fletching': body = <p className="text-sm text-[#444]">The Fletching Table has no interface in vanilla Minecraft – it is a villager workstation (Fletcher). Craft arrows and bows in a crafting table.</p>; break;
    default: body = <Container st={st} t={t} />;
  }
  const title = t === -1 ? 'Inventory Crafting (2×2)' : itemName(st.item) || DEF[st.kind].title;
  return (
    <Panel
      title={<span className="flex items-center gap-2">{t !== -1 && <ItemIcon s={{ id: st.item }} size={24} />}{title}</span>}
      right={t !== -1 ? <div className="flex gap-1"><Btn onClick={() => act(() => { update(st); openViewer(st.item, 'make'); })}>Recipe</Btn><Btn onClick={() => act(() => breakStation(t))}>Break</Btn></div> : undefined}
    >
      {body}
    </Panel>
  );
}
