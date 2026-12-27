import { memo, useEffect, useState, ReactNode } from 'react';
import { ATLAS, COLS, ROWS, CELL, ITEMS, MODELS, POTION_ITEMS, Stack, FaceData, hasEnchants, maxDur, potionColor, tooltipLines } from '../lib/data';
import { act, arrOf, clickSlot, game, setHover, useHover, openViewer, getHover } from '../lib/store';

// inject atlas css once
if (typeof document !== 'undefined' && !document.getElementById('atlas-css')) {
  const st = document.createElement('style');
  st.id = 'atlas-css';
  st.textContent = `.ico{background-image:url("${ATLAS}");image-rendering:pixelated;background-repeat:no-repeat}.icm{-webkit-mask-image:url("${ATLAS}");mask-image:url("${ATLAS}");-webkit-mask-repeat:no-repeat;mask-repeat:no-repeat;image-rendering:pixelated}`;
  document.head.appendChild(st);
}

const hexCol = (n: number) => '#' + (n & 0xffffff).toString(16).padStart(6, '0');
const ATLAS_URL = `url("${ATLAS}")`;
export function tintOf(s: Stack): number {
  const it = ITEMS[s.id];
  if (it.rt === 'potion' && POTION_ITEMS.includes(s.id)) return s.col ?? potionColor(s.p);
  return s.col ?? it.dt ?? 0xffffff;
}

// ---------- real 3D block rendering (CSS 3D, orthographic like the vanilla GUI) ----------
function Face({ f, w, h, tx, ty, tz, rot }: { f: FaceData; w: number; h: number; tx: number; ty: number; tz: number; rot: string }) {
  const [cell, u0, v0, u1, v1] = f;
  const du = u1 - u0, dv = v1 - v0;
  if (du <= 0 || dv <= 0 || w <= 0 || h <= 0 || cell < 0) return null;
  const col = cell % COLS, row = Math.floor(cell / COLS);
  const sx = w / du, sy = h / dv;
  return (
    <div style={{
      position: 'absolute', left: 0, top: 0, width: w, height: h, marginLeft: -w / 2, marginTop: -h / 2,
      transform: `translate3d(${tx}px, ${ty}px, ${tz}px) ${rot}`,
      backgroundImage: ATLAS_URL, backgroundSize: `${COLS * CELL * sx}px ${ROWS * CELL * sy}px`,
      backgroundPosition: `-${(col * CELL + u0) * sx}px -${(row * CELL + v0) * sy}px`,
      imageRendering: 'pixelated', backfaceVisibility: 'hidden',
    }} />
  );
}
function Block3D({ mi, size }: { mi: number; size: number }) {
  const els = MODELS[mi];
  if (!els) return null;
  const u = size * 0.0385;
  const nodes: ReactNode[] = [];
  for (let e = 0; e < els.length; e++) {
    const [x0, y0, z0, x1, y1, z1, up, north, west] = els[e];
    if (up) nodes.push(<Face key={e + 'u'} f={up} w={(x1 - x0) * u} h={(z1 - z0) * u} tx={((x0 + x1) / 2 - 8) * u} ty={-(y1 - 8) * u} tz={((z0 + z1) / 2 - 8) * u} rot="rotateX(90deg)" />);
    if (north) nodes.push(<Face key={e + 'n'} f={north} w={(x1 - x0) * u} h={(y1 - y0) * u} tx={((x0 + x1) / 2 - 8) * u} ty={-((y0 + y1) / 2 - 8) * u} tz={(z0 - 8) * u} rot="rotateY(180deg)" />);
    if (west) nodes.push(<Face key={e + 'w'} f={west} w={(z1 - z0) * u} h={(y1 - y0) * u} tx={(x0 - 8) * u} ty={-((y0 + y1) / 2 - 8) * u} tz={((z0 + z1) / 2 - 8) * u} rot="rotateY(-90deg)" />);
  }
  return (
    <div className="relative shrink-0" style={{ width: size, height: size }}>
      <div style={{ position: 'absolute', left: '50%', top: '50%', width: 0, height: 0, transformStyle: 'preserve-3d', transform: 'rotateX(-28deg) rotateY(135deg)' }}>{nodes}</div>
    </div>
  );
}

export const ItemIcon = memo(function ItemIcon({ s, size = 32 }: { s: { id: string } & Partial<Stack>; size?: number }) {
  const it = ITEMS[s.id];
  if (!it) return <div style={{ width: size, height: size }} className="bg-fuchsia-700/60" />;
  if (it.m !== undefined) return <Block3D mi={it.m} size={size} />;
  const pos = (i: number) => ({ backgroundPosition: `-${(i % COLS) * size}px -${Math.floor(i / COLS) * size}px`, backgroundSize: `${COLS * size}px auto` });
  const st = s as Stack;
  const idx = it.i ?? 0;
  const base = <div className="ico absolute inset-0" style={pos(idx)} />;
  const ovl = it.o !== undefined ? (
    <div className="ico icm absolute inset-0" style={{ ...pos(it.o), backgroundColor: hexCol(tintOf(st)), backgroundBlendMode: 'multiply', WebkitMaskPosition: pos(it.o).backgroundPosition, maskPosition: pos(it.o).backgroundPosition, WebkitMaskSize: pos(it.o).backgroundSize, maskSize: pos(it.o).backgroundSize }} />
  ) : null;
  const glint = (st.e && hasEnchants(st)) || s.id === 'enchanted_golden_apple' || s.id === 'nether_star' || s.id === 'enchanted_book' || s.id === 'experience_bottle' || s.id === 'end_crystal';
  const p = pos(idx);
  return (
    <div className="relative shrink-0" style={{ width: size, height: size }}>
      {it.ob ? <>{ovl}{base}</> : <>{base}{ovl}</>}
      {glint && <div className="icm glint absolute inset-0" style={{ WebkitMaskPosition: p.backgroundPosition, maskPosition: p.backgroundPosition, WebkitMaskSize: p.backgroundSize, maskSize: p.backgroundSize }} />}
    </div>
  );
});

export const StackView = memo(function StackView({ s, size = 32, showCount = true }: { s: Stack; size?: number; showCount?: boolean }) {
  const md = maxDur(s.id);
  return (
    <div className="relative pointer-events-none" style={{ width: size, height: size }}>
      <ItemIcon s={s} size={size} />
      {showCount && s.n > 1 && <span className="mc-count">{s.n}</span>}
      {md > 0 && !!s.d && (
        <div className="absolute left-[2px] right-[2px] bottom-[1px] h-[3px] bg-black">
          <div style={{ width: `${((md - s.d) / md) * 100}%`, background: `hsl(${((md - s.d) / md) * 120},100%,50%)`, height: 2 }} />
        </div>
      )}
    </div>
  );
});

export function Slot({ k, i, size = 40, className = '' }: { k: string; i: number; size?: number; className?: string }) {
  const s = arrOf(k)?.[i] ?? null;
  return (
    <div
      className={`mc-slot ${className}`}
      style={{ width: size, height: size }}
      onMouseDown={(e) => { e.preventDefault(); act(() => clickSlot(k, i, e.button === 2 ? 2 : 0, e.shiftKey)); }}
      onContextMenu={(e) => e.preventDefault()}
      onMouseEnter={() => setHover(s)}
      onMouseMove={() => { if (getHover().stack !== s) setHover(s); }}
      onMouseLeave={() => setHover(null)}
    >
      {s && <StackView s={s} size={size - 8} />}
    </div>
  );
}
export function SlotGrid({ k, cols, n, start = 0, size = 40 }: { k: string; cols: number; n: number; start?: number; size?: number }) {
  return (
    <div className="grid" style={{ gridTemplateColumns: `repeat(${cols}, ${size}px)` }}>
      {Array.from({ length: n }, (_, j) => <Slot key={j} k={k} i={start + j} size={size} />)}
    </div>
  );
}
export function OutSlot({ k, size = 52 }: { k: string; size?: number }) { return <Slot k={k} i={0} size={size} className="mc-out" />; }

export function Panel({ title, children, className = '', right }: { title?: ReactNode; children: ReactNode; className?: string; right?: ReactNode }) {
  return (
    <div className={`mc-panel ${className}`}>
      {(title || right) && <div className="flex items-center justify-between mb-2"><h3 className="text-[#3f3f3f] text-lg leading-none">{title}</h3>{right}</div>}
      {children}
    </div>
  );
}

export function Btn({ children, onClick, disabled, className = '', title }: { children: ReactNode; onClick?: () => void; disabled?: boolean; className?: string; title?: string }) {
  return <button title={title} disabled={disabled} onClick={onClick} className={`mc-btn ${className}`}>{children}</button>;
}

export function Tooltip() {
  const h = useHover();
  const [pos, setPos] = useState({ x: 0, y: 0 });
  useEffect(() => {
    const f = (e: MouseEvent) => setPos({ x: e.clientX, y: e.clientY });
    window.addEventListener('mousemove', f);
    return () => window.removeEventListener('mousemove', f);
  }, []);
  if (!h.stack && !h.extra) return null;
  const lines = h.stack ? tooltipLines(h.stack) : [{ t: h.extra!, c: '#fff' }];
  const flip = pos.x > window.innerWidth - 320;
  const top = Math.max(6, Math.min(pos.y - 10, window.innerHeight - 40 - lines.length * 19));
  return (
    <div className="mc-tip" style={{ left: flip ? pos.x - 16 : pos.x + 16, top, transform: flip ? 'translateX(-100%)' : undefined }}>
      {lines.map((l, i) => <div key={i} style={{ color: l.c }}>{l.t}{l.v !== undefined && <span style={{ color: '#ffffff' }}>{l.v}</span>}</div>)}
      {h.stack && <div className="text-[11px] text-[#777] mt-1">R: recipes · U: uses</div>}
    </div>
  );
}

export function CursorItem() {
  const [pos, setPos] = useState({ x: -100, y: -100 });
  useEffect(() => {
    const f = (e: MouseEvent) => setPos({ x: e.clientX, y: e.clientY });
    window.addEventListener('mousemove', f);
    return () => window.removeEventListener('mousemove', f);
  }, []);
  const c = game.cursor;
  if (!c) return null;
  return <div className="fixed z-[60] pointer-events-none" style={{ left: pos.x - 16, top: pos.y - 16 }}><StackView s={c} /></div>;
}

export function useHotkeys() {
  useEffect(() => {
    const f = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement;
      if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA')) return;
      const h = getHover().stack;
      if (h && (e.key === 'r' || e.key === 'R')) openViewer(h.id, 'make');
      if (h && (e.key === 'u' || e.key === 'U')) openViewer(h.id, 'use');
    };
    window.addEventListener('keydown', f);
    return () => window.removeEventListener('keydown', f);
  }, []);
}
