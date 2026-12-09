// Objects for Money Twins, centred on (0,0), drawn in a 300x300 box and scaled to `size`.
// Same technique as Odd Footnotes' objects (flat fill, shade crescent, gloss streak, ink outline), redrawn for
// money stories. Every `icon` in config/scenarios.json (coffee, party, phone, car, food, tv, ticket, bag, game,
// plane) plus the fund and a few props must be in OBJECT_KINDS. Generic things only: no brands or logos.
import React from "react";
import { C, STROKE, rand, wobble } from "./theme";

export const OBJECT_KINDS = [
  "coffee", "party", "phone", "car", "food", "tv", "ticket", "bag", "game", "plane",
  "fund", "bill", "coin", "money_bag", "gold_bar", "mug", "pan", "laptop", "piggy", "calendar",
  "boarding_pass", "guitar", "binder", "gift", "suitcase", "ring", "book", "cookie", "house_key",
  "cake", "gifts", "toast", "bus", "train", "letter", "boxes", "watch",
] as const;

// ---------- colour helpers ----------
const rgb = (c: string): number[] | null => {
  let h = c.trim().replace("#", "");
  if (h.length === 3) h = h.split("").map((x) => x + x).join("");
  return /^[0-9a-f]{6}$/i.test(h) ? [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16)) : null;
};
const mix = (a: string, b: string, k: number) => {
  const A = rgb(a), Bc = rgb(b);
  if (!A || !Bc) return a;
  return "#" + A.map((v, i) => Math.round(v + (Bc[i] - v) * k).toString(16).padStart(2, "0")).join("");
};
const dk = (c: string, k = 0.25) => mix(c, C.ink, k);
const lt = (c: string, k = 0.45) => mix(c, C.white, k);

const GOLD = C.mustard, GOLD_L = lt(C.mustard, 0.5);
const WOOD = "#B27A4B", WOOD_D = dk(WOOD, 0.3);
const IRON = mix(C.navy, C.white, 0.2), STEEL = mix(C.sky, C.white, 0.4);
const PINK = mix(C.red, C.white, 0.5), BONE = mix(C.white, C.paperDark, 0.35);
const STONE = mix(C.paperDark, C.sky, 0.5), PARCH = mix(C.paperDark, C.white, 0.4);
const GLASS = mix(C.sky, C.white, 0.45), GINGER = mix(C.mustard, C.red, 0.35);

// ---------- path helpers ----------
const f1 = (n: number) => Math.round(n * 10) / 10;
const rr = (x: number, y: number, w: number, h: number, r = 0) => {
  r = Math.min(r, w / 2, h / 2);
  return `M${x + r},${y} H${x + w - r} Q${x + w},${y} ${x + w},${y + r} V${y + h - r} Q${x + w},${y + h} ${x + w - r},${y + h} H${x + r} Q${x},${y + h} ${x},${y + h - r} V${y + r} Q${x},${y} ${x + r},${y} Z`;
};
const el = (cx: number, cy: number, rx: number, ry = rx) =>
  `M${cx - rx},${cy} a${rx},${ry} 0 1 0 ${2 * rx},0 a${rx},${ry} 0 1 0 ${-2 * rx},0 Z`;
const pt = (cx: number, cy: number, r: number, deg: number) => {
  const a = (deg * Math.PI) / 180;
  return `${f1(cx + r * Math.cos(a))},${f1(cy + r * Math.sin(a))}`;
};
const arc = (cx: number, cy: number, r: number, a0: number, a1: number) => `M${pt(cx, cy, r, a0)} A${r},${r} 0 0 1 ${pt(cx, cy, r, a1)}`;
const star = (cx: number, cy: number, R: number, r: number, n = 5, rot = -90) =>
  "M" + Array.from({ length: n * 2 }, (_, i) => pt(cx, cy, i % 2 ? r : R, rot + (i * 180) / n)).join(" L") + " Z";
/** Wobbly round blob (wax seal, splats). */
const blob = (cx: number, cy: number, r: number, amp: number, n: number) =>
  "M" + Array.from({ length: 48 }, (_, i) => pt(cx, cy, r + amp * Math.sin((i / 48) * Math.PI * 2 * n), (i / 48) * 360)).join(" L") + " Z";
/** Scalloped "fluffy" ellipse (feathers, smoke). */
const fluff = (cx: number, cy: number, rx: number, ry: number, n: number, k: number, rot = 0) => {
  const P = (a: number, s: number) => {
    const t = ((a + rot) * Math.PI) / 180;
    return `${f1(cx + rx * s * Math.cos(t))},${f1(cy + ry * s * Math.sin(t))}`;
  };
  let d = `M${P(0, 1)}`;
  for (let i = 0; i < n; i++) d += ` Q${P(((i + 0.5) * 360) / n, 1 + k)} ${P(((i + 1) * 360) / n, 1)}`;
  return d + " Z";
};

// ---------- drawing primitives ----------
const S = { stroke: C.ink, strokeWidth: STROKE, strokeLinejoin: "round" as const, strokeLinecap: "round" as const };
const LN = { ...S, fill: "none" };
const THIN = { ...LN, strokeWidth: STROKE * 0.7 };

/** A solid body: flat fill, clipped details, a shade crescent (bottom-right), ink outline on top. */
const B: React.FC<{ d: string; f: string; o?: number; sh?: number; hatch?: boolean; children?: React.ReactNode }> = ({
  d, f, o = 14, sh = 0.17, hatch, children,
}) => {
  const id = "ob" + React.useId().replace(/[^a-zA-Z0-9]/g, "");
  const m = `url(#${id}m)`;
  return (
    <g>
      <path d={d} fill={f} />
      {children ? (
        <>
          <clipPath id={`${id}c`}><path d={d} /></clipPath>
          <g clipPath={`url(#${id}c)`}>{children}</g>
        </>
      ) : null}
      {o > 0 ? (
        <>
          <mask id={`${id}m`}>
            <path d={d} fill="#fff" />
            <path d={d} fill="#000" transform={`translate(${-o},${-o * 0.85})`} />
          </mask>
          <path d={d} fill={C.ink} opacity={sh} mask={m} />
          {hatch ? <path d={d} fill="url(#hatch)" mask={m} /> : null}
        </>
      ) : null}
      <path d={d} fill="none" {...S} />
    </g>
  );
};
/** Gloss streak. */
const Hi: React.FC<{ d: string; w?: number; o?: number }> = ({ d, w = 8, o = 0.75 }) => (
  <path d={d} fill="none" stroke={C.white} strokeWidth={w} strokeLinecap="round" strokeLinejoin="round" opacity={o} />
);
/** Thick outlined stroke (legs, stems, fuses, ropes). */
const Limb: React.FC<{ d: string; c: string; w?: number }> = ({ d, c, w = 12 }) => (
  <g fill="none" strokeLinecap="round" strokeLinejoin="round">
    <path d={d} stroke={C.ink} strokeWidth={w + STROKE * 2} />
    <path d={d} stroke={c} strokeWidth={w} />
  </g>
);
const Sparkle: React.FC<{ x: number; y: number; r: number }> = ({ x, y, r }) => (
  <path d={star(x, y, r, r * 0.32, 4)} fill={C.white} {...S} strokeWidth={STROKE * 0.7} />
);
const Eye: React.FC<{ x: number; y: number; r?: number }> = ({ x, y, r = 7 }) => (
  <g>
    <circle cx={x} cy={y} r={r} fill={C.ink} />
    <circle cx={x - r * 0.3} cy={y - r * 0.35} r={r * 0.35} fill={C.white} />
  </g>
);

type P = { t: number; c?: string };

const bar = (x: number, y: number) => (
  <g key={`${x},${y}`}>
    <B d={`M${x - 66},${y + 34} L${x + 66},${y + 34} L${x + 52},${y} L${x - 52},${y} Z`} f={GOLD} o={9}>
      <Hi d={`M${x - 42},${y + 24} L${x - 34},${y + 9}`} w={6} />
    </B>
    <B d={`M${x - 52},${y} L${x + 52},${y} L${x + 40},${y - 20} L${x - 40},${y - 20} Z`} f={GOLD_L} o={0} />
  </g>
);

const DRAW: Record<string, (p: P) => React.ReactElement> = {
  coin: () => (
    <g transform="translate(-6,-6)">
      <B d={el(12, 12, 112)} f={dk(GOLD, 0.3)} o={0} />
      <B d={el(0, 0, 112)} f={GOLD}>
        <Hi d={arc(0, 0, 96, 195, 250)} w={9} />
      </B>
      <path d={el(0, 0, 84)} {...THIN} />
      <B d={star(0, 0, 50, 22)} f={GOLD_L} o={7} />
    </g>
  ),

  money_bag: () => (
    <g transform="translate(-6,4)">
      <B d="M-36,-62 C-130,-30 -140,110 -52,118 L52,118 C140,110 130,-30 36,-62 Z" f={mix(C.paperShade, WOOD, 0.3)} hatch>
        <Hi d="M-82,0 C-96,30 -96,60 -86,86" />
      </B>
      <B d="M-36,-58 C-52,-78 -72,-98 -60,-112 C-44,-102 -28,-106 -16,-122 C-6,-108 6,-108 16,-122 C28,-106 44,-102 60,-112 C72,-98 52,-78 36,-58 Z" f={mix(C.paperShade, WOOD, 0.3)} o={8} />
      <Limb d="M30,-64 C58,-58 64,-36 50,-18" c={C.red} w={7} />
      <B d={rr(-46, -74, 92, 20, 10)} f={C.red} o={5} />
      <B d={el(0, 42, 36)} f={GOLD} o={7}>
        <Hi d={arc(0, 42, 27, 200, 250)} w={5} />
      </B>
      <B d={star(0, 42, 19, 8)} f={GOLD_L} o={0} />
      <B d={el(112, 110, 24, 10)} f={GOLD} o={0} />
      <B d={el(106, 84, 18, 20)} f={GOLD} o={5} />
    </g>
  ),

  gold_bar: () => (
    <g transform="translate(0,-24)">
      {bar(-67, 40)}
      {bar(67, 40)}
      {bar(0, -4)}
      <Sparkle x={96} y={-58} r={20} />
      <Sparkle x={-100} y={-30} r={12} />
    </g>
  ),

  coffee: ({ t, c }) => {
    const sleeve = c ?? C.red, lid = mix(C.paperShade, C.ink, 0.18);
    return (
      <g transform="translate(0,14)">
        <Steam t={t} y={-124} />
        <B d="M-74,-74 L74,-74 L58,122 L-58,122 Z" f={C.white} sh={0.14}>
          <path d="M-90,-6 L90,-6 L90,60 L-90,60 Z" {...THIN} fill={sleeve} />
          <path d={el(0, 27, 13, 18)} fill={dk(sleeve, 0.3)} />
          <path d="M-2,11 Q-8,27 -2,43" fill="none" stroke={lt(sleeve, 0.5)} strokeWidth={4} strokeLinecap="round" />
          <Hi d="M-52,-56 L-46,-24 M-42,76 L-38,104" w={9} />
        </B>
        <B d={rr(-88, -102, 176, 34, 14)} f={lid} o={6} />
        <B d={rr(-58, -124, 116, 26, 10)} f={lid} o={5} />
      </g>
    );
  },

  mug: ({ t, c }) => {
    const col = c ?? C.green;
    return (
      <g transform="translate(-10,18)">
        <Steam t={t} y={-90} />
        <Limb d="M80,-40 C142,-40 142,60 76,56" c={col} w={18} />
        <B d={rr(-88, -76, 176, 172, 26)} f={col}>
          <path d="M-100,-22 L100,-22 L100,-2 L-100,-2 Z" {...THIN} fill={C.white} strokeWidth={3} />
          <Hi d="M-64,10 L-64,64" w={10} />
        </B>
        <B d={el(0, -76, 88, 16)} f={lt(col, 0.25)} o={0} />
        <path d={el(0, -74, 72, 10)} {...THIN} fill={WOOD_D} strokeWidth={3} />
      </g>
    );
  },

  party: ({ t, c }) => {
    const drink = c ?? C.plum;
    return (
      <g transform="translate(-6,-4)">
        {Array.from({ length: 7 }, (_, i) => {
          const a = (i / 7) * Math.PI * 2 + 0.4, r = 128 + wobble(t, 0.7, 6, i);
          return <rect key={i} x={f1(Math.cos(a) * r)} y={f1(Math.sin(a) * r * 0.8 - 10)} width={18} height={10}
            fill={[C.red, C.mustard, C.teal, C.blue, C.green][i % 5]} stroke={C.ink} strokeWidth={3}
            transform={`rotate(${i * 50 + t * 40}, ${f1(Math.cos(a) * r)}, ${f1(Math.sin(a) * r * 0.8 - 10)})`} />;
        })}
        <Limb d="M8,-50 L74,-128" c={WOOD} w={5} />
        <g transform="translate(78,-128) rotate(28)">
          <B d="M-62,0 Q0,-74 62,0 Q47,-12 31,0 Q15,-12 0,0 Q-15,-12 -31,0 Q-47,-12 -62,0 Z" f={C.red} o={6}>
            <path d="M0,-40 L-31,0 M0,-40 L31,0" {...THIN} strokeWidth={3} opacity={0.5} />
          </B>
        </g>
        <Limb d="M0,28 L0,108" c={GLASS} w={12} />
        <B d={el(0, 112, 64, 14)} f={GLASS} o={5} />
        <B d="M-112,-94 L112,-94 L0,30 Z" f={GLASS} sh={0.1}>
          <path d="M-84,-62 L84,-62 L0,30 Z" fill={drink} />
          <Hi d="M-74,-80 L-30,-34" w={8} />
        </B>
        <B d={el(-58, -100, 18)} f={C.red} o={4}><Hi d="M-64,-106 L-60,-110" w={5} /></B>
      </g>
    );
  },

  phone: ({ c }) => {
    const apps = [C.red, C.green, C.mustard, C.blue, C.plum, C.teal];
    return (
      <g transform="rotate(-8)">
        <B d={rr(-72, -130, 144, 260, 28)} f={IRON}><Hi d="M-60,-100 L-60,-40" w={6} /></B>
        <B d={rr(-56, -108, 112, 206, 12)} f={c ?? C.sky} o={0}>
          {Array.from({ length: 12 }, (_, i) => (
            <path key={i} d={rr(-44 + (i % 3) * 32, -92 + Math.floor(i / 3) * 34, 24, 24, 7)} {...THIN} fill={apps[i % 6]} strokeWidth={3} />
          ))}
          <Hi d="M30,-96 L44,-82" w={6} o={0.5} />
        </B>
        <rect x={-20} y={-123} width={40} height={8} rx={4} fill={C.ink} />
        <circle cx={0} cy={114} r={8} fill="none" stroke={C.ink} strokeWidth={4} />
      </g>
    );
  },

  car: ({ c }) => {
    const body = c ?? C.red;
    return (
      <g transform="translate(0,8)">
        <B d="M-138,40 L-138,2 Q-136,-18 -110,-22 L-70,-28 L-40,-74 Q-32,-84 -16,-84 L54,-84 Q70,-84 80,-72 L110,-30 L128,-24 Q142,-18 142,6 L142,40 Q142,52 130,52 L-126,52 Q-138,52 -138,40 Z" f={body}>
          <path d="M-138,18 L142,18" {...THIN} opacity={0.35} />
          <path d="M20,-30 L20,44" {...THIN} />
          <path d={rr(32, -16, 24, 8, 4)} fill={C.ink} />
          <Hi d="M-122,-6 L-82,-12" w={7} />
        </B>
        <B d="M-56,-30 L-34,-68 Q-30,-74 -22,-74 L12,-74 L12,-30 Z" f={GLASS} o={5}><Hi d="M-30,-40 L-16,-64" w={6} /></B>
        <B d="M28,-30 L28,-74 L52,-74 Q60,-74 66,-66 L92,-30 Z" f={GLASS} o={5} />
        <B d={el(134, -4, 8, 10)} f={GOLD_L} o={0} />
        <B d={rr(-144, -10, 12, 18, 4)} f={dk(C.red, 0.3)} o={0} />
        {[-80, 86].map((x) => (
          <g key={x}>
            <B d={el(x, 52, 36)} f={C.ink} o={0} />
            <B d={el(x, 52, 16)} f={STEEL} o={0} />
          </g>
        ))}
      </g>
    );
  },

  food: ({ c }) => {
    const band = c ?? C.red;
    return (
      <g transform="translate(-8,18)">
        <Limb d="M24,-44 L104,-142" c={WOOD} w={7} />
        <Limb d="M42,-40 L126,-126" c={WOOD} w={7} />
        <path d="M-72,-70 Q0,-160 72,-70" fill="none" stroke={C.ink} strokeWidth={6} strokeLinecap="round" />
        <path d="M-62,-62 Q-42,-96 -20,-66 Q0,-98 20,-66 Q42,-96 62,-62 Z" {...THIN} fill={GOLD_L} />
        <B d="M-92,-64 L92,-64 L68,112 L-68,112 Z" f={C.white} sh={0.14}>
          <path d="M-100,-8 L100,-8 L100,30 L-100,30 Z" {...THIN} fill={band} />
          <path d={star(0, 11, 13, 6)} fill={C.white} />
          <Hi d="M-70,-44 L-60,-20 M-56,46 L-50,86" w={8} />
        </B>
        <B d="M-92,-64 L-114,-106 L-34,-94 L-22,-64 Z" f={lt(C.paperDark, 0.3)} o={5} />
        <B d="M92,-64 L114,-106 L34,-94 L22,-64 Z" f={lt(C.paperDark, 0.3)} o={5} />
      </g>
    );
  },

  tv: ({ c }) => (
    <g transform="translate(0,-6)">
      <Limb d="M-44,124 L0,94 L44,124" c={IRON} w={10} />
      <B d={rr(-138, -98, 276, 190, 18)} f={IRON}><Hi d="M-124,-70 L-124,-20" w={6} /></B>
      <B d={rr(-120, -82, 240, 152, 8)} f={c ?? C.teal} o={0}>
        <path d="M-130,40 Q-60,-6 0,28 Q60,60 130,6 L130,80 L-130,80 Z" {...THIN} fill={C.green} strokeWidth={3} />
        <circle cx={-70} cy={-40} r={18} fill={GOLD_L} />
        <B d="M-16,-40 L32,-10 L-16,20 Z" f={C.white} o={0} />
        <Hi d="M-104,-66 L-64,-66" w={7} o={0.5} />
      </B>
      <circle cx={118} cy={80} r={5} fill={C.red} />
    </g>
  ),

  ticket: ({ c }) => {
    const col = c ?? C.mustard;
    const marked = new Set([1, 4, 6]);
    return (
      <g transform="rotate(-10)">
        <B d="M-132,-80 L132,-80 L132,-24 A24,24 0 0 0 132,24 L132,80 L-132,80 L-132,24 A24,24 0 0 0 -132,-24 Z" f={col} hatch>
          <path d="M-72,-80 L-72,80" {...THIN} strokeDasharray="10 12" />
          <path d={star(-102, 0, 24, 10)} {...THIN} fill={C.white} strokeWidth={4} />
          {Array.from({ length: 8 }, (_, i) => {
            const x = -36 + (i % 4) * 44, y = -26 + Math.floor(i / 4) * 52;
            return <circle key={i} cx={x} cy={y} r={16} fill={marked.has(i) ? C.red : C.white} stroke={C.ink} strokeWidth={4} />;
          })}
        </B>
      </g>
    );
  },

  bag: ({ c }) => {
    const col = c ?? C.red;
    return (
      <g transform="translate(0,18)">
        <Limb d="M-46,-66 Q-46,-134 0,-134 Q46,-134 46,-66" c={dk(col, 0.25)} w={10} />
        <B d="M-96,-72 L96,-72 L110,114 L-110,114 Z" f={col} hatch>
          <path d="M-100,-44 L100,-44" {...THIN} opacity={0.35} />
          <Hi d="M-78,-26 L-86,60" w={9} />
        </B>
        <B d="M0,52 C-46,18 -32,-24 0,-2 C32,-24 46,18 0,52 Z" f={C.white} o={5} />
      </g>
    );
  },

  game: ({ c }) => {
    const col = c ?? C.plum;
    return (
      <g transform="translate(0,8)">
        <Limb d="M0,-58 C0,-110 60,-100 72,-138" c={IRON} w={6} />
        <B d="M-80,-58 L80,-58 C130,-58 150,0 140,60 C132,104 92,110 70,74 L50,46 L-50,46 L-70,74 C-92,110 -132,104 -140,60 C-150,0 -130,-58 -80,-58 Z" f={col}>
          <Hi d="M-112,-30 C-124,0 -128,30 -122,56" w={9} />
        </B>
        <B d="M-92,-30 L-72,-30 L-72,-10 L-52,-10 L-52,10 L-72,10 L-72,30 L-92,30 L-92,10 L-112,10 L-112,-10 L-92,-10 Z" f={IRON} o={0} />
        {([[70, -22, C.mustard], [96, 0, C.red], [70, 22, C.green], [44, 0, C.blue]] as [number, number, string][]).map(([x, y, f]) => (
          <B key={`${x}${y}`} d={el(x, y, 12)} f={f} o={0} />
        ))}
        <path d={rr(-26, -6, 20, 10, 5)} fill={C.ink} />
        <path d={rr(6, -6, 20, 10, 5)} fill={C.ink} />
      </g>
    );
  },

  plane: ({ t, c }) => {
    const stripe = c ?? C.red;
    return (
      <g transform={`translate(0,${f1(wobble(t, 0.5, 6))}) rotate(-12)`}>
        <B d="M-6,-16 L-48,-92 L-20,-94 L44,-16 Z" f={dk(C.white, 0.12)} o={5} />
        <B d="M-112,-12 L-128,-84 L-98,-84 L-70,-28 Z" f={stripe} o={5} />
        <B d="M-140,-4 Q-140,-34 -110,-34 L100,-34 Q150,-30 152,0 Q150,28 100,30 L-110,30 Q-140,30 -140,-4 Z" f={C.white}>
          <path d="M-160,6 L170,6 L170,18 L-160,18 Z" fill={stripe} />
          {Array.from({ length: 7 }, (_, i) => <circle key={i} cx={-84 + i * 26} cy={-12} r={7} fill={GLASS} stroke={C.ink} strokeWidth={3} />)}
          <path d="M110,-26 Q134,-22 144,-8 L114,-8 Z" {...THIN} fill={GLASS} strokeWidth={3} />
          <Hi d="M-104,-26 L40,-26" w={5} />
        </B>
        <B d="M-24,10 L-74,98 L-44,100 L48,10 Z" f={C.white} o={6} />
        <B d={rr(-30, 30, 54, 22, 11)} f={STEEL} o={3} />
      </g>
    );
  },

  fund: ({ c }) => {
    const col = c ?? C.green;
    return (
      <g transform="translate(-8,0)">
        <B d={rr(-118, -112, 236, 196, 18)} f={C.white} sh={0.12}>
          {[-62, -14, 34].map((y) => <path key={y} d={`M-118,${y} L118,${y}`} {...THIN} strokeWidth={3} opacity={0.18} />)}
          {[[-78, 40], [-38, 64], [2, 54], [42, 96]].map(([x, h]) => <path key={x} d={rr(x - 14, 84 - h, 28, h + 10, 4)} {...THIN} fill={lt(col, 0.5)} strokeWidth={3} />)}
          <path d="M-96,48 L-50,8 L-10,24 L36,-28 L80,-70" fill="none" stroke={C.ink} strokeWidth={24} strokeLinecap="round" strokeLinejoin="round" />
          <path d="M-96,48 L-50,8 L-10,24 L36,-28 L80,-70" fill="none" stroke={col} strokeWidth={12} strokeLinecap="round" strokeLinejoin="round" />
          <path d="M60,-92 L104,-96 L98,-50 Z" fill={col} stroke={C.ink} strokeWidth={5} strokeLinejoin="round" />
        </B>
        {[0, 1, 2].map((i) => {
          const y = 104 - i * 20;
          return (
            <g key={i}>
              <B d={`M62,${y} L62,${y + 14} A44,15 0 0 0 150,${y + 14} L150,${y} Z`} f={dk(GOLD, 0.2)} o={0} />
              <B d={el(106, y, 44, 15)} f={GOLD} o={0} />
            </g>
          );
        })}
      </g>
    );
  },

  bill: ({ c }) => {
    const col = c ?? C.sage;
    return (
      <g transform="rotate(-8)">
        <B d={rr(-136, -72, 272, 144, 10)} f={col} hatch>
          <path d={rr(-118, -56, 236, 112, 6)} {...THIN} strokeWidth={3} opacity={0.55} />
          <path d={el(0, 0, 42, 48)} {...THIN} fill={lt(col, 0.35)} strokeWidth={4} />
          <text x={0} y={22} fontSize={64} fontFamily="LilitaOne" textAnchor="middle" fill={dk(col, 0.55)}>$</text>
          {[[-92, -32], [92, -32], [-92, 32], [92, 32]].map(([x, y]) => <path key={`${x}${y}`} d={el(x, y, 12)} {...THIN} fill={lt(col, 0.3)} strokeWidth={3} />)}
        </B>
      </g>
    );
  },

  pan: () => (
    <g transform="translate(-26,0) rotate(-6)">
      <B d={rr(80, -14, 96, 26, 12)} f={WOOD}><Hi d="M96,-6 L150,-6" w={5} /></B>
      <B d={el(-10, 0, 104, 42)} f={IRON}><Hi d="M-90,-14 C-80,-30 -60,-36 -40,-38" w={7} /></B>
      <path d={el(-10, -6, 84, 28)} {...THIN} fill={dk(IRON, 0.35)} strokeWidth={4} />
      <g transform="translate(-14,-8) scale(1,0.6)">
        <B d={blob(0, 0, 46, 5, 5)} f={C.white} o={0} />
        <B d={el(6, -4, 18)} f={GOLD} o={0} />
      </g>
    </g>
  ),

  laptop: ({ c }) => (
    <g transform="translate(0,14)">
      <B d={rr(-112, -126, 224, 152, 12)} f={IRON} />
      <B d={rr(-98, -112, 196, 124, 6)} f={c ?? C.sky} o={0}>
        {[-86, -66, -46].map((y, i) => <path key={y} d={`M-80,${y} L${-10 - i * 20},${y}`} stroke={C.white} strokeWidth={8} strokeLinecap="round" />)}
        <path d="M-70,0 L-30,-24 L4,-12 L70,-70" fill="none" stroke={C.green} strokeWidth={8} strokeLinecap="round" strokeLinejoin="round" />
      </B>
      <B d="M-126,26 L126,26 L152,58 L-152,58 Z" f={STEEL} o={6}>
        <path d="M-34,44 L34,44" stroke={C.ink} strokeWidth={5} strokeLinecap="round" opacity={0.4} />
      </B>
    </g>
  ),

  piggy: ({ t }) => {
    const pk = PINK, drop = (t * 0.8) % 1;
    return (
      <g transform="translate(-6,14)">
        <g transform={`translate(0,${f1(-168 + drop * 80)})`} opacity={f1(1 - drop * 0.6)}>
          <B d={el(0, 0, 26)} f={GOLD} o={3}><path d={star(0, 0, 12, 5)} fill={GOLD_L} /></B>
        </g>
        {[-64, -24, 34, 74].map((x) => <B key={x} d={rr(x - 15, 36, 30, 60, 9)} f={dk(pk, 0.12)} o={0} />)}
        <Limb d="M-120,-14 C-152,-24 -142,-56 -124,-46" c={pk} w={6} />
        <B d={el(0, -6, 126, 90)} f={pk}><Hi d="M-98,-40 C-90,-62 -70,-80 -48,-86" w={9} /></B>
        <B d="M26,-82 L52,-124 L72,-74 Z" f={dk(pk, 0.1)} o={4} />
        <B d={el(122, 6, 24, 30)} f={dk(pk, 0.08)} o={4} />
        <path d={el(116, -2, 4, 7)} fill={C.ink} />
        <path d={el(130, -2, 4, 7)} fill={C.ink} />
        <Eye x={78} y={-30} r={9} />
        <path d="M-32,-92 L30,-94" stroke={C.ink} strokeWidth={9} strokeLinecap="round" />
      </g>
    );
  },

  // ---------- props for long-video stories
  boarding_pass: ({ c }) => (
    <g transform="rotate(-8)">
      <B d="M-140,-70 L140,-70 L140,70 L-140,70 Z" f={C.white}>
        <rect x={-140} y={-70} width={280} height={40} fill={c ?? C.teal} />
        <path d="M60,-70 L60,70" {...THIN} strokeDasharray="10 10" />
      </B>
      <path d="M-110,-2 L-30,-2 M-110,22 L-50,22 M-110,46 L-70,46" {...THIN} />
      <g transform="translate(100, 15) scale(0.32)"><path d="M-80,0 L80,-10 Q100,-10 100,0 Q100,10 80,10 L-80,0 Z M-20,-4 L-60,-60 L-36,-60 L20,-6 Z M-20,6 L-60,60 L-36,60 L20,6 Z M-70,-2 L-90,-30 L-78,-30 L-56,-2 Z" fill={C.ink} /></g>
    </g>
  ),
  guitar: ({ c }) => (
    <g transform="rotate(-35)">
      <rect x={-14} y={-150} width={28} height={150} fill="#8A6A48" {...S} />
      <rect x={-22} y={-170} width={44} height={36} rx={8} fill="#5A3A22" {...S} />
      <B d="M0,-10 C70,-10 70,40 50,55 C80,80 80,140 0,140 C-80,140 -80,80 -50,55 C-70,40 -70,-10 0,-10 Z" f={c ?? C.red} />
      <circle cx={0} cy={65} r={20} fill={C.ink} />
      <path d="M-6,-150 L-6,120 M6,-150 L6,120" stroke={C.white} strokeWidth={2} opacity={0.8} />
    </g>
  ),
  binder: ({ c }) => (
    <g>
      <B d="M-100,-130 L100,-130 L100,130 L-100,130 Z" f={c ?? C.blue} />
      {[-80, -30, 20, 70].map((y, i) => <rect key={y} x={100} y={y} width={28} height={40} rx={6} fill={[C.red, C.mustard, C.green, C.plum][i]} {...S} strokeWidth={4} />)}
      <rect x={-60} y={-70} width={120} height={60} rx={6} fill={C.white} {...S} strokeWidth={4} />
      <path d="M-44,-48 L44,-48 M-44,-30 L20,-30" {...THIN} />
    </g>
  ),
  gift: ({ c }) => (
    <g>
      <B d="M-110,-40 L110,-40 L110,110 L-110,110 Z" f={c ?? C.plum} />
      <rect x={-125} y={-80} width={250} height={45} rx={8} fill={mix(c ?? C.plum, C.white, 0.2)} {...S} />
      <rect x={-18} y={-80} width={36} height={190} fill={C.mustard} {...S} strokeWidth={4} />
      <path d="M0,-80 C-60,-150 -110,-90 0,-80 C110,-90 60,-150 0,-80 Z" fill={C.mustard} {...S} />
    </g>
  ),
  suitcase: ({ c }) => (
    <g>
      <path d="M-40,-110 L-40,-140 L40,-140 L40,-110" fill="none" stroke={C.ink} strokeWidth={14} strokeLinejoin="round" />
      <B d="M-120,-110 L120,-110 L120,110 L-120,110 Z" f={c ?? C.teal} />
      <path d="M-60,-110 L-60,110 M60,-110 L60,110" {...THIN} />
      <circle cx={-80} cy={122} r={14} fill={C.ink} /><circle cx={80} cy={122} r={14} fill={C.ink} />
    </g>
  ),
  ring: () => (
    <g>
      <B d="M-90,20 L90,20 L90,120 L-90,120 Z" f={C.plum} />
      <circle cx={0} cy={-10} r={60} fill="none" stroke={C.ink} strokeWidth={26} />
      <circle cx={0} cy={-10} r={60} fill="none" stroke={C.mustard} strokeWidth={16} />
      <path d="M-26,-96 L26,-96 L40,-76 L0,-40 L-40,-76 Z" fill={C.sky} {...S} strokeWidth={5} />
    </g>
  ),
  watch: () => (
    <g transform="rotate(-8)">
      {/* a wristwatch: leather strap, gold case, white dial */}
      <rect x={-46} y={-160} width={92} height={320} rx={24} fill="#7A5232" {...S} />
      {[-120, -95, 95, 120].map((y) => <circle key={y} cx={0} cy={y} r={6} fill={C.ink} />)}
      <rect x={80} y={-16} width={22} height={32} rx={6} fill={C.mustard} {...S} strokeWidth={5} />
      <circle cx={0} cy={0} r={88} fill={C.mustard} {...S} />
      <circle cx={0} cy={0} r={68} fill={C.white} {...S} strokeWidth={5} />
      {Array.from({ length: 12 }, (_, k) => k * 30).map((a) => (
        <line key={a} x1={0} y1={-56} x2={0} y2={a % 90 ? -50 : -44} stroke={C.ink} strokeWidth={a % 90 ? 4 : 7} strokeLinecap="round" transform={`rotate(${a})`} />))}
      <line x1={0} y1={0} x2={0} y2={-46} stroke={C.ink} strokeWidth={7} strokeLinecap="round" />
      <line x1={0} y1={0} x2={30} y2={12} stroke={C.ink} strokeWidth={8} strokeLinecap="round" />
      <circle cx={0} cy={0} r={7} fill={C.red} stroke={C.ink} strokeWidth={3} />
    </g>
  ),
  book: ({ c }) => (
    <g transform="rotate(-6)">
      <B d="M-110,-130 L100,-130 L100,130 L-110,130 Z" f={c ?? C.green} />
      <rect x={-110} y={-130} width={26} height={260} fill={mix(c ?? C.green, C.ink, 0.25)} {...S} strokeWidth={4} />
      <rect x={-50} y={-60} width={110} height={40} rx={6} fill={C.white} {...S} strokeWidth={4} />
    </g>
  ),
  cookie: () => (
    <g>
      <path d="M-130,40 L130,40 L100,100 L-100,100 Z" fill={C.white} {...S} />
      <B d="M0,-80 C60,-80 90,-40 90,0 C90,50 50,70 0,70 C-50,70 -90,50 -90,0 C-90,-40 -60,-80 0,-80 Z" f={mix(C.mustard, "#8A6A48", 0.4)} />
      {[[-30, -30], [20, -40], [40, 10], [-20, 20], [5, -5]].map(([x, y], i) => <ellipse key={i} cx={x} cy={y} rx={10} ry={8} fill="#5A3A22" />)}
    </g>
  ),
  house_key: () => (
    <g transform="rotate(-30)">
      <circle cx={-70} cy={0} r={55} fill={C.mustard} {...S} />
      <circle cx={-70} cy={0} r={20} fill={C.paper} {...S} strokeWidth={5} />
      <B d="M-20,-16 L130,-16 L130,16 L110,16 L110,40 L90,40 L90,16 L70,16 L70,34 L50,34 L50,16 L-20,16 Z" f={C.mustard} />
    </g>
  ),
  cake: ({ t }) => (
    <g>
      <path d="M-140,100 L140,100 L120,124 L-120,124 Z" fill={C.white} {...S} />
      <B d="M-115,10 L115,10 L115,100 L-115,100 Z" f={mix(C.mustard, "#8A6A48", 0.35)} />
      <B d="M-115,10 C-80,40 -60,0 -30,30 C0,0 30,40 60,10 C80,36 100,4 115,10 L115,-20 L-115,-20 Z" f={C.white} o={5} />
      <B d="M-95,-20 L95,-20 L95,-70 L-95,-70 Z" f={C.red} o={5} />
      {[-60, 0, 60].map((x, i) => (
        <g key={x}>
          <rect x={x - 8} y={-130} width={16} height={60} rx={4} fill={[C.blue, C.mustard, C.green][i]} {...S} strokeWidth={4} />
          <path d={`M${x},-136 C${x - 12 + wobble(t, 3, 3, i)},-150 ${x - 4},-170 ${x},-178 C${x + 6},-166 ${x + 12},-150 ${x},-136 Z`} fill={C.mustard} {...S} strokeWidth={3} />
        </g>
      ))}
    </g>
  ),
  gifts: ({ c }) => (
    <g>
      {[[-70, 20, c ?? C.plum, 0.8], [80, 40, C.teal, 0.68]].map(([x, y, col, k], i) => (
        <g key={i} transform={`translate(${x}, ${y}) scale(${k}) rotate(${i ? 6 : -4})`}>
          <B d="M-110,-40 L110,-40 L110,110 L-110,110 Z" f={col as string} />
          <rect x={-125} y={-80} width={250} height={45} rx={8} fill={mix(col as string, C.white, 0.2)} {...S} />
          <rect x={-18} y={-80} width={36} height={190} fill={C.mustard} {...S} strokeWidth={4} />
          <rect x={-90} y={20} width={60} height={34} rx={4} fill={C.white} {...S} strokeWidth={4} />
          <path d="M0,-80 C-60,-150 -110,-90 0,-80 C110,-90 60,-150 0,-80 Z" fill={C.mustard} {...S} />
        </g>
      ))}
    </g>
  ),
  toast: ({ c }) => (
    <g>
      {[-1, 1].map((d) => (
        <g key={d} transform={`translate(${d * 52}, 10) rotate(${-d * 16})`}>
          <Limb d="M0,20 L0,96" c={GLASS} w={10} />
          <B d={el(0, 100, 44, 10)} f={GLASS} o={4} />
          <B d="M-46,-110 L46,-110 C46,-30 30,20 0,24 C-30,20 -46,-30 -46,-110 Z" f={GLASS} sh={0.1}>
            <path d="M-42,-60 L42,-60 C40,-20 26,14 0,16 C-26,14 -40,-20 -42,-60 Z" fill={c ?? C.mustard} />
          </B>
        </g>
      ))}
      {[[-14, -150], [0, -172], [16, -148]].map(([x, y], i) => <path key={i} d={`M${x},${y} L${x * 1.6},${y - 26}`} stroke={C.ink} strokeWidth={6} strokeLinecap="round" />)}
    </g>
  ),
  bus: ({ c }) => (
    <g>
      <B d="M-140,-80 Q-140,-110 -110,-110 L120,-110 Q145,-110 145,-80 L145,70 L-140,70 Z" f={c ?? C.mustard} />
      {[-110, -55, 0, 55].map((x) => <rect key={x} x={x} y={-90} width={45} height={50} rx={6} fill={mix(C.sky, C.white, 0.4)} {...S} strokeWidth={4} />)}
      <rect x={100} y={-90} width={34} height={110} rx={5} fill={mix(C.sky, C.white, 0.4)} {...S} strokeWidth={4} />
      <path d="M-140,0 L95,0" {...THIN} />
      <circle cx={-85} cy={72} r={26} fill={C.ink} /><circle cx={-85} cy={72} r={10} fill={C.paperDark} />
      <circle cx={90} cy={72} r={26} fill={C.ink} /><circle cx={90} cy={72} r={10} fill={C.paperDark} />
      <rect x={-100} y={-140} width={110} height={24} rx={5} fill={C.ink} />
      <rect x={-92} y={-134} width={94} height={12} rx={3} fill={C.mustard} />
    </g>
  ),
  train: ({ c }) => (
    <g>
      <path d="M-150,95 L150,95" stroke={C.ink} strokeWidth={8} />
      {[-120, -60, 0, 60, 120].map((x) => <rect key={x} x={x - 6} y={95} width={12} height={16} fill={WOOD} {...S} strokeWidth={3} />)}
      <B d="M-130,-100 Q-130,-125 -100,-125 L100,-125 Q130,-125 130,-100 L130,70 L-130,70 Z" f={c ?? C.teal} />
      <rect x={-95} y={-100} width={190} height={70} rx={14} fill={mix(C.sky, C.white, 0.4)} {...S} strokeWidth={5} />
      <circle cx={-70} cy={30} r={14} fill={C.mustard} {...S} strokeWidth={4} /><circle cx={70} cy={30} r={14} fill={C.mustard} {...S} strokeWidth={4} />
      <path d="M-120,70 L-90,95 M120,70 L90,95" stroke={C.ink} strokeWidth={8} strokeLinecap="round" />
    </g>
  ),
  boxes: () => (
    // two taped moving boxes, one on the other
    <g>
      <B d="M-130,0 L120,0 L120,110 L-130,110 Z" f="#C99A62" />
      <path d="M-5,0 L-5,110" stroke={mix(C.mustard, C.white, 0.3)} strokeWidth={22} />
      <path d="M-5,0 L-5,110" {...THIN} />
      <g transform="rotate(-4)">
        <B d="M-95,-115 L105,-115 L105,0 L-95,0 Z" f="#D8AC74" />
        <path d="M5,-115 L5,0" stroke={mix(C.mustard, C.white, 0.3)} strokeWidth={20} />
        <path d="M-70,-40 L-20,-40" {...THIN} />
      </g>
    </g>
  ),
  letter: () => (
    <g transform="rotate(-5)">
      <B d="M-130,-85 L130,-85 L130,85 L-130,85 Z" f={C.white} />
      <path d="M-130,-85 L0,15 L130,-85" fill="none" stroke={C.ink} strokeWidth={6} strokeLinejoin="round" />
      <rect x={70} y={-70} width={44} height={50} rx={4} fill={C.red} {...S} strokeWidth={4} />
      <path d="M-100,45 L-20,45 M-100,62 L-50,62" {...THIN} />
    </g>
  ),
  calendar: ({ c }) => (
    <g transform="rotate(-4)">
      <B d={rr(-112, -100, 224, 214, 16)} f={C.white} sh={0.12}>
        <path d="M-120,-110 L120,-110 L120,-44 L-120,-44 Z" {...THIN} fill={c ?? C.red} />
        {Array.from({ length: 12 }, (_, i) => <path key={i} d={rr(-84 + (i % 4) * 44, -24 + Math.floor(i / 4) * 42, 28, 26, 5)} fill={C.paperDark} />)}
        <path d={el(48, 54, 26, 22)} fill="none" stroke={C.red} strokeWidth={7} />
      </B>
      {[-56, 56].map((x) => <Limb key={x} d={`M${x},-122 L${x},-84`} c={STEEL} w={10} />)}
    </g>
  ),
};

/** Rising steam over a hot drink. */
const Steam: React.FC<{ t: number; y: number }> = ({ t, y }) => (
  <g>
    {[-22, 22].map((x, i) => {
      const sw = wobble(t, 0.6, 8, i * 2);
      return (
        <path key={x} d={`M${x},${y} C${f1(x - 18 + sw)},${y - 22} ${f1(x + 16 - sw)},${y - 40} ${f1(x + sw / 2)},${y - 66}`} fill="none" stroke={C.white}
          strokeWidth={9} strokeLinecap="round" opacity={f1(0.6 + 0.3 * Math.sin(t * 2 + i * 2))} />
      );
    })}
  </g>
);

export const Obj: React.FC<{ kind: string; size?: number; t?: number; color?: string }> = ({ kind, size = 300, t = 0, color }) => {
  const draw = DRAW[kind] ?? DRAW.coin;
  return <g transform={`scale(${size / 300})`}>{draw({ t, c: color })}</g>;
};
