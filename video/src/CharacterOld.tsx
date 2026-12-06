// Max and Sam, two fictional twin brothers drawn in the paper-and-ink cartoon style. Feet at (0, 0), about 540 px tall.
// Max: glasses, side-parted brown hair, blue sweater. Sam: curly dark hair, yellow hoodie, a beard that grows.
// `action` sets the pose, the face and what is in their hands; `age` (0 at 25, 1 at 45) greys the hair, grows Sam's
// beard and adds laugh lines. Both blink; on the phone the mouth moves.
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
  work: "neutral", sleep: "asleep", cheer: "happy", shock: "shock", facepalm: "sad", shrug: "confused", count: "smug",
  worry: "scared", relax: "smug",
};

const O = { stroke: C.ink, strokeWidth: STROKE, strokeLinejoin: "round" as const, strokeLinecap: "round" as const };

type Pose = { arms: [number, number, number, number]; lean: number; bob: number; legs: number; shake: number; frontBehind?: boolean };

/** Arms: [back a1, a2, front a1, a2] in degrees; a1 from hanging straight down (90 = out sideways), a2 at the elbow. */
function pose(action: Action, t: number, seed: number): Pose {
  const s = (f: number, a: number, p = 0) => Math.sin(t * f * Math.PI * 2 + p + seed) * a;
  const breathe = s(0.5, 3);
  const still = { lean: 0, bob: breathe, legs: 0, shake: 0 };
  switch (action) {
    case "walk": return { arms: [12 + s(1.6, 22), -10, 12 - s(1.6, 22), -10], lean: 3, bob: -Math.abs(s(1.6, 10)), legs: s(1.6, 22), shake: 0 };
    case "sip": return { ...still, arms: [14, -6, 45, 175], lean: -3 };
    case "dance": return { arms: [130 + s(1, 35), 40 + s(1, 30), 130 - s(1, 35), 40 - s(1, 30)], lean: s(1, 7), bob: -Math.abs(s(1, 18)), legs: s(1, 10), shake: 0 };
    case "phone": return { ...still, arms: [14, -6, 120, 90] };
    case "shop": return { ...still, arms: [22, -14, 22, -14] };
    case "cook": return { ...still, arms: [14, -6, 20, 100 + s(1.2, 8)] };
    case "work": return { ...still, arms: [60, -130 + s(4, 6), 60, -130 - s(4, 6)] };
    case "sleep": return { arms: [8, 0, 8, 0], lean: -5, bob: 0, legs: 0, shake: 0 };
    case "cheer": return { arms: [160 + s(2, 12), 10, 160 + s(2, 12, 1.5), 10], lean: 0, bob: -Math.abs(s(1.2, 26)), legs: 0, shake: 0 };
    case "shock": return { arms: [120, 30, 120, 30], lean: -4, bob: -6, legs: 0, shake: 1.5 };
    case "facepalm": return { ...still, arms: [14, -6, 38, 162], lean: 8 };
    case "shrug": return { ...still, arms: [60, 100, 60, 100], bob: breathe - Math.max(0, s(0.6, 8)) };
    case "count": return { ...still, arms: [45, 110 + s(1.5, 6), 45, 110 - s(1.5, 6)] };
    case "worry": return { arms: [70, 120, 70, 120], lean: -4, bob: 0, legs: 0, shake: 2 };
    case "relax": return { ...still, arms: [140, 75, 140, 75], lean: -4, frontBehind: true };
    default: return { ...still, arms: [12, -6, 12, -6] };
  }
}

const armGeom = (sx: number, sy: number, a1: number, a2: number, side: number) => {
  const r1 = (a1 * Math.PI) / 180, r2 = ((a1 + a2) * Math.PI) / 180;
  const ex = sx + side * Math.sin(r1) * 82, ey = sy + Math.cos(r1) * 82;
  return { pts: `${sx},${sy} ${ex},${ey} ${ex + side * Math.sin(r2) * 78},${ey + Math.cos(r2) * 78}`, hx: ex + side * Math.sin(r2) * 78, hy: ey + Math.cos(r2) * 78 };
};

const Arm: React.FC<{ pts: string; color: string }> = ({ pts, color }) => (
  <g>
    <polyline points={pts} fill="none" stroke={C.ink} strokeWidth={48} strokeLinecap="round" strokeLinejoin="round" />
    <polyline points={pts} fill="none" stroke={color} strokeWidth={36} strokeLinecap="round" strokeLinejoin="round" />
  </g>
);
const Hand: React.FC<{ x: number; y: number; skin: string }> = ({ x, y, skin }) => <circle cx={x} cy={y} r={21} fill={skin} {...O} />;

const Face: React.FC<{ expression: string; t: number; seed: number; talking: boolean; skin: string }> = ({ expression, t, seed, talking, skin }) => {
  const period = 2.8 + rand(seed) * 1.8;
  const blink = (t + rand(seed + 1) * period) % period < 0.12;
  const big = expression === "shock" || expression === "scared";
  const ry = big ? 30 : 24;
  const lid = expression === "smug" ? 0.42 : expression === "sad" ? 0.25 : 0;
  const closed = expression === "asleep" || expression === "content";
  const eyes = [-34, 34].map((x) => (
    <g key={x} transform={`translate(${x}, -430)`}>
      {closed ? (
        expression === "asleep"
          ? <path d="M -18 2 Q 0 12 18 2" stroke={C.ink} strokeWidth={6} fill="none" strokeLinecap="round" />
          : <path d="M -18 4 Q 0 -12 18 4" stroke={C.ink} strokeWidth={6} fill="none" strokeLinecap="round" />
      ) : blink ? (
        <path d="M -18 0 Q 0 8 18 0" stroke={C.ink} strokeWidth={6} fill="none" strokeLinecap="round" />
      ) : (
        <>
          <ellipse rx={20} ry={ry} fill={C.white} stroke={C.ink} strokeWidth={5} />
          <circle cx={3} cy={big ? 0 : 3} r={big ? 7 : 10} fill={C.ink} />
          <circle cx={6} cy={big ? -3 : 0} r={3} fill={C.white} />
          {lid ? <path d={`M -21 ${-ry} L 21 ${-ry} L 21 ${-ry + ry * 2 * lid} L -21 ${-ry + ry * 2 * lid} Z`} fill={skin} stroke={C.ink} strokeWidth={5} /> : null}
        </>
      )}
    </g>
  ));
  const brows: Record<string, [number, number]> = { sad: [-14, 14], confused: [-14, 0], scared: [-10, 10], smug: [6, -6], asleep: [-4, 4] };
  const [bl, br] = brows[expression] ?? [0, 0];
  const by = big ? -480 : -468;
  const open = talking ? 0.35 + 0.65 * Math.abs(Math.sin(t * 9.5 + seed)) * Math.abs(Math.sin(t * 4.1)) : 0;
  const line = { fill: "none", stroke: C.ink, strokeWidth: 6, strokeLinecap: "round" as const };
  let mouth: React.ReactNode;
  if (expression === "shock" || expression === "scared") {
    mouth = <ellipse cx={0} cy={-372} rx={expression === "scared" ? 22 : 17} ry={expression === "scared" ? 13 + 4 * Math.sin(t * 20) : 24} fill="#5A1E1E" stroke={C.ink} strokeWidth={5} />;
  } else if (open > 0.05) {
    mouth = <path d={`M -26 -378 Q 0 ${-378 + 40 * open} 26 -378 Q 0 -370 -26 -378 Z`} fill="#5A1E1E" stroke={C.ink} strokeWidth={5} strokeLinejoin="round" />;
  } else if (expression === "happy") {
    mouth = <path d="M -32 -384 Q 0 -340 32 -384 Z" fill="#5A1E1E" stroke={C.ink} strokeWidth={5} strokeLinejoin="round" />;
  } else if (expression === "smug") {
    mouth = <path d="M -24 -372 Q 8 -364 30 -388" {...line} />;
  } else if (expression === "sad") {
    mouth = <path d="M -24 -366 Q 0 -386 24 -366" {...line} />;
  } else if (expression === "confused") {
    mouth = <path d="M -24 -374 Q -12 -382 0 -374 Q 12 -366 24 -374" {...line} />;
  } else if (expression === "asleep") {
    mouth = <ellipse cx={0} cy={-372} rx={10} ry={8} fill="#5A1E1E" stroke={C.ink} strokeWidth={4} />;
  } else if (expression === "content") {
    mouth = <path d="M -22 -378 Q 0 -360 22 -378" {...line} />;
  } else {
    mouth = <path d="M -22 -378 Q 0 -364 22 -378" {...line} />;
  }
  return (
    <g>
      {eyes}
      <line x1={-54} y1={by - bl / 2} x2={-16} y2={by + bl / 2} stroke={C.ink} strokeWidth={9} strokeLinecap="round" />
      <line x1={16} y1={by + br / 2} x2={54} y2={by - br / 2} stroke={C.ink} strokeWidth={9} strokeLinecap="round" />
      {mouth}
      {expression === "scared" ? <path d="M 82 -478 Q 94 -454 82 -448 Q 70 -454 82 -478 Z" fill="#9FD3E6" stroke={C.ink} strokeWidth={4} /> : null}
    </g>
  );
};

/** Sam's curls: a ring of outlined circles over the top of the head, with the inner outlines hidden. */
const Curls: React.FC<{ color: string }> = ({ color }) => {
  const pts = Array.from({ length: 9 }, (_, i) => {
    const a = ((196 + i * 18.5) * Math.PI) / 180;
    return [Math.cos(a) * 92, -425 + Math.sin(a) * 92 - (i % 2 ? 4 : 0)];
  });
  return (
    <g>
      {pts.map(([x, y], i) => <circle key={i} cx={x} cy={y} r={34} fill={color} {...O} />)}
      {pts.map(([x, y], i) => <circle key={`f${i}`} cx={x} cy={y} r={30} fill={color} />)}
      <path d="M -94 -420 Q -98 -500 0 -506 Q 98 -500 94 -420 Q 70 -462 30 -466 Q 0 -450 -34 -466 Q -74 -460 -94 -420 Z" fill={color} />
      <path d="M -94 -420 Q -70 -460 -34 -466 Q 0 -450 30 -466 Q 70 -462 94 -420" fill="none" {...O} />
    </g>
  );
};

export const CharacterOld: React.FC<{
  name: string; action?: Action; age?: number; t: number; facing?: number; cup?: string; talking?: boolean;
  /** Pose the twin is coming from, and how far (0..1) he has moved into `action`: smooth changes of pose. */
  from?: Action; blend?: number;
}> = ({ name, action = "idle", age = 0, t, facing = 1, cup = "coffee", talking, from, blend = 1 }) => {
  const isSam = name === "Sam";
  const look = LOOKS[name] ?? LOOKS.Max;
  const seed = isSam ? 23 : 7;
  const valid = (a?: string): Action => ((ACTIONS as readonly string[]).includes(a ?? "") ? a : "idle") as Action;
  const k = from ? clamp(blend) : 1;
  const act: Action = k < 0.5 ? valid(from) : valid(action);
  const p1 = pose(valid(action), t, seed);
  const p0 = from ? pose(valid(from), t, seed) : p1;
  const lerp = (a: number, b: number) => a + (b - a) * k;
  const p: Pose = { arms: p1.arms.map((v, i) => lerp(p0.arms[i], v)) as Pose["arms"], lean: lerp(p0.lean, p1.lean),
    bob: lerp(p0.bob, p1.bob), legs: lerp(p0.legs, p1.legs), shake: lerp(p0.shake, p1.shake),
    frontBehind: (k < 0.5 ? p0 : p1).frontBehind };
  const expression = EXPR[act];
  const hair = mix(look.hair, GREY, clamp(age * 0.85));
  const skin = look.skin;
  const jitter = p.shake ? Math.sin(t * 60) * p.shake : 0;
  const back = armGeom(-72, -312, p.arms[0], p.arms[1], -1);
  const front = armGeom(72, -312, p.arms[2], p.arms[3], 1);
  const beard = isSam ? clamp(age * 1.15) : 0;
  const wrinkles = clamp((age - 0.55) * 2.2);
  const recede = isSam ? 0 : age * 14;

  // things in the hands, drawn upright at the hand and covered by the hand
  const held = (side: "back" | "front"): React.ReactNode => {
    const h = side === "back" ? back : front;
    const at = (dx: number, dy: number, kind: string, size: number, rot = 0, color?: string, flip = false) => (
      <g transform={`translate(${h.hx + dx}, ${h.hy + dy}) rotate(${rot}) scale(${flip ? -1 : 1}, 1)`}>
        <Obj kind={kind} size={size} t={t} color={color} />
      </g>
    );
    if (act === "shop") return at(0, 62, "bag", 150, side === "back" ? -6 : 6, side === "back" ? C.plum : C.red);
    if (act === "count") return at(side === "back" ? -10 : 10, -34, "bill", 120, side === "back" ? -24 : 18);
    if (side === "back") return null;
    if (act === "sip") return at(-30, -46, cup, cup === "party" ? 135 : 120, -8);
    if (act === "phone") return at(4, -8, "phone", 100, 14);
    if (act === "cook") return at(-52, 8, "pan", 160);
    return null;
  };

  return (
    <g>
      <g transform={`translate(${jitter}, 0) scale(${facing}, 1)`}>
        <ellipse cx={0} cy={6} rx={115} ry={18} fill={C.ink} opacity={0.18} />
        <g transform={`translate(0, ${p.bob})`}>
          {/* legs and shoes */}
          {[[-36, p.legs], [36, -p.legs]].map(([x, a], i) => (
            <g key={i} transform={`rotate(${a}, ${x}, -150)`}>
              <rect x={x - 24} y={-160} width={48} height={150} rx={18} fill={look.legs} {...O} />
              <path d={`M ${x - 28} -16 L ${x + 34} -16 Q ${x + 42} 4 ${x + 26} 6 L ${x - 28} 6 Z`} fill={look.shoes} {...O} />
              {isSam ? <path d={`M ${x - 28} -2 L ${x + 36} -2`} stroke={C.ink} strokeWidth={4} /> : null}
            </g>
          ))}
          <g transform={`rotate(${p.lean}, 0, -150)`}>
            <Arm pts={back.pts} color={look.top} />
            {held("back")}
            <Hand x={back.hx} y={back.hy} skin={skin} />
            {p.frontBehind ? <><Arm pts={front.pts} color={look.top} /><Hand x={front.hx} y={front.hy} skin={skin} /></> : null}
            {/* body */}
            {isSam ? <path d="M -70 -332 Q -40 -370 0 -360 Q 40 -370 70 -332 Z" fill={mix(look.top, C.ink, 0.2)} {...O} /> : null}
            <path d="M -78 -335 Q -94 -240 -86 -150 L 86 -150 Q 94 -240 78 -335 Q 0 -352 -78 -335 Z" fill={look.top} {...O} />
            {isSam ? (
              <>
                <path d="M -50 -230 L 50 -230 L 60 -170 L -60 -170 Z" fill="none" {...O} strokeWidth={5} />
                <path d="M -16 -338 L -20 -276 M 16 -338 L 20 -276" stroke={C.white} strokeWidth={6} strokeLinecap="round" />
                <circle cx={-20} cy={-272} r={6} fill={C.white} stroke={C.ink} strokeWidth={3} />
                <circle cx={20} cy={-272} r={6} fill={C.white} stroke={C.ink} strokeWidth={3} />
                <rect x={-88} y={-172} width={176} height={22} rx={8} fill={mix(look.top, C.ink, 0.15)} {...O} strokeWidth={5} />
              </>
            ) : (
              <>
                <path d="M -34 -344 L 0 -312 L -10 -298 L -40 -330 Z M 34 -344 L 0 -312 L 10 -298 L 40 -330 Z" fill={C.white} {...O} strokeWidth={4} />
                {[-300, -270, -240, -210, -180].map((y) => <path key={y} d={`M -84 ${y} L 84 ${y}`} stroke={C.ink} strokeWidth={3} opacity={0.12} />)}
                <rect x={-88} y={-172} width={176} height={22} rx={8} fill={mix(look.top, C.ink, 0.2)} {...O} strokeWidth={5} />
              </>
            )}
            {act === "work" ? <g transform="translate(0, -250)"><Obj kind="laptop" size={190} t={t} /></g> : null}
            {/* head */}
            <rect x={-26} y={-356} width={52} height={36} fill={skin} {...O} />
            <circle cx={-96} cy={-420} r={20} fill={skin} {...O} />
            <circle cx={96} cy={-420} r={20} fill={skin} {...O} />
            <circle cx={0} cy={-425} r={98} fill={skin} {...O} />
            <ellipse cx={-54} cy={-392} rx={18} ry={10} fill={C.red} opacity={0.22} />
            <ellipse cx={54} cy={-392} rx={18} ry={10} fill={C.red} opacity={0.22} />
            {beard > 0 && beard < 0.3 ? (
              <path d="M -88 -420 Q -92 -330 0 -326 Q 92 -330 88 -420 Q 70 -360 0 -356 Q -70 -360 -88 -420 Z" fill={hair} opacity={0.12 + beard} />
            ) : null}
            {beard >= 0.3 ? (
              <path d={`M -92 -425 Q -98 ${-330 + 40 * beard} 0 ${-330 + 40 * beard} Q 98 ${-330 + 40 * beard} 92 -425 Q 70 -362 0 -356 Q -70 -362 -92 -425 Z`} fill={hair} {...O} />
            ) : null}
            {wrinkles > 0 ? (
              <g stroke={C.ink} strokeWidth={4} strokeLinecap="round" opacity={0.5 * wrinkles} fill="none">
                <path d="M -64 -440 L -76 -446 M -64 -428 L -77 -426" /><path d="M 64 -440 L 76 -446 M 64 -428 L 77 -426" />
              </g>
            ) : null}
            <Face expression={expression} t={t} seed={seed} talking={talking ?? act === "phone"} skin={skin} />
            {beard >= 0.55 ? <path d="M -46 -390 Q -24 -406 0 -394 Q 24 -406 46 -390 Q 30 -380 0 -386 Q -30 -380 -46 -390 Z" fill={hair} {...O} strokeWidth={5} /> : null}
            <ellipse cx={4} cy={-405} rx={13} ry={10} fill={skin} stroke={C.ink} strokeWidth={4} />
            {isSam ? (
              <>
                <path d="M -96 -440 L -92 -392 L -78 -398 L -80 -440 Z M 96 -440 L 92 -392 L 78 -398 L 80 -440 Z" fill={hair} />
                <Curls color={hair} />
              </>
            ) : (
              <>
                <path d={`M -98 -418 Q -108 -520 -10 -530 Q 44 -560 74 -526 Q 108 -500 98 -418 Q 88 ${-466 - recede} 44 ${-478 - recede} Q 10 ${-462 - recede} -36 ${-478 - recede} Q -82 ${-470 - recede} -98 -418 Z`} fill={hair} {...O} />
                <path d="M -30 -520 Q 0 -540 40 -530" fill="none" stroke={C.ink} strokeWidth={4} strokeLinecap="round" opacity={0.35} />
                <g fill="none" stroke={C.ink} strokeWidth={6}>
                  <circle cx={-36} cy={-430} r={30} fill={C.white} fillOpacity={0.18} />
                  <circle cx={36} cy={-430} r={30} fill={C.white} fillOpacity={0.18} />
                  <path d="M -6 -434 Q 0 -440 6 -434 M -66 -436 L -94 -444 M 66 -436 L 94 -444" />
                </g>
              </>
            )}
            {/* front arm and what it holds */}
            {!p.frontBehind ? <><Arm pts={front.pts} color={look.top} />{held("front")}<Hand x={front.hx} y={front.hy} skin={skin} /></> : null}
          </g>
        </g>
      </g>
      {act === "sleep" ? [0, 1, 2].map((i) => {
        const k = ((t * 0.5 + i / 3) % 1);
        return <InkText key={i} x={110 + k * 60} y={-560 - k * 160} size={50 + k * 30} opacity={Math.sin(k * Math.PI)}>z</InkText>;
      }) : null}
    </g>
  );
};
