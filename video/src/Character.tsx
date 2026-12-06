// Max and Sam, two fictional twin brothers drawn in the paper-and-ink cartoon style. Feet at (0, 0), about 540 px tall.
// Max: glasses, side-parted brown hair, blue sweater. Sam: curly dark hair, yellow hoodie, a beard that grows.
// A small rig: big head that tilts and turns a little toward where he looks, a pear-shaped body that breathes, arms and
// legs with elbows and knees, mitten hands. Each action is a little piece of acting over time (anticipation, the move,
// overshoot, settle), not a frozen pose. `from` + `blend` ease from one action into the next. `age` (0 at 25, 1 at 45)
// greys the hair, grows Sam's beard and adds laugh lines. Both blink; the mouth moves when `talking`.
import React from "react";
import { C, STROKE, InkText, clamp, mix, rand } from "./theme";
import { Obj } from "./Objects";

export const ACTIONS = ["idle", "walk", "sip", "dance", "phone", "shop", "cook", "work", "sleep", "cheer", "shock",
  "facepalm", "shrug", "count", "worry", "relax"] as const;
export type Action = (typeof ACTIONS)[number];

type Look = { top: string; legs: string; shoes: string; hair: string; skin: string };
const LOOKS: Record<string, Look> = {
  Max: { top: C.blue, legs: C.navy, shoes: "#5A3A22", hair: "#7A4A2A", skin: C.skin[0] },
  Sam: { top: C.mustard, legs: "#5E5242", shoes: C.white, hair: "#2A221C", skin: C.skin[1] },
};
const GREY = "#CACDC4";

const EXPR: Record<Action, string> = {
  idle: "neutral", walk: "happy", sip: "content", dance: "happy", phone: "neutral", shop: "happy", cook: "neutral",
  work: "focused", sleep: "asleep", cheer: "happy", shock: "shock", facepalm: "sad", shrug: "confused", count: "smug",
  worry: "scared", relax: "smug",
};

const O = { stroke: C.ink, strokeWidth: STROKE, strokeLinejoin: "round" as const, strokeLinecap: "round" as const };
const HEAD_R = 112;
const HEAD_Y = -408;
const SHOULDER_Y = -292;
const HIP_Y = -138;

/** Arms [back upper, back fore, front upper, front fore] in degrees from hanging down (90 = out sideways);
 *  legs [back hip, back knee, front hip, front knee] (hip > 0 swings forward, knee > 0 bends back). */
type Pose = {
  arms: [number, number, number, number]; legs: [number, number, number, number];
  lean: number; bob: number; tilt: number; look: number; shake: number; squash: number; lift: number; frontBehind?: boolean;
};

const ease3 = (x: number) => { const k = clamp(x); return k * k * (3 - 2 * k); };
/** Repeating acting: a beat every `period` s; returns 0..1..0 with a quick rise and a soft fall. */
const beat = (t: number, period: number, seed = 0) => {
  const k = ((t + seed) % period) / period;
  return k < 0.25 ? ease3(k / 0.25) : 1 - ease3((k - 0.25) / 0.75);
};

function pose(action: Action, t: number, seed: number): Pose {
  const s = (f: number, a: number, p = 0) => Math.sin(t * f * Math.PI * 2 + p + seed) * a;
  const breathe = s(0.4, 2.5);
  const sway = s(0.23, 1.6);
  const base: Pose = { arms: [8 + s(0.4, 2), -8, 8 - s(0.4, 2, 1), -8], legs: [-3, 2, 3, 2], lean: sway, bob: breathe,
    tilt: s(0.17, 3), look: 0.25 + s(0.11, 0.12), shake: 0, squash: 0, lift: 0 };
  switch (action) {
    case "walk": {
      const ph = t * 1.7 * Math.PI * 2 + seed;
      const a = Math.sin(ph);
      return { ...base, arms: [14 - a * 24, -14 - Math.max(0, a) * 18, 14 + a * 24, -14 - Math.max(0, -a) * 18],
        legs: [a * 24, 6 + Math.max(0, -Math.cos(ph)) * 34, -a * 24, 6 + Math.max(0, Math.cos(ph)) * 34],
        lean: 4, bob: -Math.abs(Math.cos(ph)) * 12 + 4, tilt: 2 + a * 2, look: 0.5 };
    }
    case "sip": {
      const up = beat(t, 3.2, seed);
      return { ...base, arms: [10, -8, 30 + up * 12, 150 + up * 12], tilt: -3 - up * 6, look: 0.35, lean: -2 - up * 2 };
    }
    case "dance": {
      const ph = t * 1.1 * Math.PI * 2 + seed;
      return { ...base, arms: [120 + Math.sin(ph) * 40, 50 + Math.sin(ph) * 35, 40 - Math.sin(ph) * 30, -60 + Math.cos(ph) * 40],
        legs: [Math.sin(ph) * 10, 12 + Math.max(0, Math.sin(ph)) * 22, -Math.sin(ph) * 10, 12 + Math.max(0, -Math.sin(ph)) * 22],
        lean: Math.sin(ph) * 9, bob: -Math.abs(Math.sin(ph)) * 18, tilt: Math.sin(ph + 1) * 10, look: Math.sin(ph) * 0.5 };
    }
    case "phone": {
      const nod = beat(t, 2.4, seed);
      return { ...base, arms: [10, -10, 26, 158], tilt: 10 + nod * 4, look: 0.15, bob: breathe - nod * 3 };
    }
    case "shop": return { ...base, arms: [20 + s(0.9, 6), -16, 20 - s(0.9, 6), -16], bob: breathe - Math.abs(s(0.9, 4)), look: 0.4, tilt: 4 };
    case "cook": return { ...base, arms: [24, 70, 34, 92 + s(1.2, 10)], lean: 3, tilt: 8, look: 0.5 };
    case "work": return { ...base, arms: [52, -118 + s(4, 8), 52, -118 - s(4, 8)], lean: 4, tilt: 6, look: 0.1 };
    case "sleep": return { ...base, arms: [6, -2, 6, -2], lean: -4, bob: s(0.25, 2), tilt: 16 + s(0.25, 2), look: 0, legs: [-2, 2, 2, 2] };
    case "cheer": {
      const j = beat(t, 1.05, seed);
      return { ...base, arms: [132 + j * 18, 26 + j * 10, 132 + j * 18, 26 + j * 10], legs: [-4, j * 40, 4, j * 40], bob: -j * 46, squash: (1 - j) * 0.04 - j * 0.05,
        tilt: s(0.6, 6), look: 0, lean: 0 };
    }
    case "shock": {
      const k = clamp((t % 4) / 0.18);
      return { ...base, arms: [118 - (1 - k) * 60, 34, 118 - (1 - k) * 60, 34], lean: -7 * k, bob: -10 * k, tilt: -6 * k,
        look: 0, shake: 1.6, lift: 1 };
    }
    case "facepalm": {
      const k = ease3((t % 6) / 0.45);
      return { ...base, arms: [12, -8, 18 + k * 22, k * 158], lean: 6 * k, tilt: 16 * k, look: -0.1, bob: breathe + 6 * k };
    }
    case "shrug": {
      const u = beat(t, 2.6, seed);
      return { ...base, arms: [44 + u * 22, 90 + u * 22, 44 + u * 22, 90 + u * 22], bob: breathe - u * 8, tilt: u * 12, look: 0.2,
        lift: u };
    }
    case "count": {
      const flick = beat(t, 0.7, seed);
      return { ...base, arms: [38, 108, 44, 100 + flick * 16], tilt: 8, look: 0.05, lean: 2 };
    }
    case "worry": return { ...base, arms: [36, 142 + s(3, 4), 36, 142 - s(3, 4)], lean: -3, bob: 4, tilt: -4 + s(2.3, 2), look: s(0.7, 0.6), shake: 1.4 };
    case "relax": return { ...base, arms: [148, 78, 148, 78], lean: -5, tilt: -6 + s(0.2, 3), look: 0.3, frontBehind: true };
    default: return base;
  }
}

const limb = (sx: number, sy: number, a1: number, a2: number, side: number, l1: number, l2: number) => {
  const r1 = (a1 * Math.PI) / 180, r2 = ((a1 + a2) * Math.PI) / 180;
  const ex = sx + side * Math.sin(r1) * l1, ey = sy + Math.cos(r1) * l1;
  const hx = ex + side * Math.sin(r2) * l2, hy = ey + Math.cos(r2) * l2;
  return { pts: `${sx},${sy} ${ex},${ey} ${hx},${hy}`, hx, hy, ang: (a1 + a2) * side };
};

const Tube: React.FC<{ pts: string; color: string; w: number }> = ({ pts, color, w }) => (
  <g>
    <polyline points={pts} fill="none" stroke={C.ink} strokeWidth={w + 12} strokeLinecap="round" strokeLinejoin="round" />
    <polyline points={pts} fill="none" stroke={color} strokeWidth={w} strokeLinecap="round" strokeLinejoin="round" />
  </g>
);
/** A mitten hand pointing along the forearm, with a thumb. */
const Hand: React.FC<{ x: number; y: number; ang: number; skin: string; side: number }> = ({ x, y, ang, skin, side }) => (
  <g transform={`translate(${x}, ${y}) rotate(${-ang})`}>
    <ellipse cx={side * 9} cy={4} rx={11} ry={8} transform={`rotate(${side * 30})`} fill={skin} {...O} strokeWidth={4.5} />
    <ellipse cx={0} cy={10} rx={20} ry={22} fill={skin} {...O} strokeWidth={5} />
  </g>
);
const Leg: React.FC<{ hx: number; hip: number; knee: number; color: string; shoe: string; isSam: boolean }> = ({ hx, hip, knee, color, shoe, isSam }) => {
  const g = limb(hx, HIP_Y, hip, -knee, 1, 72, 70);
  return (
    <g>
      <Tube pts={g.pts} color={color} w={40} />
      <g transform={`translate(${g.hx}, ${g.hy})`}>
        <path d="M -24 -8 Q -26 12 -6 14 L 34 14 Q 48 12 44 -2 Q 38 -16 14 -16 L -16 -16 Q -24 -14 -24 -8 Z" fill={shoe} {...O} strokeWidth={5} />
        {isSam ? <path d="M -22 6 L 42 6" stroke={C.ink} strokeWidth={4} /> : null}
      </g>
    </g>
  );
};

const Face: React.FC<{ expression: string; t: number; seed: number; talking: boolean; skin: string; look: number; isSam: boolean; wrinkles: number }> = (
  { expression, t, seed, talking, skin, look, isSam, wrinkles }) => {
  const period = 2.8 + rand(seed) * 1.8;
  const blink = (t + rand(seed + 1) * period) % period < 0.12;
  const big = expression === "shock" || expression === "scared";
  const ry = big ? 34 : 29;
  const lid = expression === "smug" ? 0.42 : expression === "sad" ? 0.28 : expression === "focused" ? 0.2 : 0;
  const closed = expression === "asleep" || expression === "content";
  const fx = look * 22; // features shift toward where he looks (a little 3/4 turn)
  const px = look * 7;
  const eyes = [-38, 38].map((x, i) => {
    const near = (x > 0) === (look > 0);
    const w = 24 * (near ? 1 + Math.abs(look) * 0.12 : 1 - Math.abs(look) * 0.2);
    return (
      <g key={x} transform={`translate(${x + fx}, -6)`}>
        {closed ? (
          expression === "asleep"
            ? <path d="M -18 2 Q 0 12 18 2" stroke={C.ink} strokeWidth={6} fill="none" strokeLinecap="round" />
            : <path d="M -18 6 Q 0 -10 18 6" stroke={C.ink} strokeWidth={6} fill="none" strokeLinecap="round" />
        ) : blink ? (
          <path d="M -18 0 Q 0 8 18 0" stroke={C.ink} strokeWidth={6} fill="none" strokeLinecap="round" />
        ) : (
          <>
            <ellipse rx={w} ry={ry} fill={C.white} stroke={C.ink} strokeWidth={5} />
            <circle cx={px} cy={big ? 0 : 5} r={big ? 8 : 13} fill={C.ink} />
            <circle cx={px + 5} cy={big ? -3 : 0} r={4.5} fill={C.white} />
            {lid ? <path d={`M ${-w - 1} ${-ry} L ${w + 1} ${-ry} L ${w + 1} ${-ry + ry * 2 * lid} L ${-w - 1} ${-ry + ry * 2 * lid} Z`} fill={skin} stroke={C.ink} strokeWidth={5} /> : null}
          </>
        )}
        {void i}
      </g>
    );
  });
  const brows: Record<string, [number, number, number]> = { // inner end up(-)/down(+), outer end, raise
    sad: [-12, 8, -4], confused: [-12, 4, 0], scared: [-14, 6, -10], smug: [8, -6, 2], asleep: [-2, 2, 4], shock: [-6, -6, -16],
    happy: [-4, -4, -6], focused: [10, -2, 4],
  };
  const [bi, bo, raise] = brows[expression] ?? [0, 0, 0];
  const lift = (expression === "confused" ? Math.sin(t * 2) * 4 : 0);
  const by = -58 + raise;
  const open = talking ? 0.35 + 0.65 * Math.abs(Math.sin(t * 9.5 + seed)) * Math.abs(Math.sin(t * 4.1)) : 0;
  const line = { fill: "none", stroke: C.ink, strokeWidth: 6, strokeLinecap: "round" as const };
  const my = 52;
  let mouth: React.ReactNode;
  if (expression === "shock" || expression === "scared") {
    mouth = <ellipse cx={0} cy={my + 2} rx={expression === "scared" ? 22 : 18} ry={expression === "scared" ? 12 + 4 * Math.sin(t * 20) : 26} fill="#5A1E1E" stroke={C.ink} strokeWidth={5} />;
  } else if (open > 0.05) {
    mouth = <path d={`M -26 ${my - 4} Q 0 ${my - 4 + 40 * open} 26 ${my - 4} Q 0 ${my + 4} -26 ${my - 4} Z`} fill="#5A1E1E" stroke={C.ink} strokeWidth={5} strokeLinejoin="round" />;
  } else if (expression === "happy") {
    mouth = <g><path d={`M -34 ${my - 8} Q 0 ${my + 40} 34 ${my - 8} Z`} fill="#5A1E1E" stroke={C.ink} strokeWidth={5} strokeLinejoin="round" />
      <path d={`M -16 ${my + 14} Q 0 ${my + 6} 16 ${my + 14} Q 0 ${my + 26} -16 ${my + 14} Z`} fill="#D9706A" /></g>;
  } else if (expression === "smug") {
    mouth = <path d={`M -24 ${my + 2} Q 8 ${my + 10} 32 ${my - 14}`} {...line} />;
  } else if (expression === "sad") {
    mouth = <path d={`M -24 ${my + 10} Q 0 ${my - 10} 24 ${my + 10}`} {...line} />;
  } else if (expression === "confused") {
    mouth = <path d={`M -24 ${my} Q -12 ${my - 8} 0 ${my} Q 12 ${my + 8} 24 ${my}`} {...line} />;
  } else if (expression === "asleep") {
    mouth = <ellipse cx={0} cy={my} rx={10} ry={8 + Math.sin(t * 1.6) * 2} fill="#5A1E1E" stroke={C.ink} strokeWidth={4} />;
  } else if (expression === "content") {
    mouth = <path d={`M -22 ${my - 4} Q 0 ${my + 16} 22 ${my - 4}`} {...line} />;
  } else if (expression === "focused") {
    mouth = <path d={`M -16 ${my + 2} L 14 ${my}`} {...line} />;
  } else {
    mouth = <path d={`M -24 ${my - 4} Q 0 ${my + 12} 24 ${my - 4}`} {...line} />;
  }
  return (
    <g>
      <ellipse cx={-62 + fx} cy={30} rx={20} ry={11} fill={C.red} opacity={0.22} />
      <ellipse cx={62 + fx} cy={30} rx={20} ry={11} fill={C.red} opacity={0.22} />
      {eyes}
      {wrinkles > 0 ? (
        <g stroke={C.ink} strokeWidth={4} strokeLinecap="round" opacity={0.5 * wrinkles} fill="none">
          <path d={`M ${-68 + fx} -12 L ${-82 + fx} -18 M ${-68 + fx} 0 L ${-82 + fx} 2`} /><path d={`M ${68 + fx} -12 L ${82 + fx} -18 M ${68 + fx} 0 L ${82 + fx} 2`} />
        </g>
      ) : null}
      <g transform={`translate(${fx}, ${lift})`}>
        <path d={`M -58 ${by - bi / 2 + 2} Q -38 ${by - 8} -16 ${by + bi / 2}`} fill="none" stroke={isSam ? C.ink : C.ink} strokeWidth={10} strokeLinecap="round" />
        <path d={`M 16 ${by + bi / 2} Q 38 ${by - 8} 58 ${by - bo / 2 + 2}`} fill="none" stroke={C.ink} strokeWidth={10} strokeLinecap="round" />
      </g>
      <g transform={`translate(${fx * 0.9}, 0)`}>{mouth}</g>
      <ellipse cx={fx * 1.25} cy={20} rx={14} ry={11} fill={skin} stroke={C.ink} strokeWidth={4} />
      {expression === "scared" ? <path d="M 92 -56 Q 104 -32 92 -26 Q 80 -32 92 -56 Z" fill="#9FD3E6" stroke={C.ink} strokeWidth={4} /> : null}
    </g>
  );
};

/** Sam's curls: a ring of outlined circles over the top of the head, inner outlines hidden. */
const Curls: React.FC<{ color: string; t: number; bounce: number }> = ({ color, t, bounce }) => {
  const pts = Array.from({ length: 10 }, (_, i) => {
    const a = ((192 + i * 17.3) * Math.PI) / 180;
    const wob = Math.sin(t * 6 + i) * bounce * 3;
    return [Math.cos(a) * 104, Math.sin(a) * 104 - (i % 2 ? 6 : 0) + wob];
  });
  return (
    <g>
      {pts.map(([x, y], i) => <circle key={i} cx={x} cy={y} r={38} fill={color} {...O} />)}
      {pts.map(([x, y], i) => <circle key={`f${i}`} cx={x} cy={y} r={33} fill={color} />)}
      <path d="M -106 4 Q -112 -96 0 -104 Q 112 -96 106 4 Q 84 -44 38 -50 Q 0 -32 -38 -50 Q -84 -40 -106 4 Z" fill={color} />
      <path d="M -106 4 Q -84 -40 -38 -50 Q 0 -32 38 -50 Q 84 -44 106 4" fill="none" {...O} />
      {[[-60, -78], [-8, -92], [44, -80], [84, -50]].map(([x, y], i) => (
        <path key={i} d={`M ${x - 12} ${y + 4} Q ${x} ${y - 12} ${x + 12} ${y + 4}`} fill="none" stroke={mix(color, "#FFFFFF", 0.25)} strokeWidth={5} strokeLinecap="round" />
      ))}
    </g>
  );
};

export const Character: React.FC<{
  name: string; action?: Action; age?: number; t: number; facing?: number; cup?: string; talking?: boolean;
  /** Pose the twin is coming from, and how far (0..1) he has moved into `action`: smooth changes of pose. */
  from?: Action; blend?: number;
}> = ({ name, action = "idle", age = 0, t, facing = 1, cup = "coffee", talking, from, blend = 1 }) => {
  const isSam = name === "Sam";
  const look = LOOKS[name] ?? LOOKS.Max;
  const seed = isSam ? 23 : 7;
  const valid = (a?: string): Action => ((ACTIONS as readonly string[]).includes(a ?? "") ? a : "idle") as Action;
  const k = from ? clamp(blend) : 1;
  const ke = ease3(k);
  const act: Action = k < 0.5 ? valid(from) : valid(action);
  const p1 = pose(valid(action), t, seed);
  // follow-through: the arms lag the body a little
  const p1late = pose(valid(action), t - 0.06, seed);
  const p0 = from ? pose(valid(from), t, seed) : p1;
  const lerp = (a: number, b: number) => a + (b - a) * ke;
  const p: Pose = {
    arms: p1late.arms.map((v, i) => lerp(p0.arms[i], v)) as Pose["arms"],
    legs: p1.legs.map((v, i) => lerp(p0.legs[i], v)) as Pose["legs"],
    lean: lerp(p0.lean, p1.lean), bob: lerp(p0.bob, p1.bob), tilt: lerp(p0.tilt, p1.tilt), look: lerp(p0.look, p1.look),
    shake: lerp(p0.shake, p1.shake), squash: lerp(p0.squash, p1.squash), lift: lerp(p0.lift, p1.lift),
    frontBehind: (k < 0.5 ? p0 : p1).frontBehind,
  };
  // anticipation: a quick dip just before the new pose lands
  const antic = from && k > 0 && k < 1 ? Math.sin(k * Math.PI) * 10 : 0;
  const expression = EXPR[act];
  const hair = mix(look.hair, GREY, clamp(age * 0.85));
  const skin = look.skin;
  const jitter = p.shake ? Math.sin(t * 60) * p.shake : 0;
  const shoulderLift = p.lift * 10;
  const back = limb(-64, SHOULDER_Y - shoulderLift, p.arms[0], p.arms[1], -1, 74, 70);
  const front = limb(64, SHOULDER_Y - shoulderLift, p.arms[2], p.arms[3], 1, 74, 70);
  const beard = isSam ? clamp(age * 1.15) : 0;
  const wrinkles = clamp((age - 0.55) * 2.2);
  const recede = isSam ? 0 : age * 14;
  const lookX = p.look; // the face turns toward +x, which `facing` mirrors toward the other twin
  const breatheScale = 1 + Math.sin(t * 0.4 * Math.PI * 2 + seed) * 0.012;

  const held = (side: "back" | "front"): React.ReactNode => {
    const h = side === "back" ? back : front;
    const at = (dx: number, dy: number, kind: string, size: number, rot = 0, color?: string) => (
      <g transform={`translate(${h.hx + dx}, ${h.hy + dy}) rotate(${rot})`}><Obj kind={kind} size={size} t={t} color={color} /></g>
    );
    if (act === "shop") return at(0, 64, "bag", 150, side === "back" ? -6 : 6, side === "back" ? C.plum : C.red);
    if (act === "count") return at(side === "back" ? -10 : 10, -30, "bill", 118, side === "back" ? -24 : 18);
    if (side === "back") return null;
    if (act === "sip") return at(-26, -40, cup, cup === "party" ? 130 : 116, -8);
    if (act === "phone") return at(6, -6, "phone", 96, 14);
    if (act === "cook") return at(-50, 10, "pan", 156);
    return null;
  };

  const legsY = Math.min(0, p.bob) < -20 ? 0 : 0;
  return (
    <g>
      <g transform={`translate(${jitter}, 0) scale(${facing}, 1)`}>
        <ellipse cx={0} cy={6} rx={115 * (1 + Math.min(0, p.bob) / 200)} ry={18} fill={C.ink} opacity={0.18} />
        <g transform={`translate(0, ${p.bob + antic}) scale(${1 + p.squash}, ${1 - p.squash})`}>
          <g transform={`translate(0, ${legsY})`}>
            <Leg hx={-32} hip={p.legs[0]} knee={p.legs[1]} color={look.legs} shoe={look.shoes} isSam={isSam} />
            <Leg hx={32} hip={p.legs[2]} knee={p.legs[3]} color={look.legs} shoe={look.shoes} isSam={isSam} />
          </g>
          <g transform={`rotate(${p.lean}, 0, ${HIP_Y})`}>
            <Tube pts={back.pts} color={look.top} w={36} />
            {held("back")}
            <Hand x={back.hx} y={back.hy} ang={back.ang} skin={skin} side={-1} />
            {p.frontBehind ? <><Tube pts={front.pts} color={look.top} w={36} /><Hand x={front.hx} y={front.hy} ang={front.ang} skin={skin} side={1} /></> : null}
            {/* body: a soft pear that breathes */}
            <g transform={`translate(0, ${HIP_Y}) scale(${breatheScale}, ${2 - breatheScale}) translate(0, ${-HIP_Y})`}>
              {isSam ? <path d="M -60 -300 Q -36 -334 0 -326 Q 36 -334 60 -300 Z" fill={mix(look.top, C.ink, 0.2)} {...O} /> : null}
              <path d="M -66 -304 Q -96 -230 -90 -152 Q -88 -124 -58 -124 L 58 -124 Q 88 -124 90 -152 Q 96 -230 66 -304 Q 0 -322 -66 -304 Z" fill={look.top} {...O} />
              {isSam ? (
                <>
                  <path d="M -48 -214 L 48 -214 L 58 -158 L -58 -158 Z" fill="none" {...O} strokeWidth={5} />
                  <path d="M -16 -306 L -20 -250 M 16 -306 L 20 -250" stroke={C.white} strokeWidth={6} strokeLinecap="round" />
                  <circle cx={-20} cy={-246} r={6} fill={C.white} stroke={C.ink} strokeWidth={3} />
                  <circle cx={20} cy={-246} r={6} fill={C.white} stroke={C.ink} strokeWidth={3} />
                  <path d="M -88 -150 Q 0 -138 88 -150 L 88 -128 Q 0 -118 -88 -128 Z" fill={mix(look.top, C.ink, 0.15)} {...O} strokeWidth={5} />
                </>
              ) : (
                <>
                  <path d="M -32 -314 L 0 -284 L -10 -270 L -38 -300 Z M 32 -314 L 0 -284 L 10 -270 L 38 -300 Z" fill={C.white} {...O} strokeWidth={4} />
                  {[-264, -236, -208, -180].map((y) => <path key={y} d={`M -86 ${y} Q 0 ${y + 6} 86 ${y}`} stroke={C.ink} strokeWidth={3} opacity={0.12} fill="none" />)}
                  <path d="M -88 -150 Q 0 -138 88 -150 L 88 -128 Q 0 -118 -88 -128 Z" fill={mix(look.top, C.ink, 0.2)} {...O} strokeWidth={5} />
                </>
              )}
            </g>
            {act === "work" ? <g transform="translate(0, -232)"><Obj kind="laptop" size={190} t={t} /></g> : null}
            {/* head: tilts on the neck, turns a little toward where he looks */}
            <g transform={`translate(0, ${-shoulderLift * 0.4}) rotate(${p.tilt}, 0, ${SHOULDER_Y - 10})`}>
              <rect x={-24} y={SHOULDER_Y - 40} width={48} height={40} fill={skin} {...O} />
              <g transform={`translate(0, ${HEAD_Y})`}>
                {/* ears: the far one slips behind the head as he turns */}
                <circle cx={-HEAD_R + 2 + lookX * 14} cy={8} r={22} fill={skin} {...O} />
                <circle cx={HEAD_R - 2 + lookX * 14} cy={8} r={22} fill={skin} {...O} />
                <circle cx={0} cy={0} r={HEAD_R} fill={skin} {...O} />
                {beard > 0 && beard < 0.3 ? (
                  <path d="M -100 4 Q -104 96 0 102 Q 104 96 100 4 Q 80 66 0 70 Q -80 66 -100 4 Z" fill={hair} opacity={0.12 + beard} />
                ) : null}
                {beard >= 0.3 ? (
                  <path d={`M -106 -2 Q -112 ${96 + 44 * beard} 0 ${100 + 44 * beard} Q 112 ${96 + 44 * beard} 106 -2 Q 82 62 ${lookX * 20} 66 Q -82 62 -106 -2 Z`} fill={hair} {...O} />
                ) : null}
                <Face expression={expression} t={t} seed={seed} talking={talking ?? act === "phone"} skin={skin} look={lookX} isSam={isSam} wrinkles={wrinkles} />
                {beard >= 0.55 ? <path d={`M ${-46 + lookX * 20} 36 Q ${-22 + lookX * 20} 20 ${lookX * 20} 32 Q ${24 + lookX * 20} 20 ${48 + lookX * 20} 36 Q ${30 + lookX * 20} 46 ${lookX * 20} 40 Q ${-30 + lookX * 20} 46 ${-46 + lookX * 20} 36 Z`} fill={hair} {...O} strokeWidth={5} /> : null}
                {isSam ? (
                  <>
                    <path d="M -110 -10 L -104 44 L -88 38 L -92 -10 Z M 110 -10 L 104 44 L 88 38 L 92 -10 Z" fill={hair} />
                    <Curls color={hair} t={t} bounce={Math.abs(p.bob) / 20} />
                  </>
                ) : (
                  <>
                    <path d={`M -112 8 Q -124 -108 -12 -120 Q 50 -152 86 -112 Q 122 -84 112 8 Q 104 ${-48 - recede} 54 ${-62 - recede} Q 14 ${-48 - recede} -36 ${-64 - recede} Q -90 ${-56 - recede} -112 8 Z`}
                      fill={hair} {...O} />
                    <path d="M -36 -108 Q 0 -128 46 -116" fill="none" stroke={C.ink} strokeWidth={4} strokeLinecap="round" opacity={0.35} />
                    <path d="M -64 -86 Q -30 -102 6 -98" fill="none" stroke={mix(hair, "#FFFFFF", 0.3)} strokeWidth={6} strokeLinecap="round" />
                    <g fill="none" stroke={C.ink} strokeWidth={6} transform={`translate(${lookX * 22}, 0)`}>
                      <circle cx={-38} cy={-6} r={33} fill={C.white} fillOpacity={0.16} />
                      <circle cx={38} cy={-6} r={33} fill={C.white} fillOpacity={0.16} />
                      <path d={`M -6 -10 Q 0 -16 6 -10 M -71 -10 L ${-104 - lookX * 14} -18 M 71 -10 L ${104 - lookX * 14} -18`} />
                    </g>
                  </>
                )}
              </g>
            </g>
            {!p.frontBehind ? <><Tube pts={front.pts} color={look.top} w={36} />{held("front")}<Hand x={front.hx} y={front.hy} ang={front.ang} skin={skin} side={1} /></> : null}
          </g>
        </g>
      </g>
      {act === "sleep" ? [0, 1, 2].map((i) => {
        const z = ((t * 0.5 + i / 3) % 1);
        return <InkText key={i} x={110 + z * 60} y={-560 - z * 160} size={50 + z * 30} opacity={Math.sin(z * Math.PI)}>z</InkText>;
      }) : null}
      {act === "shock" ? [0, 1, 2].map((i) => (
        <path key={i} d={`M ${-140 + i * 140} ${-600 - (i === 1 ? 30 : 0)} l ${(i - 1) * 14} -40`} stroke={C.ink} strokeWidth={7} strokeLinecap="round" />
      )) : null}
    </g>
  );
};
