// Max and Sam, two fictional twin brothers drawn in the paper-and-ink cartoon style. Feet at (0, 0), about 540 px tall.
// Max: glasses, side-parted brown hair, blue sweater. Sam: curly dark hair, yellow hoodie, a beard that grows.
// The rig: a big head that tilts and turns toward where he looks, a pear-shaped body that breathes, arms and legs
// with elbows and knees, mitten hands. It moves like our Odd Footnotes people (video/src/motion.ts): poses are HELD
// and change on KEYS with anticipation, a spring overshoot and follow-through; small moving holds keep him alive;
// a gesture (a cheer, a shrug, a take) happens once on its key and is not looped. Walking only happens while he
// travels (legs locked to the ground). Eyes follow `looks`, blinks come on a timer and on every key, the mouth
// follows the voice (`mouth`), and he nods on stressed words (`accents`). `age` (0 at 25, 1 at 45) greys the hair,
// grows Sam's beard and adds laugh lines.
import React from "react";
import { C, STROKE, InkText, clamp, mix } from "./theme";
import { Obj } from "./Objects";
import { SPRINGS, accent, anticipation, blink, bump, gait, idle, lookAt, springAt, startle, wiggle, type LookKey } from "./motion";

export const ACTIONS = ["idle", "walk", "sip", "dance", "phone", "shop", "cook", "work", "sleep", "cheer", "shock",
  "facepalm", "shrug", "count", "worry", "relax", "talk", "think", "point", "wave", "laugh"] as const;
export type Action = (typeof ACTIONS)[number];
export type TwinKey = { at: number; action: Action; expression?: string };
export type Travel = { dist: number; run: boolean; moving: boolean };

type Look = { top: string; legs: string; shoes: string; hair: string; skin: string; style: "max" | "sam" | "bun" | "long" | "bob" | "kid";
  glasses?: boolean; dress?: boolean; scale?: number; grey?: boolean };
/** The twins, plus the family who can appear in a story: Mom, each twin's partner and kid (names come from the story). */
const LOOKS: Record<string, Look> = {
  Max: { top: C.blue, legs: C.navy, shoes: "#5A3A22", hair: "#7A4A2A", skin: C.skin[0], style: "max", glasses: true },
  Sam: { top: C.mustard, legs: "#5E5242", shoes: C.white, hair: "#2A221C", skin: C.skin[1], style: "sam" },
  mom: { top: C.plum, legs: "#5A4A3A", shoes: "#5A3A22", hair: "#B9B5AA", skin: C.skin[1], style: "bun", glasses: true, dress: true, grey: true },
  partner_max: { top: C.teal, legs: C.navy, shoes: C.plum, hair: "#8A3A22", skin: C.skin[2], style: "long" },
  partner_sam: { top: C.navy, legs: "#3A3A44", shoes: C.mustard, hair: "#1E1A18", skin: C.skin[3], style: "bob", dress: true },
  kid_max: { top: mix(C.blue, C.white, 0.35), legs: C.navy, shoes: C.red, hair: "#7A4A2A", skin: C.skin[1], style: "kid", scale: 0.62 },
  kid_sam: { top: mix(C.mustard, C.white, 0.3), legs: "#5E5242", shoes: C.white, hair: "#2A221C", skin: C.skin[2], style: "kid", scale: 0.62 },
};
export const PEOPLE = Object.keys(LOOKS);
const GREY = "#CACDC4";

const EXPR: Record<Action, string> = {
  idle: "neutral", walk: "happy", sip: "content", dance: "happy", phone: "neutral", shop: "happy", cook: "neutral",
  work: "focused", sleep: "asleep", cheer: "happy", shock: "shock", facepalm: "sad", shrug: "confused", count: "smug",
  worry: "scared", relax: "smug", talk: "neutral", think: "focused", point: "happy", wave: "happy", laugh: "happy",
};

const O = { stroke: C.ink, strokeWidth: STROKE, strokeLinejoin: "round" as const, strokeLinecap: "round" as const };
const HEAD_R = 112;
const HEAD_Y = -408;
const SHOULDER_Y = -292;
const HIP_Y = -138;
const F = 1 / 30;

/** Arms [back upper, back fore, front upper, front fore] in degrees from hanging down (90 = out sideways);
 *  legs [back hip, back knee, front hip, front knee] (hip > 0 swings forward, knee > 0 bends back). */
type Pose = {
  arms: [number, number, number, number]; legs: [number, number, number, number];
  lean: number; bob: number; head: number; shake: number; lift: number; squash: number; frontBehind?: boolean;
};
const HOLD = (arms: Pose["arms"], o: Partial<Pose> = {}): Pose =>
  ({ arms, legs: [-3, 2, 3, 2], lean: 0, bob: 0, head: 0, shake: 0, lift: 0, squash: 1, ...o });
const ease3 = (x: number) => { const k = clamp(x); return k * k * (3 - 2 * k); };

/** The HELD pose of each action, `since` seconds after its key. One-off gestures play once and then hold. */
function pose(action: Action, t: number, seed: number, since: number): Pose {
  switch (action) {
    case "walk": return HOLD([10, -10, 10, -10], { legs: [-6, 4, 6, 4] }); // standing; real walking comes from travel
    case "talk": return HOLD([12, -8, 26, 78], { head: 2 });
    case "think": return HOLD([10, -6, 30, 156], { head: 8, lean: -2 });
    case "point": return HOLD([10, -6, 96, 4], { lean: 4, head: -2 });
    case "wave": return HOLD([10, -6, 140, since < 2.4 ? -20 + 26 * Math.sin(since * Math.PI * 2 * 1.6) : -20], { head: 4 });
    case "laugh": {
      const k = Math.max(0, 1 - since / 2.2); // a burst that dies down
      return HOLD([26, 112, 26, 112], { lean: -6 + Math.sin(since * 22) * 3 * k, bob: -Math.abs(Math.sin(since * 11)) * 8 * k, head: -9 });
    }
    case "sip": {
      const s = bump((since + seed) % 4.2, 1.2, 2.2); // a sip now and then, not a loop of the arm
      return HOLD([10, -8, 30 + 8 * s, 150 + 10 * s], { head: -3 - 6 * s, lean: -2 });
    }
    case "dance": {
      const ph = t * 1.1 * Math.PI * 2 + seed;
      return HOLD([120 + Math.sin(ph) * 40, 50 + Math.sin(ph) * 35, 40 - Math.sin(ph) * 30, -60 + Math.cos(ph) * 40], {
        legs: [Math.sin(ph) * 10, 12 + Math.max(0, Math.sin(ph)) * 22, -Math.sin(ph) * 10, 12 + Math.max(0, -Math.sin(ph)) * 22],
        lean: Math.sin(ph) * 9, bob: -Math.abs(Math.sin(ph)) * 18, head: Math.sin(ph + 1) * 10 });
    }
    case "phone": return HOLD([10, -10, 26, 158], { head: 10 });
    case "shop": return HOLD([20, -16, 20, -16], { head: 4 });
    case "cook": return HOLD([24, 70, 34, 96 + 5 * Math.sin(t * 7)], { lean: 3, head: 8 });
    case "work": return HOLD([52, -118 + 3 * Math.sin(t * 25), 52, -118 - 3 * Math.sin(t * 25 + 1)], { lean: 4, head: 6 });
    case "sleep": return HOLD([6, -2, 6, -2], { lean: -4, head: 16 + Math.sin(t * 1.6) * 2, legs: [-2, 2, 2, 2] });
    case "cheer": {
      const hop = bump(since, 0.06, 0.56); // one jump on the key, then arms up and hold
      return HOLD([124 + 10 * hop, 24, 124 + 10 * hop, 24], { legs: [-4, 40 * hop, 4, 40 * hop], bob: -70 * hop,
        squash: since < 0.08 ? 0.9 : 1 + 0.06 * hop, head: -2 });
    }
    case "shock": {
      const take = startle(since, 0);
      return HOLD([122, -26, 122, -26], { lean: -7, bob: -10, head: -6, shake: 1.6 * Math.max(0, 1 - since / 0.8), lift: 1, squash: 1 - 0.12 * take });
    }
    case "facepalm": return HOLD([12, -8, 48, 160], { lean: 6, head: 18, bob: 6 });
    case "shrug": {
      const up = ease3(since / 0.3) - 0.45 * ease3((since - 0.9) / 0.5); // lift, then settle half way
      return HOLD([46 + 18 * up, 94 + 16 * up, 46 + 18 * up, 94 + 16 * up], { lift: up, head: 12 * up, bob: -4 * up });
    }
    case "count": {
      const flick = bump((since + seed) % 1.6, 0.2, 0.45);
      return HOLD([38, 108, 44, 100 + 12 * flick], { head: 8, lean: 2 });
    }
    case "worry": return HOLD([36, 142, 36, 142], { lean: -3, bob: 4, head: -4, shake: 0.4 + 1.2 * Math.max(0, 1 - since / 1.2) });
    case "relax": return HOLD([148, 78, 148, 78], { lean: -5, head: -6, frontBehind: true });
    default: return HOLD([8, -8, 8, -8]);
  }
}

const mixPose = (p: Pose, q: Pose, w: number): Pose => {
  const l = (a: number, b: number) => a + (b - a) * w;
  return {
    arms: p.arms.map((a, i) => l(a, q.arms[i])) as Pose["arms"], legs: p.legs.map((a, i) => l(a, q.legs[i])) as Pose["legs"],
    lean: l(p.lean, q.lean), bob: l(p.bob, q.bob), head: l(p.head, q.head), shake: l(p.shake, q.shake), lift: l(p.lift, q.lift),
    squash: l(p.squash, q.squash), frontBehind: w < 0.5 ? p.frontBehind : q.frontBehind,
  };
};
const distance = (p: Pose, q: Pose) =>
  clamp((p.arms.reduce((s, a, i) => s + Math.abs(a - q.arms[i]), 0) + 4 * Math.abs(p.lean - q.lean) + Math.abs(p.bob - q.bob)) / 260);

/** Body pose at time t from the keys: each key springs in from the pose before it, after an anticipation dip. */
function blend(keys: TwinKey[], t: number, seed: number): Pose {
  let p = pose(keys[0].action, t, seed, t - keys[0].at);
  let squash = 1;
  for (let k = 1; k < keys.length; k++) {
    const at = keys[k].at;
    if (t < at - 0.3) break;
    const q = pose(keys[k].action, t, seed, t - at);
    const size = distance(p, q);
    const antic = anticipation(t, at) * (0.08 + 0.17 * size);
    const w = springAt(t, at, SPRINGS.pose) - antic;
    squash *= 1 - 0.07 * size * anticipation(t, at) + 0.06 * size * bump(t, at + F, at + 8 * F);
    p = mixPose(p, q, w);
  }
  return { ...p, squash: p.squash * squash };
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

const Face: React.FC<{ expression: string; t: number; open: number; lid: number; skin: string; look: number; lookY: number; isSam: boolean; wrinkles: number }> = (
  { expression, t, open, lid: blinkLid, skin, look, lookY, isSam, wrinkles }) => {
  const blink = blinkLid > 0.5;
  const big = expression === "shock" || expression === "scared";
  const ry = big ? 34 : 29;
  const lid = expression === "smug" ? 0.42 : expression === "sad" ? 0.28 : expression === "focused" ? 0.2 : 0;
  const closed = expression === "asleep" || expression === "content";
  const fx = look * 22; // features shift toward where he looks (a little 3/4 turn)
  const px = look * 7;
  const py = lookY * 6;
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
            <circle cx={px} cy={(big ? 0 : 5) + py} r={big ? 8 : 13} fill={C.ink} />
            <circle cx={px + 5} cy={(big ? -3 : 0) + py} r={4.5} fill={C.white} />
            {blinkLid > 0.05 && blinkLid <= 0.5 ? <path d={`M ${-w - 1} ${-ry} L ${w + 1} ${-ry} L ${w + 1} ${-ry + ry * 2 * blinkLid} L ${-w - 1} ${-ry + ry * 2 * blinkLid} Z`} fill={skin} stroke={C.ink} strokeWidth={5} /> : null}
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

/** Hair (and glasses) of the family: a bun, long hair, a bob, a kid's short cut. The back of long hair and the bob is
 *  drawn behind the head; this is the part in front. */
const FamilyHair: React.FC<{ style: string; hair: string; rot: number; glasses: boolean; lookX: number }> = ({ style, hair, rot, glasses, lookX }) => (
  <g>
    <g transform={`rotate(${rot * 0.4}, 0, 40)`}>
      {style === "bun" ? <circle cx={0} cy={-122} r={46} fill={hair} {...O} /> : null}
      <path d={style === "kid"
        ? "M -112 0 Q -118 -112 0 -116 Q 118 -112 112 0 Q 96 -58 40 -64 Q 0 -50 -40 -64 Q -96 -58 -112 0 Z"
        : style === "bun"
          ? "M -114 10 Q -120 -112 0 -114 Q 120 -112 114 10 Q 100 -50 50 -60 Q 0 -70 -50 -60 Q -100 -50 -114 10 Z"
          : "M -118 30 Q -128 -118 0 -122 Q 128 -118 118 30 Q 108 -40 60 -66 Q 10 -40 -30 -70 Q -96 -56 -118 30 Z"}
        fill={hair} {...O} />
      <path d="M -40 -100 Q 0 -116 44 -104" fill="none" stroke={mix(hair, "#FFFFFF", 0.3)} strokeWidth={6} strokeLinecap="round" />
    </g>
    {glasses ? (
      <g fill="none" stroke={C.ink} strokeWidth={5} transform={`translate(${lookX * 22}, 0)`}>
        <rect x={-68} y={-30} width={58} height={44} rx={16} fill={C.white} fillOpacity={0.16} />
        <rect x={10} y={-30} width={58} height={44} rx={16} fill={C.white} fillOpacity={0.16} />
        <path d="M -10 -12 L 10 -12" />
      </g>
    ) : null}
  </g>
);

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
  name: string; t: number; age?: number; facing?: number; cup?: string;
  /** simple use: one action (optionally easing in from `from`, `blend` 0..1), synthetic talking */
  action?: Action; from?: Action; blend?: number; talking?: boolean;
  /** acted use: beats, eye targets, mouth opening 0..1 now, stressed-word times, travel, landing squash */
  keys?: TwinKey[]; looks?: LookKey[]; mouth?: number; accents?: number[]; travel?: (tt: number) => Travel | null; land?: number;
  /** a dark suit with a white shirt and a tie in his own colour (the twins only), when the story dresses them up */
  suit?: boolean;
}> = (props) => {
  const { name, t, age = 0, facing = 1, cup = "coffee" } = props;
  const base = LOOKS[name] ?? LOOKS.Max;
  const suited = !!props.suit && (base.style === "max" || base.style === "sam");
  const look = suited ? { ...base, top: base.style === "max" ? "#34405A" : "#4E4438" } : base;
  const isSam = look.style === "sam";
  const isMax = look.style === "max";
  const seed = isSam ? 23 : isMax ? 7 : name.length * 11;
  const valid = (a?: string): Action => ((ACTIONS as readonly string[]).includes(a ?? "") ? a : "idle") as Action;
  const keys: TwinKey[] = props.keys?.length ? props.keys.map((k) => ({ ...k, action: valid(k.action) }))
    : props.from && (props.blend ?? 1) < 1
      ? [{ at: -99, action: valid(props.from) }, { at: t - clamp(props.blend ?? 1) * 0.3, action: valid(props.action) }]
      : [{ at: -99, action: valid(props.action) }];
  let ki = 0;
  for (let i = 1; i < keys.length; i++) if (t >= keys[i].at) ki = i;
  const cur = keys[ki];
  const act = cur.action;

  const bodyAt = (tt: number): Pose => {
    let p = blend(keys, tt, seed);
    const tr = props.travel?.(tt);
    if (tr?.moving) { // legs locked to the ground; arms swing against the legs
      const g = gait(tr.dist, tr.run);
      const knee = (x: number) => 6 + Math.max(0, -x) * 1.1;
      p = { ...p, legs: [g.legs, knee(g.legs), -g.legs, knee(-g.legs)], bob: g.bob + 4, lean: 4,
        arms: [12 - g.arms, -14, 12 + g.arms, -14], shake: 0, frontBehind: false };
    }
    const id = idle(seed, tt);
    return { ...p, arms: [p.arms[0] + id.arms[0], p.arms[1] + id.arms[1], p.arms[2] + id.arms[2], p.arms[3] + id.arms[3]],
      lean: p.lean + id.lean, head: p.head + id.head };
  };
  const p0 = bodyAt(t), p2 = bodyAt(t - 2 * F), p3 = bodyAt(t - 3 * F), p6 = bodyAt(t - 6 * F);
  const nod = accent(t, props.accents ?? []);
  // follow-through: forearms lag the shoulders, the head lags the torso, the hair lags the head
  const p: Pose = { ...p0, arms: [p0.arms[0], p2.arms[1], p0.arms[2], p2.arms[3]] };
  const headTilt = p0.head + 0.7 * (p3.lean - p0.lean) + 5 * nod;
  const hairRot = Math.max(-12, Math.min(12, 0.9 * (p6.lean - p0.lean) + 0.7 * (p3.head - p0.head)));
  const lk = lookAt(props.looks?.length ? props.looks : [{ at: 0, x: 0.25, y: 0 }], t);
  const lookX = clamp(lk.x * 0.6 + wiggle(seed + 9, t, 0.3) * 0.06, -0.8, 0.8);
  const lid = blink(t, seed, keys.slice(1).map((k) => k.at));
  const expression = cur.expression ?? EXPR[act];
  const open = props.mouth !== undefined ? clamp(props.mouth * 1.15)
    : props.talking ? 0.35 + 0.65 * Math.abs(Math.sin(t * 9.5 + seed)) * Math.abs(Math.sin(t * 4.1))
      : act === "laugh" ? 0.4 + 0.4 * Math.abs(Math.sin(t * 11 + seed)) : 0;
  const hair = look.grey || look.style === "kid" ? look.hair : mix(look.hair, GREY, clamp((age - 0.25) * 0.75)); // first grey around 30
  const skin = look.skin;
  const jitter = p.shake ? Math.sin(t * 60) * Math.min(p.shake, 1.0) : 0; // a tremble on the character only, at most ~1.5 px on screen
  const shoulderLift = p.lift * 10;
  const back = limb(-64, SHOULDER_Y - shoulderLift, p.arms[0], p.arms[1], -1, 74, 70);
  const front = limb(64, SHOULDER_Y - shoulderLift, p.arms[2], p.arms[3], 1, 74, 70);
  const beard = isSam ? clamp(age * 1.0) : 0; // grows a little every year, never a long grey beard
  const wrinkles = clamp((age - 0.55) * 2.2);
  const recede = isMax ? age * 14 : 0;
  const breatheScale = 1 + idle(seed, t).breathe;
  const sy = p.squash * (1 - 0.12 * (props.land ?? 0));
  const sx = 1 / sy;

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

  return (
    <g>
      <g transform={`translate(${jitter}, 0) scale(${facing * sx * (look.scale ?? 1)}, ${sy * (look.scale ?? 1)})`}>
        <ellipse cx={0} cy={6} rx={115 * (1 + Math.min(0, p.bob) / 200)} ry={18} fill={C.ink} opacity={0.18} />
        <g transform={`translate(0, ${p.bob + nod * 6})`}>
          <g>
            <Leg hx={-32} hip={p.legs[0]} knee={p.legs[1]} color={look.legs} shoe={look.shoes} isSam={isSam} />
            <Leg hx={32} hip={p.legs[2]} knee={p.legs[3]} color={look.legs} shoe={look.shoes} isSam={isSam} />
          </g>
          {look.dress ? <path d={`M -84 ${HIP_Y - 10} L 84 ${HIP_Y - 10} L ${104 + p.legs[2] * 0.4} -58 Q 0 -44 ${-104 + p.legs[0] * 0.4} -58 Z`} fill={mix(look.top, C.ink, 0.12)} {...O} /> : null}
          <g transform={`rotate(${p.lean}, 0, ${HIP_Y})`}>
            <Tube pts={back.pts} color={look.top} w={36} />
            {held("back")}
            <Hand x={back.hx} y={back.hy} ang={back.ang} skin={skin} side={-1} />
            {p.frontBehind ? <><Tube pts={front.pts} color={look.top} w={36} /><Hand x={front.hx} y={front.hy} ang={front.ang} skin={skin} side={1} /></> : null}
            {/* body: a soft pear that breathes */}
            <g transform={`translate(0, ${HIP_Y}) scale(${breatheScale}, ${2 - breatheScale}) translate(0, ${-HIP_Y})`}>
              {isSam && !suited ? <path d="M -60 -300 Q -36 -334 0 -326 Q 36 -334 60 -300 Z" fill={mix(look.top, C.ink, 0.2)} {...O} /> : null}
              <path d="M -66 -304 Q -96 -230 -90 -152 Q -88 -124 -58 -124 L 58 -124 Q 88 -124 90 -152 Q 96 -230 66 -304 Q 0 -322 -66 -304 Z" fill={look.top} {...O} />
              {suited ? (
                <>
                  <path d="M -40 -312 L 0 -214 L 40 -312 Q 0 -322 -40 -312 Z" fill={C.white} {...O} strokeWidth={5} />
                  <path d="M -11 -300 L 11 -300 L 15 -246 L 0 -224 L -15 -246 Z" fill={base.top} {...O} strokeWidth={4} />
                  <path d="M -40 -312 L -8 -222 L -30 -236 M 40 -312 L 8 -222 L 30 -236" fill="none" {...O} strokeWidth={5} />
                  <circle cx={0} cy={-190} r={6} fill={C.ink} />
                  <circle cx={0} cy={-160} r={6} fill={C.ink} />
                </>
              ) : isSam ? (
                <>
                  <path d="M -48 -214 L 48 -214 L 58 -158 L -58 -158 Z" fill="none" {...O} strokeWidth={5} />
                  <path d="M -16 -306 L -20 -250 M 16 -306 L 20 -250" stroke={C.white} strokeWidth={6} strokeLinecap="round" />
                  <circle cx={-20} cy={-246} r={6} fill={C.white} stroke={C.ink} strokeWidth={3} />
                  <circle cx={20} cy={-246} r={6} fill={C.white} stroke={C.ink} strokeWidth={3} />
                  <path d="M -88 -150 Q 0 -138 88 -150 L 88 -128 Q 0 -118 -88 -128 Z" fill={mix(look.top, C.ink, 0.15)} {...O} strokeWidth={5} />
                </>
              ) : !isMax ? (
                <path d="M -40 -312 Q 0 -270 40 -312" fill="none" stroke={mix(look.top, C.ink, 0.35)} strokeWidth={6} strokeLinecap="round" />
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
            <g transform={`translate(0, ${-shoulderLift * 0.4}) rotate(${headTilt}, 0, ${SHOULDER_Y - 10})`}>
              <rect x={-24} y={SHOULDER_Y - 40} width={48} height={40} fill={skin} {...O} />
              <g transform={`translate(0, ${HEAD_Y})`}>
                {look.style === "long" || look.style === "bob" ? (
                  <path d={look.style === "long" ? "M -118 -20 Q -136 100 -112 150 Q -60 120 -50 100 L 50 100 Q 60 120 112 150 Q 136 100 118 -20 Z" : "M -120 -20 Q -130 90 -100 120 L 100 120 Q 130 90 120 -20 Z"}
                    transform={`rotate(${hairRot * 0.6}, 0, 0)`} fill={hair} {...O} />
                ) : null}
                {/* ears: the far one slips behind the head as he turns */}
                <circle cx={-HEAD_R + 2 + lookX * 14} cy={8} r={22} fill={skin} {...O} />
                <circle cx={HEAD_R - 2 + lookX * 14} cy={8} r={22} fill={skin} {...O} />
                <circle cx={0} cy={0} r={HEAD_R} fill={skin} {...O} />
                {beard > 0 && beard < 0.22 ? (
                  <path d="M -100 4 Q -104 96 0 102 Q 104 96 100 4 Q 80 66 0 70 Q -80 66 -100 4 Z" fill={hair} opacity={0.12 + beard} />
                ) : null}
                {beard >= 0.22 ? (
                  <path d={`M -106 -2 Q -112 ${86 + 22 * beard} 0 ${90 + 22 * beard} Q 112 ${86 + 22 * beard} 106 -2 Q 82 62 ${lookX * 20} 66 Q -82 62 -106 -2 Z`} fill={hair} {...O} />
                ) : null}
                <Face expression={expression} t={t} open={open} lid={lid} skin={skin} look={lookX} lookY={lk.y} isSam={isSam} wrinkles={wrinkles} />
                {beard >= 0.55 ? <path d={`M ${-46 + lookX * 20} 36 Q ${-22 + lookX * 20} 20 ${lookX * 20} 32 Q ${24 + lookX * 20} 20 ${48 + lookX * 20} 36 Q ${30 + lookX * 20} 46 ${lookX * 20} 40 Q ${-30 + lookX * 20} 46 ${-46 + lookX * 20} 36 Z`} fill={hair} {...O} strokeWidth={5} /> : null}
                {!isSam && !isMax ? <FamilyHair style={look.style} hair={hair} rot={hairRot} glasses={!!look.glasses} lookX={lookX} /> : isSam ? (
                  <>
                    <path d="M -110 -10 L -104 44 L -88 38 L -92 -10 Z M 110 -10 L 104 44 L 88 38 L 92 -10 Z" fill={hair} />
                    <g transform={`rotate(${hairRot * 0.5}, 0, 40)`}><Curls color={hair} t={t} bounce={Math.abs(p0.bob - p6.bob) / 12} /></g>
                  </>
                ) : (
                  <>
                    <g transform={`rotate(${hairRot * 0.4}, 0, 40)`}><path d={`M -112 8 Q -124 -108 -12 -120 Q 50 -152 86 -112 Q 122 -84 112 8 Q 104 ${-48 - recede} 54 ${-62 - recede} Q 14 ${-48 - recede} -36 ${-64 - recede} Q -90 ${-56 - recede} -112 8 Z`}
                      fill={hair} {...O} />
                    <path d="M -36 -108 Q 0 -128 46 -116" fill="none" stroke={C.ink} strokeWidth={4} strokeLinecap="round" opacity={0.35} />
                    <path d="M -64 -86 Q -30 -102 6 -98" fill="none" stroke={mix(hair, "#FFFFFF", 0.3)} strokeWidth={6} strokeLinecap="round" /></g>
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
