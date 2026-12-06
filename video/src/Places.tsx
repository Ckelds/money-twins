// Backdrops (1080x1920) for Money Twins, in the paper-and-ink style (helpers copied from Odd Footnotes' Places).
// Layout contract: feet line FLOOR = 1250, the wall meets the floor at WALL = 1150; the friends stand at x 270 and
// 810, and in a "Meanwhile" split each half shows the middle 540 px of its place (x 270..810), so every place keeps
// something to look at in its middle. The top 0..560 sits under the age tag and captions, so it stays calm.
import React from "react";
import { C, W, H, STROKE, wobble, rand, mix } from "./theme";

export const FLOOR = 1250;
const WALL = 1150;

export const PLACE_KINDS = ["apartment", "office", "cafe", "bar", "shop", "street", "kitchen", "beach", "storm", "stage", "park",
  "plane", "restaurant", "party", "wedding"] as const;

const woodBase = mix(C.red, C.mustard, 0.3);
const P = {
  skyTop: mix(C.sky, C.teal, 0.18),
  skyLow: mix(C.sky, C.paper, 0.65),
  stone: mix(C.paperDark, C.navy, 0.25),
  stoneDark: mix(C.paperDark, C.navy, 0.45),
  stoneLight: mix(C.paperDark, C.navy, 0.1),
  wood: mix(woodBase, C.ink, 0.3),
  woodDark: mix(woodBase, C.ink, 0.52),
  woodLight: mix(mix(C.mustard, C.red, 0.3), C.paperShade, 0.4),
  grass: C.sage,
  grassDark: mix(C.sage, C.navy, 0.35),
  grassLight: mix(C.sage, C.mustard, 0.3),
  dirt: mix(C.paperShade, C.paperDark, 0.4),
  earth: mix(C.paperShade, C.ink, 0.4),
  mud: mix(C.paperShade, C.ink, 0.55),
  orange: mix(C.red, C.mustard, 0.5),
  smoke: mix(C.white, C.inkSoft, 0.2),
  iron: mix(C.ink, C.navy, 0.45),
  glass: mix(C.sky, C.navy, 0.3),
  sand: mix(C.mustard, C.paperShade, 0.55),
  snow: C.white,
  ice: mix(C.sky, C.white, 0.35),
};

// ---------- drawing helpers ----------
const K = { stroke: C.ink, strokeWidth: STROKE, strokeLinejoin: "round", strokeLinecap: "round" } as const;
const T = (o = 0.25, w = 3) =>
  ({ stroke: C.ink, strokeWidth: w, strokeLinecap: "round", strokeLinejoin: "round", opacity: o, fill: "none" }) as const;
const range = (n: number) => Array.from({ length: n }, (_, i) => i);
const loop = (x: number, span: number) => ((x % span) + span) % span;
/** x position that drifts at v px/s and wraps around the frame. */
const slide = (x0: number, t: number, v: number, m = 300) => loop(x0 + t * v + m, W + 2 * m) - m;

const PlaceDefs: React.FC = () => (
  <defs>
    <linearGradient id="pl-shade" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stopColor={C.ink} stopOpacity={0} />
      <stop offset="1" stopColor={C.ink} stopOpacity={0.3} />
    </linearGradient>
    <radialGradient id="pl-glow">
      <stop offset="0" stopColor={C.mustard} stopOpacity={0.6} />
      <stop offset="1" stopColor={C.mustard} stopOpacity={0} />
    </radialGradient>
  </defs>
);

const Sky: React.FC<{ id: string; top: string; bottom: string; h?: number }> = ({ id, top, bottom, h = 1250 }) => (
  <>
    <defs>
      <linearGradient id={`pl-sky-${id}`} x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stopColor={top} />
        <stop offset="1" stopColor={bottom} />
      </linearGradient>
    </defs>
    <rect width={W} height={h} fill={`url(#pl-sky-${id})`} />
  </>
);

/** Ground from y to the bottom; children are textures; darkens towards the bottom. */
const Floor: React.FC<{ y: number; fill: string; line?: boolean; children?: React.ReactNode }> = ({ y, fill, line = true, children }) => (
  <>
    <rect x={-10} y={y} width={W + 20} height={H - y + 10} fill={fill} />
    {children}
    <rect x={0} y={y} width={W} height={H - y} fill="url(#pl-shade)" />
    {line && <rect x={0} y={y} width={W} height={26} fill={C.ink} opacity={0.12} />}
    {line && <line x1={-10} y1={y} x2={W + 10} y2={y} {...K} />}
  </>
);

/** Boards / flagstone joints converging to a vanishing point above the floor. */
const Converge: React.FC<{ y0: number; gap: number; vy?: number; o?: number }> = ({ y0, gap, vy = y0 - 700, o = 0.2 }) => {
  const k = (H - vy) / (y0 - vy);
  return <g {...T(o)}>{range(31).map((i) => { const dx = (i - 15) * gap; return <line key={i} x1={540 + dx} y1={y0} x2={540 + dx * k} y2={H} />; })}</g>;
};
const rowsY = (y0: number, first: number, grow = 1.22) => {
  const out: number[] = []; let y = y0, g = first;
  while (y + g < H) { y += g; out.push(y); g *= grow; }
  return out;
};
const Rows: React.FC<{ y0: number; first: number; grow?: number; o?: number }> = ({ y0, first, grow, o = 0.2 }) => (
  <g {...T(o)}>{rowsY(y0, first, grow).map((y, i) => <line key={i} x1={0} y1={y} x2={W} y2={y} />)}</g>
);

const Tufts: React.FC<{ n: number; seed: number; y0?: number; color?: string; o?: number }> = ({ n, seed, y0 = 1200, color = C.ink, o = 0.45 }) => (
  <g stroke={color} strokeWidth={5} strokeLinecap="round" fill="none" opacity={o}>
    {range(n).map((i) => {
      const x = rand(seed + i) * W, y = y0 + rand(seed + i + 50) * (H - y0 - 40);
      if (y > 1360 && y < 1580) return null; // keep caption band clean
      const s = 0.7 + (y - y0) / 900;
      return <path key={i} d={`M ${x - 14 * s} ${y} l ${-6 * s} ${-20 * s} M ${x} ${y} l ${-1 * s} ${-28 * s} M ${x + 14 * s} ${y} l ${7 * s} ${-19 * s}`} />;
    })}
  </g>
);

const cloudD = (w: number) =>
  `M ${-0.5 * w} 0 A ${0.18 * w} ${0.18 * w} 0 0 1 ${-0.25 * w} ${-0.2 * w} A ${0.22 * w} ${0.22 * w} 0 0 1 ${0.1 * w} ${-0.3 * w} ` +
  `A ${0.2 * w} ${0.2 * w} 0 0 1 ${0.38 * w} ${-0.12 * w} A ${0.12 * w} ${0.12 * w} 0 0 1 ${0.5 * w} 0 Z`;
const Cloud: React.FC<{ x: number; y: number; w: number; fill?: string }> = ({ x, y, w, fill = C.white }) => (
  <g transform={`translate(${x},${y})`}>
    <path d={cloudD(w)} fill={fill} {...K} />
    <path d={`M ${-0.32 * w} ${-0.06 * w} Q ${-0.1 * w} ${-0.0 * w} ${0.12 * w} ${-0.07 * w}`} {...T(0.25, 4)} />
  </g>
);
const Clouds: React.FC<{ t: number; list: [number, number, number][]; v?: number; fill?: string }> = ({ t, list, v = 10, fill }) => (
  <>{list.map(([x, y, w], i) => <Cloud key={i} x={slide(x, t, v * (0.7 + 0.3 * (i % 3)), w)} y={y} w={w} fill={fill} />)}</>
);

const Bird: React.FC<{ x: number; y: number; t: number; s?: number; ph?: number }> = ({ x, y, t, s = 1, ph = 0 }) => {
  const f = Math.sin(t * 7 + ph);
  return (
    <path transform={`translate(${x},${y}) scale(${s})`} d={`M -26 ${-2 - 12 * f} Q -12 ${-11 - 5 * f} 0 0 Q 12 ${-11 - 5 * f} 26 ${-2 - 12 * f}`}
      fill="none" stroke={C.ink} strokeWidth={5} strokeLinecap="round" strokeLinejoin="round" />
  );
};
const Birds: React.FC<{ t: number; y: number; x0?: number; v?: number; n?: number }> = ({ t, y, x0 = 0, v = 45, n = 3 }) => (
  <>{range(n).map((i) => <Bird key={i} t={t} ph={i * 1.7} s={0.8 + 0.2 * (i % 2)} x={slide(x0 + i * 70, t, v, 150)} y={y + (i % 2) * 30 + wobble(t, 0.2, 8, i)} />)}</>
);

const Flame: React.FC<{ x: number; y: number; t: number; s?: number; seed?: number; glow?: boolean }> = ({ x, y, t, s = 1, seed = 0, glow = true }) => {
  const fl = 1 + 0.12 * Math.sin(t * 13 + seed) + 0.07 * Math.sin(t * 23 + seed * 2);
  const lean = 7 * Math.sin(t * 5 + seed);
  return (
    <g transform={`translate(${x},${y}) scale(${s})`}>
      {glow && <circle cy={-35} r={110 * fl} fill="url(#pl-glow)" />}
      <path d={`M 0 0 C -30 -4 -28 -44 ${lean} ${-88 * fl} C 28 -44 30 -4 0 0 Z`} fill={P.orange} {...K} strokeWidth={5} />
      <path d={`M 0 -8 C -14 -10 -13 -32 ${lean * 0.6} ${-52 * fl} C 13 -32 14 -10 0 -8 Z`} fill={C.mustard} />
    </g>
  );
};

/** Smoke puffs rising from (x,y), looping. */
const Smoke: React.FC<{ x: number; y: number; t: number; n?: number; rise?: number; drift?: number; r?: number; v?: number; seed?: number; color?: string; o?: number }> = (
  { x, y, t, n = 5, rise = 260, drift = 80, r = 24, v = 0.12, seed = 0, color = P.smoke, o = 1 }) => (
  <g opacity={o}>
    {[0, 1].map((pass) => range(n).map((i) => {
      const p = loop(t * v + i / n + seed * 0.37, 1);
      const rr = r * (0.5 + p * 1.2) * Math.min(1, p * 5) * Math.min(1, (1 - p) * 3 + 0.25);
      // pass 0: outlined puffs, pass 1: fills only, so overlapping puffs merge into one outlined cloud
      return <circle key={`${pass}-${i}`} cx={x + p * drift + wobble(t, 0.25, 8, i + seed)} cy={y - p * rise} r={Math.max(0, pass ? rr - 2 : rr)}
        fill={color} stroke={pass ? "none" : C.ink} strokeWidth={4} opacity={Math.min(1, (1 - p) * 2.5)} />;
    }))}
  </g>
);

const Tree: React.FC<{ x: number; y: number; s?: number; c?: string }> = ({ x, y, s = 1, c = P.grassDark }) => {
  const blobs: [number, number, number][] = [[0, -170, 70], [-55, -125, 58], [55, -120, 60], [0, -100, 62]];
  return (
    <g transform={`translate(${x},${y}) scale(${s})`}>
      <path d="M -13 0 L -9 -110 L 9 -110 L 13 0 Z" fill={P.wood} {...K} />
      {blobs.map(([bx, by, r], i) => <circle key={i} cx={bx} cy={by} r={r} fill={c} {...K} />)}
      {blobs.map(([bx, by, r], i) => <circle key={`f${i}`} cx={bx} cy={by} r={r - 3} fill={c} />)}
      <circle cx={40} cy={-118} r={50} fill="url(#hatch)" />
    </g>
  );
};

const Wavelets: React.FC<{ t: number; y0: number; y1: number; n: number; seed: number; v?: number; color?: string }> = ({ t, y0, y1, n, seed, v = 14, color = C.white }) => (
  <g stroke={color} strokeWidth={5} strokeLinecap="round" fill="none" opacity={0.85}>
    {range(n).map((i) => {
      const y = y0 + rand(seed + i) * (y1 - y0), s = 0.6 + (y - y0) / (y1 - y0);
      const x = slide(rand(seed + i + 40) * W, t, v * (i % 2 ? 1 : -1), 80);
      return <path key={i} d={`M ${x - 30 * s} ${y} q ${15 * s} ${-12 * s} ${30 * s} 0 q ${15 * s} ${-12 * s} ${30 * s} 0`} />;
    })}
  </g>
);

// ---------- furniture and bits ----------
type Scene = React.FC<{ t: number }>;

/** City skyline standing on y (its bottom). */
const Skyline: React.FC<{ x: number; y: number; w: number; seed: number; night?: boolean; n?: number }> = ({ x, y, w, seed, night, n = 5 }) => {
  const bw = w / n;
  return (
    <g>
      {range(n).map((i) => {
        const h = 90 + rand(seed + i) * 140, bx = x + i * bw;
        return (
          <g key={i}>
            <rect x={bx + 4} y={y - h} width={bw - 8} height={h + 10} fill={night ? mix(C.navy, C.ink, 0.45) : mix(C.sky, C.navy, 0.3 + 0.12 * (i % 2))} {...K} strokeWidth={4} />
            {range(Math.floor(h / 40)).map((r) => [0, 1].map((c) => (
              <rect key={`${r}-${c}`} x={bx + bw * (0.3 + c * 0.28)} y={y - h + 18 + r * 36} width={bw * 0.14} height={16}
                fill={night ? ((r + c + i) % 3 ? C.mustard : mix(C.navy, C.ink, 0.2)) : mix(C.sky, C.white, 0.45)} />
            )))}
          </g>
        );
      })}
    </g>
  );
};

/** Window onto the city; panes = number of vertical panes. */
const Win: React.FC<{ id: string; x: number; y: number; w: number; h: number; t: number; night?: boolean; frame?: string; panes?: number }> = (
  { id, x, y, w, h, t, night, frame = C.white, panes = 2 }) => (
  <g>
    <defs><clipPath id={`pl-win-${id}`}><rect x={x} y={y} width={w} height={h} /></clipPath></defs>
    <rect x={x - 14} y={y - 14} width={w + 28} height={h + 28} fill={frame} {...K} />
    <rect x={x} y={y} width={w} height={h} fill={night ? mix(C.navy, C.ink, 0.25) : C.sky} />
    <g clipPath={`url(#pl-win-${id})`}>
      {night ? <circle cx={x + w * 0.75} cy={y + h * 0.25} r={26} fill={C.white} {...K} strokeWidth={4} />
        : <><Cloud x={x + loop(t * 14, w + 260) - 130} y={y + h * 0.3} w={130} /><Cloud x={x + loop(t * 14 + w / 2, w + 260) - 130} y={y + h * 0.5} w={90} /></>}
      <Skyline x={x - 20} y={y + h} w={w + 40} seed={id.length * 7} night={night} n={Math.max(3, Math.round(w / 90))} />
    </g>
    <rect x={x} y={y} width={w} height={h} fill="none" {...K} />
    <g {...K} strokeWidth={8}>
      {range(panes - 1).map((i) => <line key={i} x1={x + (w * (i + 1)) / panes} y1={y} x2={x + (w * (i + 1)) / panes} y2={y + h} />)}
      <line x1={x} y1={y + h * 0.55} x2={x + w} y2={y + h * 0.55} />
    </g>
    <rect x={x - 26} y={y + h + 10} width={w + 52} height={22} rx={6} fill={frame} {...K} />
  </g>
);

const Plant: React.FC<{ x: number; y: number; s?: number; pot?: string }> = ({ x, y, s = 1, pot = C.red }) => (
  <g transform={`translate(${x},${y}) scale(${s})`}>
    {[[-55, 100], [-28, 140], [0, 160], [26, 135], [55, 105], [-80, 70], [80, 74]].map(([a, L], i) => (
      <g key={i} transform={`rotate(${a}, 0, -100)`}>
        <path d={`M 0 -100 Q -30 ${-100 - L * 0.5} 0 ${-100 - L} Q 30 ${-100 - L * 0.5} 0 -100 Z`} fill={i % 2 ? P.grass : P.grassDark} {...K} strokeWidth={5} />
        <path d={`M 0 -104 L 0 ${-96 - L * 0.8}`} {...T(0.35, 3)} />
      </g>
    ))}
    <path d="M -50 -100 L 50 -100 L 38 0 L -38 0 Z" fill={pot} {...K} />
    <path d="M 12 -100 L 50 -100 L 38 0 L 8 0 Z" fill="url(#hatch)" />
    <rect x={-58} y={-114} width={116} height={22} rx={6} fill={mix(pot, C.ink, 0.15)} {...K} />
  </g>
);

const Picture: React.FC<{ x: number; y: number; w: number; h: number; frame?: string }> = ({ x, y, w, h, frame = C.mustard }) => (
  <g>
    <rect x={x} y={y} width={w} height={h} fill={frame} {...K} />
    <rect x={x + 14} y={y + 14} width={w - 28} height={h - 28} fill={C.sky} {...K} strokeWidth={4} />
    <circle cx={x + w * 0.7} cy={y + h * 0.38} r={h * 0.1} fill={C.white} />
    <path d={`M ${x + 14} ${y + h - 14} L ${x + w * 0.35} ${y + h * 0.45} L ${x + w * 0.55} ${y + h * 0.7} L ${x + w * 0.72} ${y + h * 0.5} L ${x + w - 14} ${y + h - 14} Z`} fill={P.grass} {...K} strokeWidth={4} />
  </g>
);

const Sofa: React.FC<{ x: number; w: number; color: string }> = ({ x, w, color }) => (
  <g>
    <rect x={x + 30} y={WALL - 20} width={16} height={34} fill={P.woodDark} {...K} strokeWidth={4} />
    <rect x={x + w - 46} y={WALL - 20} width={16} height={34} fill={P.woodDark} {...K} strokeWidth={4} />
    <rect x={x + 26} y={930} width={w - 52} height={150} rx={40} fill={color} {...K} />
    {range(2).map((i) => <rect key={i} x={x + 50 + i * (w - 100) / 2} y={950} width={(w - 100) / 2 - 10} height={110} rx={30} fill={mix(color, C.white, 0.12)} {...K} strokeWidth={4} />)}
    <rect x={x + 20} y={1040} width={w - 40} height={96} rx={28} fill={mix(color, C.white, 0.08)} {...K} />
    <rect x={x - 6} y={990} width={72} height={150} rx={30} fill={mix(color, C.ink, 0.12)} {...K} />
    <rect x={x + w - 66} y={990} width={72} height={150} rx={30} fill={mix(color, C.ink, 0.12)} {...K} />
    <rect x={x + w * 0.6} y={930} width={w * 0.4} height={210} fill="url(#hatch)" />
    <rect x={x + 90} y={980} width={90} height={70} rx={18} fill={C.mustard} {...K} strokeWidth={5} transform={`rotate(-10, ${x + 135}, 1015)`} />
  </g>
);

const FloorLamp: React.FC<{ x: number; t: number }> = ({ x, t }) => (
  <g>
    <circle cx={x} cy={730} r={170} fill="url(#pl-glow)" opacity={0.55 + 0.05 * Math.sin(t * 3)} />
    <rect x={x - 7} y={780} width={14} height={WALL - 780} fill={P.iron} {...K} strokeWidth={4} />
    <ellipse cx={x} cy={WALL} rx={56} ry={14} fill={P.iron} {...K} />
    <path d={`M ${x - 74} 800 L ${x + 74} 800 L ${x + 46} 690 L ${x - 46} 690 Z`} fill={C.mustard} {...K} />
    <path d={`M ${x + 20} 800 L ${x + 74} 800 L ${x + 46} 690 L ${x + 12} 690 Z`} fill="url(#hatch)" />
  </g>
);

const Bottle: React.FC<{ x: number; y: number; c: string; h?: number }> = ({ x, y, c, h = 110 }) => (
  <g>
    <path d={`M ${x - 22} ${y} L ${x - 22} ${y - h * 0.6} Q ${x - 22} ${y - h * 0.72} ${x - 9} ${y - h * 0.78} L ${x - 9} ${y - h} L ${x + 9} ${y - h} L ${x + 9} ${y - h * 0.78} Q ${x + 22} ${y - h * 0.72} ${x + 22} ${y - h * 0.6} L ${x + 22} ${y} Z`} fill={c} {...K} strokeWidth={5} />
    <rect x={x - 22} y={y - h * 0.45} width={44} height={h * 0.25} fill={C.white} opacity={0.85} />
    <line x1={x - 12} y1={y - h * 0.55} x2={x - 12} y2={y - 12} stroke={C.white} strokeWidth={5} opacity={0.5} strokeLinecap="round" />
  </g>
);

/** Perspective checkerboard floor from y0 down. */
const Checker: React.FC<{ y0: number; a: string; b: string; gap?: number; first?: number }> = ({ y0, a, b, gap = 100, first = 34 }) => {
  const ys = [y0, ...rowsY(y0, first, 1.18), H];
  const vy = y0 - 700;
  const xAt = (i: number, y: number) => 540 + (i - 0.5) * gap * ((y - vy) / (y0 - vy));
  return (
    <g>
      {ys.slice(0, -1).map((y, r) => range(30).map((c) => {
        const i = c - 15, y2 = ys[r + 1];
        return <polygon key={`${r}-${c}`} points={`${xAt(i, y)},${y} ${xAt(i + 1, y)},${y} ${xAt(i + 1, y2)},${y2} ${xAt(i, y2)},${y2}`} fill={(r + c) % 2 ? a : b} />;
      }))}
    </g>
  );
};

/** City block with windows and a shop at street level. */
const Block: React.FC<{ x: number; w: number; top: number; color: string; awning: string; seed: number; t: number }> = ({ x, w, top, color, awning, seed, t }) => {
  const cols = Math.max(2, Math.floor(w / 100));
  const shopTop = 930;
  return (
    <g>
      <rect x={x} y={top} width={w} height={WALL - top} fill={color} {...K} />
      <rect x={x + w * 0.7} y={top} width={w * 0.3} height={WALL - top} fill="url(#hatch)" />
      <rect x={x - 8} y={top - 6} width={w + 16} height={26} fill={mix(color, C.ink, 0.22)} {...K} />
      {range(Math.floor((shopTop - top - 70) / 120)).map((r) => range(cols).map((c) => {
        const wx = x + (w / cols) * (c + 0.5) - 30, wy = top + 60 + r * 120;
        return (
          <g key={`${r}-${c}`}>
            <rect x={wx} y={wy} width={60} height={80} fill={(r * 3 + c + seed) % 5 === 0 ? C.mustard : P.glass} {...K} strokeWidth={5} />
            <line x1={wx + 30} y1={wy} x2={wx + 30} y2={wy + 80} {...K} strokeWidth={3} />
            <rect x={wx - 6} y={wy + 80} width={72} height={10} fill={mix(color, C.white, 0.3)} {...K} strokeWidth={3} />
          </g>
        );
      }))}
      <rect x={x + 10} y={shopTop} width={w - 20} height={WALL - shopTop} fill={mix(color, C.ink, 0.3)} {...K} />
      <rect x={x + 30} y={shopTop + 80} width={w * 0.5} height={WALL - shopTop - 100} fill={P.glass} {...K} />
      <path d={`M ${x + 40} ${shopTop + 100} L ${x + 80} ${shopTop + 140}`} stroke={C.white} strokeWidth={8} strokeLinecap="round" opacity={0.6} />
      <rect x={x + w - 110} y={shopTop + 70} width={70} height={WALL - shopTop - 70} fill={P.woodDark} {...K} />
      <path d={`M ${x + 14} ${shopTop + 6} L ${x + w - 14} ${shopTop + 6} L ${x + w + 4} ${shopTop + 60} L ${x - 4} ${shopTop + 60} Z`} fill={C.white} {...K} />
      {range(6).map((i) => {
        const k0 = i / 6, k1 = (i + 0.5) / 6;
        return <polygon key={i} points={`${x + 14 + (w - 28) * k0},${shopTop + 6} ${x + 14 + (w - 28) * k1},${shopTop + 6} ${x - 4 + (w + 8) * k1},${shopTop + 60} ${x - 4 + (w + 8) * k0},${shopTop + 60}`} fill={awning} />;
      })}
      <path d={`M ${x + 14} ${shopTop + 6} L ${x + w - 14} ${shopTop + 6} L ${x + w + 4} ${shopTop + 60} L ${x - 4} ${shopTop + 60} Z`} fill="none" {...K} />
      <path d={`M ${x - 4} ${shopTop + 60} ${range(8).map((i) => `q ${(w + 8) / 16} ${18 + wobble(t, 0.4, 2, i + seed)} ${(w + 8) / 8} 0`).join(" ")}`} fill={awning} {...K} strokeWidth={5} />
    </g>
  );
};

const StreetLamp: React.FC<{ x: number; t: number; on?: boolean }> = ({ x, t, on }) => (
  <g>
    {on ? <circle cx={x} cy={600} r={150} fill="url(#pl-glow)" opacity={0.7 + 0.1 * Math.sin(t * 5)} /> : null}
    <rect x={x - 9} y={600} width={18} height={WALL + 40 - 600} fill={P.iron} {...K} strokeWidth={5} />
    <rect x={x - 22} y={WALL + 10} width={44} height={34} rx={6} fill={P.iron} {...K} strokeWidth={5} />
    <path d={`M ${x - 40} 600 L ${x + 40} 600 L ${x + 26} 540 L ${x - 26} 540 Z`} fill={on ? C.mustard : C.white} {...K} />
    <path d={`M ${x - 46} 540 L ${x} 506 L ${x + 46} 540 Z`} fill={P.iron} {...K} />
  </g>
);

const Curtain: React.FC<{ x: number; w: number; dir: 1 | -1; t: number; color: string; top?: number; bottom?: number }> = ({ x, w, dir, t, color, top = 0, bottom = WALL }) => {
  const sway = wobble(t, 0.15, 8);
  const inner = x + dir * w;
  return (
    <g>
      <path d={`M ${x} ${top} L ${inner} ${top} Q ${inner - dir * 40 + sway} ${(top + bottom) * 0.55} ${inner + dir * 10} ${bottom} L ${x} ${bottom} Z`} fill={color} {...K} />
      {range(4).map((i) => {
        const fx = x + dir * w * (0.2 + i * 0.2);
        return <path key={i} d={`M ${fx} ${top + 20} Q ${fx + dir * (10 + sway * 0.5)} ${(top + bottom) * 0.5} ${fx + dir * 6} ${bottom - 10}`} {...T(0.35, 5)} />;
      })}
      <path d={`M ${x + dir * w * 0.55} ${top} L ${inner} ${top} Q ${inner - dir * 40 + sway} ${(top + bottom) * 0.55} ${inner + dir * 10} ${bottom} L ${x + dir * w * 0.55} ${bottom} Z`} fill="url(#hatch)" />
    </g>
  );
};

// ---------- places ----------

const Apartment: Scene = ({ t }) => {
  const wall = mix(C.sky, C.paper, 0.45);
  return (
    <>
      <rect width={W} height={WALL} fill={wall} />
      <g {...T(0.09, 14)}>{range(14).map((i) => <line key={i} x1={i * 84 + 30} y1={0} x2={i * 84 + 30} y2={WALL} />)}</g>
      <Win id="apt" x={400} y={570} w={280} h={330} t={t} />
      <rect x={300} y={512} width={480} height={18} rx={9} fill={P.woodDark} {...K} />
      <Curtain x={330} w={90} dir={1} t={t} color={C.plum} top={520} bottom={980} />
      <Curtain x={750} w={90} dir={-1} t={t + 1} color={C.plum} top={520} bottom={980} />
      <Picture x={90} y={600} w={180} h={140} />
      <rect x={810} y={720} width={220} height={18} fill={P.woodLight} {...K} />
      {[[830, 70, C.red], [862, 84, C.navy], [894, 64, C.mustard], [922, 78, C.green]].map(([x, h, c]) => (
        <rect key={String(x)} x={x as number} y={720 - (h as number)} width={28} height={h as number} fill={c as string} {...K} strokeWidth={4} />
      ))}
      <Plant x={985} y={720} s={0.42} pot={C.teal} />
      <Sofa x={40} w={440} color={C.green} />
      <FloorLamp x={985} t={t} />
      <rect x={-10} y={WALL - 26} width={W + 20} height={26} fill={C.white} {...K} />
      <Floor y={WALL} fill={P.woodLight}>
        <Converge y0={WALL} gap={110} o={0.22} />
        <ellipse cx={540} cy={1290} rx={440} ry={80} fill={mix(C.mustard, C.paper, 0.35)} {...K} />
        <ellipse cx={540} cy={1290} rx={380} ry={60} fill="none" stroke={C.red} strokeWidth={8} strokeDasharray="26 18" opacity={0.6} />
      </Floor>
    </>
  );
};

const Office: Scene = ({ t }) => {
  const wall = mix(C.paper, C.sky, 0.4);
  const desk = (x: number, w: number, screen: string) => (
    <g>
      <rect x={x + w / 2 - 100} y={850} width={200} height={130} rx={10} fill={P.iron} {...K} />
      <rect x={x + w / 2 - 86} y={864} width={172} height={102} rx={4} fill={screen} />
      <path d={`M ${x + w / 2 - 70} 945 L ${x + w / 2 - 30} 920 L ${x + w / 2 + 6} 932 L ${x + w / 2 + 66} 884`} fill="none" stroke={C.green} strokeWidth={7} strokeLinecap="round" strokeLinejoin="round" />
      <rect x={x + w / 2 - 14} y={980} width={28} height={22} fill={P.iron} {...K} strokeWidth={4} />
      <rect x={x} y={1000} width={w} height={28} fill={P.woodLight} {...K} />
      <rect x={x + 24} y={1028} width={20} height={WALL - 1010} fill={P.iron} {...K} strokeWidth={4} />
      <rect x={x + w - 44} y={1028} width={20} height={WALL - 1010} fill={P.iron} {...K} strokeWidth={4} />
      <rect x={x + w - 150} y={1028} width={96} height={100} fill={mix(C.sky, C.navy, 0.25)} {...K} strokeWidth={5} />
      <rect x={x + w - 120} y={1050} width={36} height={10} rx={5} fill={C.white} {...K} strokeWidth={3} />
    </g>
  );
  return (
    <>
      <rect width={W} height={WALL} fill={wall} />
      <rect y={WALL - 260} width={W} height={260} fill={mix(wall, C.navy, 0.08)} />
      <line x1={0} y1={WALL - 260} x2={W} y2={WALL - 260} {...T(0.3, 4)} />
      <Win id="office" x={340} y={570} w={400} h={300} t={t} panes={3} frame={mix(C.white, C.sky, 0.3)} />
      <g>
        <circle cx={160} cy={650} r={64} fill={C.white} {...K} />
        {range(12).map((i) => <line key={i} x1={160 + Math.sin((i * Math.PI) / 6) * 50} y1={650 - Math.cos((i * Math.PI) / 6) * 50} x2={160 + Math.sin((i * Math.PI) / 6) * 56} y2={650 - Math.cos((i * Math.PI) / 6) * 56} {...K} strokeWidth={4} />)}
        <line x1={160} y1={650} x2={160 + 26 * Math.sin(1 + t * 0.05)} y2={650 - 26 * Math.cos(1 + t * 0.05)} {...K} strokeWidth={7} />
        <line x1={160} y1={650} x2={160 + 42 * Math.sin(t * 0.8)} y2={650 - 42 * Math.cos(t * 0.8)} {...K} strokeWidth={5} />
        <circle cx={160} cy={650} r={7} fill={C.red} />
      </g>
      <rect x={830} y={580} width={210} height={170} rx={8} fill={C.white} {...K} />
      <path d="M 856 720 L 856 610 M 856 720 L 1016 720" {...T(0.6, 4)} />
      {[[880, 40], [920, 60], [960, 82], [1000, 104]].map(([x, h]) => <rect key={x} x={x - 12} y={718 - h} width={24} height={h} fill={C.green} {...K} strokeWidth={4} />)}
      {desk(-20, 340, C.sky)}
      {desk(760, 340, mix(C.sky, C.mustard, 0.3))}
      <Plant x={540} y={WALL} s={0.85} pot={C.mustard} />
      <Floor y={WALL} fill={mix(C.navy, C.paper, 0.62)}>
        <Converge y0={WALL} gap={130} o={0.15} />
        <Rows y0={WALL} first={40} grow={1.18} o={0.15} />
      </Floor>
    </>
  );
};

const Cafe: Scene = ({ t }) => {
  const wall = mix(C.paper, C.mustard, 0.25);
  return (
    <>
      <rect width={W} height={WALL} fill={wall} />
      <g {...T(0.12, 4)}>
        {range(9).map((r) => range(12).map((c) => <rect key={`${r}-${c}`} x={c * 100 - (r % 2) * 50} y={830 + r * 40} width={100} height={40} />))}
      </g>
      {[170, 910].map((x, i) => (
        <g key={x} transform={`rotate(${wobble(t, 0.2, 2, i)}, ${x}, 0)`}>
          <circle cx={x} cy={560} r={120} fill="url(#pl-glow)" opacity={0.6} />
          <line x1={x} y1={0} x2={x} y2={500} {...K} strokeWidth={4} />
          <path d={`M ${x - 60} 560 L ${x + 60} 560 L ${x + 30} 500 L ${x - 30} 500 Z`} fill={C.green} {...K} />
          <ellipse cx={x} cy={562} rx={22} ry={10} fill={C.mustard} {...K} strokeWidth={4} />
        </g>
      ))}
      <rect x={360} y={560} width={360} height={270} rx={14} fill={P.woodDark} {...K} />
      <rect x={378} y={578} width={324} height={234} rx={8} fill={mix(C.ink, C.green, 0.3)} />
      <g stroke={C.white} strokeWidth={6} strokeLinecap="round" fill="none" opacity={0.8}>
        {[620, 670, 720, 770].map((y, i) => <path key={y} d={`M 410 ${y} q 20 -8 40 0 t 40 0 t 40 0 ${i % 2 ? "" : "t 40 0"}`} />)}
        {[620, 670, 720, 770].map((y) => <path key={`p${y}`} d={`M 600 ${y} L 616 ${y}`} />)}
        <path d="M 636 640 L 684 640 L 678 690 L 642 690 Z M 684 652 q 18 4 0 24" />
        <path d="M 648 626 q 6 -10 0 -18 M 664 626 q 6 -10 0 -18" />
      </g>
      <rect x={-10} y={980} width={W + 20} height={30} fill={P.woodLight} {...K} />
      <rect x={-10} y={1010} width={W + 20} height={WALL - 1010} fill={P.wood} {...K} />
      {range(6).map((i) => <rect key={i} x={i * 190 + 20} y={1030} width={150} height={96} rx={6} {...T(0.4, 4)} />)}
      <g>
        <rect x={60} y={860} width={190} height={120} rx={10} fill={P.stoneLight} {...K} />
        <rect x={80} y={832} width={150} height={30} rx={8} fill={P.iron} {...K} />
        <circle cx={155} cy={910} r={22} fill={C.white} {...K} strokeWidth={4} />
        <rect x={110} y={940} width={20} height={22} fill={P.iron} {...K} strokeWidth={4} />
        <rect x={180} y={940} width={20} height={22} fill={P.iron} {...K} strokeWidth={4} />
        <Smoke x={210} y={830} t={t} rise={180} drift={40} r={16} n={4} />
      </g>
      <g>
        <ellipse cx={900} cy={978} rx={90} ry={12} fill={C.white} {...K} strokeWidth={5} />
        <path d="M 836 970 Q 830 880 900 874 Q 970 880 964 970 Z" fill={C.white} fillOpacity={0.5} {...K} strokeWidth={5} />
        <rect x={852} y={920} width={96} height={50} rx={8} fill={mix(C.red, C.white, 0.5)} {...K} strokeWidth={4} />
        <path d="M 852 932 L 948 932" stroke={C.white} strokeWidth={8} />
        <circle cx={900} cy={912} r={10} fill={C.red} {...K} strokeWidth={4} />
      </g>
      {[[380, C.red], [436, C.green], [492, C.white]].map(([x, c]) => (
        <g key={String(x)}>
          <path d={`M ${x} 940 L ${(x as number) + 44} 940 L ${(x as number) + 38} 980 L ${(x as number) + 6} 980 Z`} fill={c as string} {...K} strokeWidth={4} />
          <rect x={(x as number) - 4} y={930} width={52} height={12} rx={4} fill={P.stoneLight} {...K} strokeWidth={4} />
        </g>
      ))}
      <Floor y={WALL} fill={C.white}>
        <Checker y0={WALL} a={mix(C.green, C.paper, 0.35)} b={C.white} />
      </Floor>
    </>
  );
};

const Bar: Scene = ({ t }) => {
  const wall = mix(C.plum, C.ink, 0.6);
  const swag = (x: number) => 560 + 70 * Math.sin((x / W) * Math.PI);
  const neon = mix(C.plum, C.white, 0.55);
  return (
    <>
      <rect width={W} height={WALL} fill={wall} />
      <rect width={W} height={WALL} fill="url(#hatch)" />
      {range(4).map((i) => {
        const a = wobble(t, 0.12, 18, i * 1.7);
        return <path key={i} d={`M ${150 + i * 260} 0 L ${150 + i * 260 - 120 + a * 6} ${WALL} L ${150 + i * 260 + 120 + a * 6} ${WALL} Z`} fill={[C.mustard, C.teal, C.plum, C.blue][i]} opacity={0.12} />;
      })}
      <path d={`M 0 ${swag(0)} ${range(20).map((i) => `L ${(i + 1) * 54} ${swag((i + 1) * 54)}`).join(" ")}`} fill="none" {...K} strokeWidth={4} />
      {range(13).map((i) => {
        const x = 40 + i * 84, on = Math.sin(t * 5 + i * 1.3) > -0.3;
        return <g key={i}><circle cx={x} cy={swag(x) + 20} r={14} fill={[C.mustard, C.red, C.green, C.sky][i % 4]} opacity={on ? 1 : 0.35} {...K} strokeWidth={4} />
          {on ? <circle cx={x} cy={swag(x) + 20} r={34} fill={C.mustard} opacity={0.15} /> : null}</g>;
      })}
      <g opacity={0.85 + 0.15 * Math.sin(t * 9)}>
        <circle cx={540} cy={760} r={150} fill={neon} opacity={0.12} />
        {[16, 7].map((w, i) => (
          <g key={w} fill="none" stroke={i ? C.white : neon} strokeWidth={w} strokeLinecap="round" strokeLinejoin="round">
            <path d="M 470 690 L 610 690 L 540 770 Z M 540 770 L 540 850 M 500 850 L 580 850" />
            <path d="M 585 690 L 620 650" /><circle cx={628} cy={642} r={12} />
          </g>
        ))}
      </g>
      {[[30, 360], [720, 330]].map(([x0, w]) => [780, 900].map((y, r) => (
        <g key={`${x0}-${y}`}>
          {range(Math.floor(w / 56)).map((i) => <Bottle key={i} x={x0 + 34 + i * 56} y={y} h={90 + ((i + r) % 3) * 16} c={[C.green, C.mustard, C.red, C.sky, C.plum][(i + r * 2) % 5]} />)}
          <rect x={x0} y={y} width={w} height={16} fill={P.woodLight} {...K} strokeWidth={5} />
        </g>
      )))}
      <rect x={-10} y={980} width={W + 20} height={28} fill={mix(P.woodDark, C.ink, 0.2)} {...K} />
      <rect x={-10} y={1008} width={W + 20} height={WALL - 1008} fill={mix(P.wood, C.plum, 0.3)} {...K} />
      <line x1={0} y1={1110} x2={W} y2={1110} stroke={C.mustard} strokeWidth={10} />
      <line x1={0} y1={1110} x2={W} y2={1110} {...T(0.6, 3)} />
      <Floor y={WALL} fill={mix(C.ink, C.plum, 0.35)}>
        {range(6).map((i) => (
          <ellipse key={i} cx={slide(i * 190, t, i % 2 ? 60 : -50, 120)} cy={1300 + (i % 3) * 120} rx={110} ry={26} fill={[C.mustard, C.teal, C.plum][i % 3]} opacity={0.3} />
        ))}
      </Floor>
    </>
  );
};

const Shirt: React.FC<{ x: number; y: number; c: string; t: number; i: number }> = ({ x, y, c, t, i }) => (
  <g transform={`rotate(${wobble(t, 0.4, 3, i)}, ${x}, ${y})`}>
    <path d={`M ${x} ${y} L ${x} ${y - 14} Q ${x + 12} ${y - 22} ${x + 4} ${y - 32}`} fill="none" {...K} strokeWidth={4} />
    <path d={`M ${x - 40} ${y + 8} L ${x + 40} ${y + 8}`} {...K} strokeWidth={5} />
    <path d={`M ${x - 42} ${y + 12} L ${x - 16} ${y + 2} Q ${x} ${y + 16} ${x + 16} ${y + 2} L ${x + 42} ${y + 12} L ${x + 60} ${y + 44} L ${x + 38} ${y + 56} L ${x + 38} ${y + 140} L ${x - 38} ${y + 140} L ${x - 38} ${y + 56} L ${x - 60} ${y + 44} Z`} fill={c} {...K} strokeWidth={5} />
  </g>
);

const Shop: Scene = ({ t }) => {
  const wall = mix(C.paper, C.plum, 0.12);
  return (
    <>
      <rect width={W} height={WALL} fill={wall} />
      <g {...T(0.08, 30)}>{range(8).map((i) => <line key={i} x1={i * 150} y1={0} x2={i * 150} y2={WALL} />)}</g>
      <rect x={30} y={700} width={330} height={14} rx={7} fill={P.iron} {...K} />
      <rect x={40} y={700} width={14} height={WALL - 700} fill={P.iron} {...K} strokeWidth={4} />
      <rect x={336} y={700} width={14} height={WALL - 700} fill={P.iron} {...K} strokeWidth={4} />
      {[C.red, C.teal, C.mustard, C.blue, C.green].map((c, i) => <Shirt key={i} x={90 + i * 56} y={712} c={c} t={t} i={i} />)}
      <g transform={`rotate(${wobble(t, 0.3, 4)}, 540, 520)`}>
        <line x1={540} y1={470} x2={540} y2={560} {...K} strokeWidth={4} />
        <path d="M 440 600 L 540 556 L 640 600 L 640 780 Q 640 800 620 800 L 460 800 Q 440 800 440 780 Z" fill={C.red} {...K} />
        <circle cx={540} cy={594} r={12} fill={wall} {...K} strokeWidth={4} />
        <text x={540} y={740} fontSize={130} fontFamily="LilitaOne" textAnchor="middle" fill={C.white} stroke={C.ink} strokeWidth={10} paintOrder="stroke">%</text>
      </g>
      <rect x={730} y={600} width={330} height={WALL - 600} fill={P.woodLight} {...K} />
      {[740, 880, 1010].map((y, r) => (
        <g key={y}>
          <rect x={730} y={y - 14} width={330} height={16} fill={P.wood} {...K} strokeWidth={5} />
          {range(4).map((i) => (
            <g key={i}>
              {range(3).map((k) => <rect key={k} x={750 + i * 78} y={y - 14 - (k + 1) * 26} width={66} height={26} rx={6} fill={[C.blue, C.red, C.mustard, C.green, C.plum][(i + k + r) % 5]} {...K} strokeWidth={4} />)}
            </g>
          ))}
        </g>
      ))}
      <rect x={950} y={600} width={110} height={WALL - 600} fill="url(#hatch)" />
      <Plant x={540} y={WALL} s={0.7} pot={C.teal} />
      <Floor y={WALL} fill={mix(P.woodLight, C.paper, 0.35)}>
        <Converge y0={WALL} gap={120} o={0.18} />
      </Floor>
    </>
  );
};

const Street: Scene = ({ t }) => (
  <>
    <Sky id="street" top={mix(C.sky, C.teal, 0.25)} bottom={mix(C.sky, C.paper, 0.6)} h={WALL} />
    <Clouds t={t} list={[[200, 420, 180], [800, 340, 150]]} v={8} />
    <Birds t={t} y={480} x0={300} v={40} n={3} />
    <Block x={-30} w={300} top={560} color={mix(C.red, C.paper, 0.25)} awning={C.green} seed={1} t={t} />
    <Block x={270} w={290} top={650} color={mix(C.teal, C.paper, 0.35)} awning={C.red} seed={2} t={t} />
    <Block x={560} w={270} top={520} color={mix(C.mustard, C.paper, 0.2)} awning={C.blue} seed={3} t={t} />
    <Block x={830} w={280} top={620} color={mix(C.blue, C.paper, 0.4)} awning={C.mustard} seed={4} t={t} />
    <Floor y={WALL} fill={P.stoneLight}>
      <g {...T(0.22)}>{range(10).map((i) => <line key={i} x1={i * 130 - 40} y1={WALL} x2={i * 130 - 120} y2={H} />)}</g>
      <Rows y0={WALL} first={50} grow={1.25} o={0.2} />
    </Floor>
    <StreetLamp x={540} t={t} />
  </>
);

const Kitchen: Scene = ({ t }) => {
  const wall = mix(C.paper, C.green, 0.12);
  const cab = mix(C.teal, C.paper, 0.25);
  const cabinet = (x: number, y: number, w: number, h: number) => (
    <g>
      <rect x={x} y={y} width={w} height={h} fill={cab} {...K} />
      {range(Math.round(w / 110)).map((i) => {
        const dw = w / Math.round(w / 110);
        return <g key={i}><rect x={x + i * dw + 12} y={y + 12} width={dw - 24} height={h - 24} rx={6} {...T(0.5, 4)} /><rect x={x + i * dw + dw / 2 - 14} y={y + h - 34} width={28} height={9} rx={4} fill={C.mustard} {...K} strokeWidth={3} /></g>;
      })}
      <rect x={x + w * 0.66} y={y} width={w * 0.34} height={h} fill="url(#hatch)" />
    </g>
  );
  return (
    <>
      <rect width={W} height={WALL} fill={wall} />
      <g {...T(0.18, 3)}>
        {range(6).map((r) => range(22).map((c) => <rect key={`${r}-${c}`} x={c * 50} y={820 + r * 30} width={50} height={30} />))}
      </g>
      {cabinet(20, 560, 330, 200)}
      {cabinet(730, 560, 330, 200)}
      <Win id="kitchen" x={410} y={570} w={260} h={230} t={t} />
      <Plant x={470} y={812} s={0.34} pot={C.red} />
      <rect x={-10} y={980} width={W + 20} height={28} fill={P.stoneLight} {...K} />
      {cabinet(-10, 1008, W + 20, WALL - 1008)}
      <rect x={120} y={960} width={220} height={24} rx={6} fill={P.iron} {...K} />
      <g>
        <path d="M 170 960 L 170 900 Q 170 880 190 880 L 290 880 Q 310 880 310 900 L 310 960 Z" fill={C.red} {...K} />
        <rect x={160} y={868} width={160} height={18} rx={9} fill={mix(C.red, C.ink, 0.2)} {...K} strokeWidth={5} />
        <line x1={310} y1={910} x2={350} y2={900} {...K} strokeWidth={10} />
        <Smoke x={230} y={860} t={t} rise={200} drift={30} r={18} n={5} />
      </g>
      <g>
        <rect x={600} y={970} width={200} height={14} rx={6} fill={P.stone} {...K} strokeWidth={5} />
        <path d="M 760 970 L 760 910 Q 760 890 740 890 L 720 890" fill="none" stroke={C.ink} strokeWidth={16} strokeLinecap="round" />
        <path d="M 760 970 L 760 910 Q 760 890 740 890 L 720 890" fill="none" stroke={P.stoneLight} strokeWidth={7} strokeLinecap="round" />
      </g>
      <Floor y={WALL} fill={C.white}>
        <Checker y0={WALL} a={mix(C.red, C.paper, 0.6)} b={C.white} gap={110} />
      </Floor>
    </>
  );
};

const Beach: Scene = ({ t }) => {
  const sand = mix(C.mustard, C.paper, 0.6);
  return (
    <>
      <Sky id="beach" top={mix(C.sky, C.teal, 0.35)} bottom={mix(C.sky, C.paper, 0.5)} h={1000} />
      <g transform={`translate(850, 660) rotate(${t * 8})`}>
        {range(12).map((i) => <path key={i} d="M -8 -78 L 0 -110 L 8 -78 Z" transform={`rotate(${i * 30})`} fill={C.mustard} {...K} strokeWidth={4} />)}
      </g>
      <circle cx={850} cy={660} r={64} fill={C.mustard} {...K} />
      <Clouds t={t} list={[[220, 560, 170], [640, 470, 130]]} v={9} />
      <Birds t={t} y={620} x0={100} v={35} n={2} />
      <rect x={-10} y={930} width={W + 20} height={140} fill={C.sea} {...K} />
      <rect x={-10} y={930} width={W + 20} height={24} fill={mix(C.sea, C.navy, 0.25)} />
      <Wavelets t={t} y0={970} y1={1050} n={10} seed={5} />
      <g transform={`translate(${slide(200, t, 18, 120)}, ${935 + wobble(t, 0.3, 3)})`}>
        <path d="M -40 0 L 40 0 L 30 16 L -30 16 Z" fill={C.white} {...K} strokeWidth={4} />
        <path d="M 0 -4 L 0 -80 L 34 -8 Z" fill={C.red} {...K} strokeWidth={4} />
      </g>
      <Floor y={1060} fill={sand}>
        <path d={`M -10 1060 ${range(12).map((i) => `q 45 ${14 + wobble(t, 0.3, 4, i)} 90 0`).join(" ")}`} fill={mix(sand, C.white, 0.35)} {...K} strokeWidth={4} />
        {range(40).map((i) => <circle key={i} cx={rand(i + 3) * W} cy={1100 + rand(i + 9) * 800} r={3} fill={C.ink} opacity={0.2} />)}
      </Floor>
      <g>
        <line x1={120} y1={1210} x2={150} y2={800} {...K} strokeWidth={10} />
        <path d="M -30 840 Q 140 690 320 820 Z" fill={C.white} {...K} />
        <path d="M -30 840 Q 40 760 150 752 Q 90 790 60 834 Z" fill={C.red} {...K} strokeWidth={5} />
        <path d="M 150 752 Q 200 780 230 826 L 320 820 Q 260 750 150 752 Z" fill={C.red} {...K} strokeWidth={5} />
        <rect x={40} y={1170} width={200} height={50} rx={8} fill={C.teal} {...K} transform="rotate(-4, 140, 1195)" />
      </g>
      <g>
        <path d="M 1010 1180 Q 960 960 1000 760" fill="none" stroke={C.ink} strokeWidth={40} strokeLinecap="round" />
        <path d="M 1010 1180 Q 960 960 1000 760" fill="none" stroke={P.wood} strokeWidth={28} strokeLinecap="round" />
        {[[-120, 30], [-60, -40], [10, -50], [70, -10], [110, 50]].map(([dx, dy], i) => (
          <path key={i} d={`M 1000 760 Q ${1000 + dx * 0.6} ${760 + dy - 60} ${1000 + dx} ${760 + dy + 40} Q ${1000 + dx * 0.5} ${760 + dy - 10} 1000 760 Z`} fill={i % 2 ? P.grass : P.grassDark} {...K} strokeWidth={5} />
        ))}
      </g>
      <g transform={`translate(560, ${1215 + Math.abs(wobble(t, 0.5, 14)) * -1})`}>
        <circle r={36} fill={C.white} {...K} />
        <path d="M -36 0 A 36 36 0 0 1 0 -36 L 0 0 Z" fill={C.red} />
        <path d="M 0 36 A 36 36 0 0 1 36 0 L 0 0 Z" fill={C.blue} />
        <circle r={36} fill="none" {...K} />
      </g>
    </>
  );
};

const Storm: Scene = ({ t }) => {
  const ph = (t * 0.8) % 2.6;
  const flash = ph < 0.08 || (ph > 0.16 && ph < 0.22);
  const crash = "M 100 640 L 220 700 L 300 670 L 420 820 L 520 790 L 640 960 L 760 930 L 900 1080";
  return (
    <>
      <Sky id="storm" top={mix(C.navy, C.ink, 0.45)} bottom={mix(C.navy, C.paperShade, 0.3)} h={WALL} />
      <path d={crash} fill="none" stroke={C.ink} strokeWidth={30} strokeLinejoin="round" strokeLinecap="round" opacity={0.85} />
      <path d={crash} fill="none" stroke={C.red} strokeWidth={18} strokeLinejoin="round" strokeLinecap="round" />
      <path d="M 860 1030 L 930 1100 L 860 1110 Z" fill={C.red} {...K} />
      <Skyline x={-20} y={WALL} w={W + 40} seed={31} night n={8} />
      <Clouds t={t} list={[[180, 600, 300], [620, 560, 340], [980, 620, 260]]} v={4} fill={mix(C.navy, C.ink, 0.35)} />
      {flash ? (
        <>
          <rect width={W} height={WALL} fill={C.white} opacity={0.3} />
          <path d="M 640 600 L 560 800 L 630 800 L 520 1000 L 720 760 L 640 760 L 720 600 Z" fill={C.mustard} {...K} />
        </>
      ) : null}
      {range(46).map((i) => {
        const x = (i * 97) % W, y = loop(i * 211 + t * 1100, 1500) - 100;
        return <line key={i} x1={x} y1={y} x2={x - 14} y2={y + 50} stroke={C.sky} strokeWidth={5} strokeLinecap="round" opacity={0.6} />;
      })}
      <Floor y={WALL} fill={mix(C.navy, C.ink, 0.25)}>
        {[[200, 1290, 150], [760, 1330, 190], [480, 1420, 120]].map(([x, y, r], i) => (
          <g key={i}>
            <ellipse cx={x} cy={y} rx={r} ry={r * 0.18} fill={mix(C.navy, C.sky, 0.35)} {...K} strokeWidth={4} />
            <ellipse cx={x} cy={y} rx={((t * 60 + i * 40) % r)} ry={((t * 60 + i * 40) % r) * 0.18} fill="none" stroke={C.white} strokeWidth={3} opacity={0.5} />
          </g>
        ))}
      </Floor>
    </>
  );
};

const Stage: Scene = ({ t }) => (
  <>
    <rect width={W} height={WALL} fill={mix(C.navy, C.ink, 0.4)} />
    {range(30).map((i) => (
      <circle key={i} cx={rand(i + 1) * W} cy={200 + rand(i + 7) * 800} r={3 + (i % 3)} fill={C.white} opacity={0.2 + 0.3 * Math.abs(Math.sin(t * 2 + i))} />
    ))}
    {[270, 810].map((x, i) => (
      <path key={x} d={`M ${x - 30 + wobble(t, 0.1, 30, i)} 0 L ${x + 30 + wobble(t, 0.1, 30, i)} 0 L ${x + 220} ${WALL + 60} L ${x - 220} ${WALL + 60} Z`} fill={C.mustard} opacity={0.16} />
    ))}
    <Curtain x={-10} w={190} dir={1} t={t} color={C.red} top={0} bottom={WALL} />
    <Curtain x={W + 10} w={190} dir={-1} t={t + 1} color={C.red} top={0} bottom={WALL} />
    <path d={`M -10 0 L ${W + 10} 0 L ${W + 10} 150 ${range(6).map((i) => `Q ${W - (i + 0.5) * 180} 230 ${W - (i + 1) * 180} 150`).join(" ")} Z`} fill={mix(C.red, C.ink, 0.2)} {...K} />
    <path d={`M -10 140 ${range(6).map((i) => `Q ${(i + 0.5) * 180} 220 ${(i + 1) * 180} 140`).join(" ")}`} fill="none" stroke={C.mustard} strokeWidth={8} />
    <Floor y={WALL} fill={P.wood}>
      <Rows y0={WALL} first={30} grow={1.2} o={0.3} />
      {[270, 810].map((x) => <ellipse key={x} cx={x} cy={WALL + 100} rx={200} ry={40} fill={C.mustard} opacity={0.22} />)}
    </Floor>
  </>
);

const Park: Scene = ({ t }) => (
  <>
    <Sky id="park" top={mix(C.sky, C.teal, 0.2)} bottom={mix(C.sky, C.paper, 0.6)} h={WALL} />
    <Clouds t={t} list={[[200, 470, 190], [760, 380, 150], [1000, 560, 120]]} v={10} />
    <Birds t={t} y={560} x0={500} v={40} n={3} />
    <path d="M -20 980 Q 250 840 560 960 Q 800 860 1100 960 L 1100 1160 L -20 1160 Z" fill={P.grassLight} {...K} />
    <Tree x={110} y={WALL} s={1.9} />
    <Tree x={990} y={WALL + 10} s={1.6} c={P.grass} />
    <Floor y={WALL} fill={P.grass}>
      <path d={`M 400 ${WALL} L 680 ${WALL} L 900 ${H} L 180 ${H} Z`} fill={P.dirt} {...K} strokeWidth={4} />
      <Tufts n={30} seed={11} y0={WALL + 20} />
      {[[90, 1300, C.red], [140, 1320, C.mustard], [960, 1290, C.plum], [1010, 1320, C.white]].map(([x, y, c], i) => (
        <circle key={i} cx={x as number} cy={y as number} r={12} fill={c as string} {...K} strokeWidth={4} />
      ))}
    </Floor>
    <g>
      <rect x={430} y={1090} width={220} height={20} rx={6} fill={P.woodLight} {...K} />
      <rect x={430} y={1040} width={220} height={18} rx={6} fill={P.woodLight} {...K} />
      <rect x={444} y={1060} width={14} height={30} fill={P.iron} {...K} strokeWidth={4} />
      <rect x={622} y={1060} width={14} height={30} fill={P.iron} {...K} strokeWidth={4} />
      <rect x={448} y={1110} width={14} height={50} fill={P.iron} {...K} strokeWidth={4} />
      <rect x={618} y={1110} width={14} height={50} fill={P.iron} {...K} strokeWidth={4} />
    </g>
  </>
);


// ---------- added for long-video stories: a plane cabin, a restaurant, a party, a wedding ----------
const Plane: Scene = ({ t }) => {
  const wall = mix(C.paper, C.sky, 0.55);
  const seat = (x: number, w: number, color: string, big: boolean) => (
    <g key={x}>
      <rect x={x} y={big ? 760 : 820} width={w} height={big ? 330 : 270} rx={big ? 40 : 26} fill={color} {...K} />
      <rect x={x + 12} y={big ? 772 : 832} width={w - 24} height={big ? 60 : 44} rx={18} fill={mix(color, C.white, 0.35)} {...K} strokeWidth={4} />
      {big ? <rect x={x - 16} y={980} width={w + 32} height={40} rx={14} fill={mix(color, C.ink, 0.2)} {...K} /> : null}
    </g>
  );
  return (
    <>
      <rect width={W} height={WALL} fill={wall} />
      {/* overhead bins and a curved ceiling */}
      <path d={`M 0 420 Q ${W / 2} 330 ${W} 420 L ${W} 560 L 0 560 Z`} fill={mix(wall, C.white, 0.5)} {...K} />
      {range(5).map((i) => <line key={i} x1={i * 230 + 60} y1={420 - (i === 2 ? 30 : 15)} x2={i * 230 + 60} y2={560} {...T(0.3, 4)} />)}
      {/* round windows with sky going by */}
      {range(5).map((i) => (
        <g key={i}>
          <rect x={i * 220 + 40} y={620} width={100} height={130} rx={48} fill={mix(C.sky, C.white, 0.2)} {...K} />
          <rect x={i * 220 + 60 + ((t * 30 + i * 40) % 60) - 20} y={660} width={46} height={18} rx={9} fill={C.white} opacity={0.9} />
        </g>
      ))}
      {/* business on the left: wide seats; the curtain in the middle; economy on the right: narrow seats */}
      {seat(40, 280, C.navy, true)}
      {[620, 760, 900].map((x) => seat(x, 120, C.teal, false))}
      <rect x={510} y={560} width={60} height={WALL - 560} fill={C.plum} {...K} />
      {range(4).map((i) => <path key={i} d={`M ${516 + i * 14} 570 Q ${520 + i * 14 + Math.sin(t * 1.5 + i) * 4} 840 ${516 + i * 14} ${WALL - 10}`} {...T(0.35, 3)} />)}
      <rect x={490} y={548} width={100} height={18} rx={9} fill={P.iron} {...K} />
      <rect x={-10} y={WALL - 26} width={W + 20} height={26} fill={mix(wall, C.ink, 0.15)} {...K} />
      <Floor y={WALL} fill={mix(C.navy, C.paperShade, 0.55)}>
        <rect x={0} y={WALL + 40} width={W} height={30} fill={C.red} opacity={0.35} />
      </Floor>
    </>
  );
};

const Restaurant: Scene = ({ t }) => {
  const wall = mix(C.red, C.paper, 0.72);
  const table = (x: number) => (
    <g key={x}>
      <path d={`M ${x - 150} 1020 L ${x + 150} 1020 L ${x + 170} 1110 L ${x - 170} 1110 Z`} fill={C.white} {...K} />
      <rect x={x - 12} y={1110} width={24} height={110} fill={P.woodDark} {...K} />
      <rect x={x - 8} y={960} width={16} height={60} fill={C.white} {...K} strokeWidth={4} />
      <path d={`M ${x} ${948 + Math.sin(t * 9 + x) * 3} q -10 -18 0 -32 q 10 14 0 32 Z`} fill={C.mustard} {...K} strokeWidth={3} />
    </g>
  );
  return (
    <>
      <rect width={W} height={WALL} fill={wall} />
      <rect y={760} width={W} height={WALL - 760} fill={P.wood} {...K} />
      {range(9).map((i) => <line key={i} x1={i * 130} y1={760} x2={i * 130} y2={WALL} {...T(0.25, 4)} />)}
      {[180, 540, 900].map((x, i) => (
        <g key={x}>
          <line x1={x} y1={0} x2={x} y2={360} stroke={C.ink} strokeWidth={5} />
          <path d={`M ${x - 70} 420 Q ${x} 330 ${x + 70} 420 Z`} fill={C.mustard} {...K} />
          <circle cx={x} cy={440} r={80 + Math.sin(t * 2 + i) * 4} fill="url(#pl-glow)" />
        </g>
      ))}
      <Picture x={420} y={560} w={240} h={150} frame={P.woodDark} />
      {table(250)}
      {table(830)}
      <Floor y={WALL} fill={P.woodLight}><Checker y0={WALL} a={P.woodLight} b={mix(P.woodLight, C.ink, 0.12)} /></Floor>
    </>
  );
};

const Party: Scene = ({ t }) => {
  const wall = mix(C.mustard, C.paper, 0.75);
  const colors = [C.red, C.teal, C.mustard, C.plum, C.green, C.blue];
  return (
    <>
      <rect width={W} height={WALL} fill={wall} />
      {/* bunting */}
      <path d="M -20 470 Q 270 560 540 480 Q 810 400 1100 490" fill="none" stroke={C.ink} strokeWidth={5} />
      {range(10).map((i) => {
        const x = i * 112 + 10, y = 470 + Math.sin((i / 9) * Math.PI * 2) * 40 + 30;
        return <path key={i} d={`M ${x} ${y - 30} L ${x + 60} ${y - 30} L ${x + 30} ${y + 34} Z`} fill={colors[i % colors.length]} {...K} strokeWidth={4} />;
      })}
      {/* balloons */}
      {[[120, 700, C.red], [210, 640, C.teal], [900, 660, C.plum], [990, 720, C.mustard]].map(([x, y, c], i) => (
        <g key={i} transform={`translate(0, ${Math.sin(t * 1.4 + i) * 10})`}>
          <path d={`M ${x} ${(y as number) + 70} Q ${(x as number) + 20} ${(y as number) + 200} ${x} ${WALL - 120}`} {...T(0.5, 3)} />
          <ellipse cx={x as number} cy={y as number} rx={52} ry={66} fill={c as string} {...K} />
          <ellipse cx={(x as number) - 16} cy={(y as number) - 22} rx={10} ry={16} fill={C.white} opacity={0.5} />
        </g>
      ))}
      {/* the cake on a table */}
      <rect x={380} y={1000} width={320} height={22} fill={P.woodDark} {...K} />
      <rect x={400} y={1022} width={20} height={150} fill={P.woodDark} {...K} />
      <rect x={660} y={1022} width={20} height={150} fill={P.woodDark} {...K} />
      <rect x={440} y={910} width={200} height={90} rx={12} fill={C.white} {...K} />
      <path d="M 440 930 Q 470 950 500 930 Q 530 950 560 930 Q 590 950 620 930 Q 640 940 640 930" fill="none" stroke={C.plum} strokeWidth={8} />
      {[480, 540, 600].map((x, i) => (
        <g key={x}><rect x={x - 5} y={870} width={10} height={40} fill={colors[i]} {...K} strokeWidth={3} />
          <path d={`M ${x} ${862 + Math.sin(t * 10 + i) * 2} q -8 -14 0 -26 q 8 12 0 26 Z`} fill={C.mustard} {...K} strokeWidth={3} /></g>
      ))}
      <Floor y={WALL} fill={mix(C.sky, C.paperShade, 0.5)}><Converge y0={WALL} gap={120} o={0.18} /></Floor>
    </>
  );
};

const Wedding: Scene = ({ t }) => (
  <>
    <Sky id="wed" top={P.skyTop} bottom={P.skyLow} />
    <Clouds t={t} list={[[120, 260, 220], [760, 200, 260]]} v={6} />
    <Tree x={80} y={WALL} s={1.1} />
    <Tree x={1010} y={WALL} s={1.2} />
    {/* the arch, with flowers */}
    <path d="M 330 1150 L 330 640 Q 540 380 750 640 L 750 1150" fill="none" stroke={C.ink} strokeWidth={46} strokeLinecap="round" />
    <path d="M 330 1150 L 330 640 Q 540 380 750 640 L 750 1150" fill="none" stroke={C.white} strokeWidth={30} strokeLinecap="round" />
    {range(14).map((i) => {
      const a = Math.PI * (i / 13);
      const x = 540 - Math.cos(a) * 215, y = 600 - Math.sin(a) * 175;
      return <circle key={i} cx={x} cy={y} r={22} fill={[C.red, C.mustard, C.plum, C.white][i % 4]} {...K} strokeWidth={4} />;
    })}
    {/* chairs and petals */}
    {[80, 200, 880, 1000].map((x) => (
      <g key={x}><rect x={x - 40} y={1060} width={80} height={16} fill={C.white} {...K} strokeWidth={4} />
        <rect x={x - 40} y={980} width={14} height={160} fill={C.white} {...K} strokeWidth={4} /></g>
    ))}
    {range(12).map((i) => {
      const k = ((t * 0.15 + rand(i) ) % 1);
      return <ellipse key={i} cx={(rand(i + 7) * W + t * 20) % W} cy={300 + k * 900} rx={9} ry={5} fill={C.red} opacity={0.7} transform={`rotate(${i * 40 + t * 60}, ${(rand(i + 7) * W + t * 20) % W}, ${300 + k * 900})`} />;
    })}
    <Floor y={WALL} fill={P.grass}><Tufts n={14} seed={5} /></Floor>
    <rect x={460} y={WALL} width={160} height={H - WALL} fill={mix(C.white, C.red, 0.15)} opacity={0.9} />
  </>
);

const SCENES: Record<string, Scene> = {
  apartment: Apartment, office: Office, cafe: Cafe, bar: Bar, shop: Shop, street: Street, kitchen: Kitchen,
  beach: Beach, storm: Storm, stage: Stage, park: Park, plane: Plane, restaurant: Restaurant, party: Party, wedding: Wedding,
};

export const Place: React.FC<{ kind: string; t: number }> = ({ kind, t }) => {
  const S = SCENES[kind] ?? Park;
  return (
    <g>
      <PlaceDefs />
      <S t={t} />
    </g>
  );
};
