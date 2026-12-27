import { useEffect } from 'react';
import { Catalog } from './components/Catalog';
import { RecipeViewer } from './components/RecipeViewer';
import { StationPanel } from './components/Stations';
import { Btn, CursorItem, ItemIcon, Panel, SlotGrid, Tooltip, useHotkeys, Slot } from './components/ui';
import {
  TILES, act, closeViewer, game, give, kindOf, load, placeStation, playerLevel, resetAll, say, starterKit, useGame, xpForLevel, addXp, setHover, voidCursor, update, activeStations,
} from './lib/store';
import { itemName, mk } from './lib/data';

load();

function Workshop() {
  return (
    <Panel
      title="Workshop — place any station or container"
      right={<Btn onClick={() => act(() => { game.open = -1; })} className={game.open === -1 ? 'on' : ''}>Inventory 2×2</Btn>}
    >
      <div className="grid grid-cols-6 gap-1.5">
        {Array.from({ length: TILES }, (_, i) => {
          const st = game.tiles[i];
          const holding = game.cursor && kindOf(game.cursor.id);
          return (
            <button
              key={i}
              onMouseDown={(e) => { e.preventDefault(); act(() => { if (!st) { if (game.cursor) { if (holding) placeStation(i); else say('Pick up a crafting table, furnace, chest… and place it here'); } } else game.open = i; }); }}
              onContextMenu={(e) => e.preventDefault()}
              onMouseEnter={() => st && setHover(null, itemName(st.item))} onMouseLeave={() => setHover(null)}
              className={`mc-tile ${game.open === i ? 'sel' : ''} ${!st && holding ? 'drop' : ''}`}
            >
              {st ? <><ItemIcon s={mk(st.item)} size={40} /><span className="text-[10px] leading-tight text-[#222] mt-1 text-center line-clamp-1">{itemName(st.item)}</span></> : <span className="text-2xl text-[#777]">{holding ? '⬇' : '+'}</span>}
            </button>
          );
        })}
      </div>
      <p className="text-xs text-[#444] mt-2">Take a station from the catalog (or craft it!), then click an empty tile to place it. Click a placed station to open it. In survival mode, placing consumes the item.</p>
    </Panel>
  );
}

function Inventory() {
  return (
    <Panel title="Inventory" right={<div className="flex gap-1">
      <div className="mc-slot" style={{ width: 40, height: 40 }} title="Trash" onMouseDown={() => act(voidCursor)} onMouseEnter={() => setHover(null, 'Trash — click with an item to delete it')} onMouseLeave={() => setHover(null)}><span className="text-xl">🗑</span></div>
    </div>}>
      <SlotGrid k="inv" cols={9} n={27} start={9} />
      <div className="h-2" />
      <SlotGrid k="inv" cols={9} n={9} start={0} />
    </Panel>
  );
}

function Header() {
  const lvl = playerLevel();
  const prog = (game.xp - xpForLevel(lvl)) / (xpForLevel(lvl + 1) - xpForLevel(lvl));
  return (
    <header className="flex flex-wrap items-center gap-3 px-4 py-2 bg-[#1b1b1b] border-b-4 border-black">
      <div className="flex items-center gap-2"><ItemIcon s={mk('crafting_table')} size={32} /><h1 className="text-xl text-white leading-none">Minecraft Item Simulator <span className="text-[#7cf] text-sm">26.4</span></h1></div>
      <div className="flex items-center gap-1 ml-2">
        <Btn onClick={() => act(() => { game.creative = !game.creative; for (const s of activeStations()) update(s); })} className={game.creative ? 'on' : ''} title="Creative: unlimited catalog, free stations, no XP cost">{game.creative ? '✔ Creative' : 'Survival'}</Btn>
        <Btn onClick={() => act(starterKit)} title="Add a pile of raw materials">Starter kit</Btn>
        <select value={game.speed} onChange={(e) => act(() => { game.speed = +e.target.value; })} className="mc-btn" title="Smelting / brewing speed">
          <option value={1}>Speed ×1</option><option value={5}>Speed ×5</option><option value={20}>Speed ×20</option><option value={100}>Speed ×100</option>
        </select>
      </div>
      <div className="flex items-center gap-2 ml-2">
        <div className="text-[#80ff20] text-lg">Lv {lvl}</div>
        <div className="w-28 h-3 bg-black border border-[#555]"><div className="h-full bg-[#80ff20]" style={{ width: `${Math.max(0, Math.min(1, prog)) * 100}%` }} /></div>
        <Btn onClick={() => act(() => addXp(10))}>+10 XP</Btn>
        <Btn onClick={() => act(() => { game.xp = Math.floor(xpForLevel(lvl + 1)); })}>+1 Lv</Btn>
        <Btn onClick={() => act(() => { game.xp = Math.floor(xpForLevel(lvl + 10)); })}>+10 Lv</Btn>
      </div>
      <div className="flex-1 text-center text-yellow-300 text-sm min-w-[100px]">{game.msg}</div>
      <div className="flex gap-1">
        <Btn onClick={() => act(() => { for (let i = 0; i < 36; i++) game.inv[i] = null; })}>Clear inventory</Btn>
        <Btn onClick={() => { if (confirm('Reset the whole world, inventory and stations?')) act(resetAll); }}>Reset all</Btn>
      </div>
    </header>
  );
}

export default function App() {
  useGame();
  useHotkeys();
  useEffect(() => {
    const f = (e: KeyboardEvent) => { if (e.key === 'Escape') { closeViewer(); act(() => { game.open = -1; }); } };
    window.addEventListener('keydown', f);
    return () => window.removeEventListener('keydown', f);
  }, []);
  void give; void Slot;
  return (
    <div className="min-h-screen flex flex-col" onContextMenu={(e) => e.preventDefault()}>
      <Header />
      <main className="flex-1 grid gap-3 p-3 xl:grid-cols-[minmax(560px,1fr)_minmax(430px,540px)] items-start">
        <div className="flex flex-col gap-3 min-w-0">
          <Workshop />
          <StationPanel t={game.open} />
          <Inventory />
        </div>
        <div className="xl:sticky xl:top-3 h-[calc(100vh-1.5rem)] min-h-[480px] xl:h-[calc(100vh-6rem)]">
          <Catalog />
        </div>
      </main>
      <RecipeViewer />
      <Tooltip />
      <CursorItem />
    </div>
  );
}
