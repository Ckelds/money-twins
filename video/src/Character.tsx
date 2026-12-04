// Bob and Ib, drawn in code. Origin at the feet; about 600 px tall. `action` sets the pose, the prop in hand and
// the face; `age` (0 at 25, 1 at 45) greys the hair and grows Ib's beard.
import React from "react";
import { c, Icon } from "./Icons";

export type Action =
  | "idle" | "walk" | "sip" | "dance" | "phone" | "shop" | "cook" | "work" | "sleep" | "cheer" | "shock"
  | "facepalm" | "shrug" | "count" | "worry" | "relax";
type Mood = "smile" | "grin" | "shock" | "meh" | "asleep";

const LOOKS: Record<string, { shirt: string; hair: string; pants: string; glasses: boolean; beard: boolean }> = {
  Bob: { shirt: "#3D7DD8", hair: "#6B4226", pants: "#33415C", glasses: true, beard: false },
  Ib: { shirt: "#F2B53A", hair: "#2E2A27", pants: "#5B4636", glasses: false, beard: true },
};

const mix = (a: string, b: string, k: number) => {
  const p = (s: string) => [1, 3, 5].map((i) => parseInt(s.slice(i, i + 2), 16));
  const [x, y] = [p(a), p(b)];
  return `rgb(${x.map((v, i) => Math.round(v + (y[i] - v) * k)).join(",")})`;
};

const MOOD: Record<Action, Mood> = {
  idle: "smile", walk: "smile", sip: "smile", dance: "grin", phone: "smile", shop: "grin", cook: "smile",
  work: "meh", sleep: "asleep", cheer: "grin", shock: "shock", facepalm: "meh", shrug: "smile", count: "grin",
  worry: "meh", relax: "smile",
};

export const Character: React.FC<{ name: string; x: number; y: number; t: number; action: Action; age: number;
  scale?: number; flip?: boolean }> = ({ name, x, y, t, action, age, scale = 1, flip = false }) => {
  const look = LOOKS[name] ?? LOOKS.Bob;
  const phase = name === "Bob" ? 0 : 1.7;
  const w = Math.sin(t * 2.4 + phase);
  const fast = Math.sin(t * 9 + phase);
  const mood = MOOD[action] ?? "smile";
  const stroke = { stroke: c.ink, strokeWidth: 6, strokeLinejoin: "round" as const, strokeLinecap: "round" as const };
  const hair = mix(look.hair, "#C9C4BE", Math.min(1, age * 0.75));

  // body motion
  let lift = w * 6; // gentle breathing bounce
  let tilt = 0;
  let dx = 0;
  let legSwing = 0;
  if (action === "walk") { lift = Math.abs(fast) * -10; legSwing = fast * 18; dx = Math.sin(t * 1.3 + phase) * 40; }
  if (action === "dance") { lift = -Math.abs(Math.sin(t * 6)) * 26; tilt = Math.sin(t * 3 + phase) * 9; }
  if (action === "cheer") { lift = -Math.abs(Math.sin(t * 7)) * 34; }
  if (action === "worry") { dx = Math.sin(t * 30) * 2.5; }
  if (action === "sleep") { tilt = -8; lift = 0; }
  if (action === "relax") { tilt = -4; }
  if (action === "shock") { lift = -8; }

  // hands: [left x, left y, right x, right y] relative to the feet
  const sw = w * 8;
  const hands: Record<Action, [number, number, number, number]> = {
    idle: [-135, -230 + sw, 135, -230 - sw],
    walk: [-130, -235 + fast * 30, 130, -235 - fast * 30],
    sip: [-135, -230 + sw, 55, -445],
    dance: [-150, -470 + Math.sin(t * 6) * 60, 150, -470 - Math.sin(t * 6) * 60],
    phone: [-135, -230 + sw, 50, -345],
    shop: [-145, -215, 145, -215],
    cook: [-70, -275, 75, -275],
    work: [-60, -285 + fast * 6, 60, -285 - fast * 6],
    sleep: [-125, -220, 125, -220],
    cheer: [-160, -505 - Math.abs(fast) * 30, 160, -505 - Math.abs(fast) * 30],
    shock: [-150, -455, 150, -455],
    facepalm: [-135, -230, 28, -495],
    shrug: [-175, -375, 175, -375],
    count: [-55, -320, 60, -330],
    worry: [-30, -330, 30, -330],
    relax: [-85, -575, 85, -575],
  };
  const [lx, ly, rx, ry] = hands[action] ?? hands.idle;
  const brow = mood === "shock" ? -16 : mood === "meh" ? 5 : action === "shrug" ? -10 : 0;
  const blink = (t + phase) % 3.4 < 0.12 ? 0.15 : 1;
  const eyes = mood === "asleep"
    ? <g><path d="M -48 -495 Q -36 -486 -24 -495" fill="none" {...stroke} /><path d="M 24 -495 Q 36 -486 48 -495" fill="none" {...stroke} /></g>
    : <g><ellipse cx={-36} cy={-495} rx={12} ry={14 * blink} fill={c.ink} /><ellipse cx={36} cy={-495} rx={12} ry={14 * blink} fill={c.ink} /></g>;
  const mouth = {
    smile: <path d="M -34 -448 Q 0 -418 34 -448" fill="none" {...stroke} />,
    grin: <path d="M -40 -452 Q 0 -400 40 -452 Z" fill="#8C2F1B" {...stroke} />,
    shock: <ellipse cx={0} cy={-440} rx={20} ry={28} fill="#8C2F1B" {...stroke} />,
    meh: <path d="M -28 -440 Q 0 -450 28 -440" fill="none" {...stroke} />,
    asleep: <ellipse cx={0} cy={-442} rx={10} ry={8} fill="#8C2F1B" {...stroke} />,
  }[mood];

  const prop = (kind: string, px: number, py: number, s: number, color: string) => (
    <g transform={`translate(${px}, ${py}) scale(${s})`}><Icon kind={kind} color={color} /></g>
  );

  return (
    <g transform={`translate(${x + dx}, ${y}) scale(${flip ? -scale : scale}, ${scale})`}>
      <ellipse cx={0} cy={6} rx={130} ry={18} fill="rgba(43,33,24,0.14)" />
      <g transform={`translate(0, ${lift}) rotate(${tilt}, 0, -250)`}>
        {/* legs and shoes */}
        <g transform={`rotate(${legSwing}, -38, -190)`}>
          <rect x={-62} y={-190} width={48} height={190} rx={20} fill={look.pants} {...stroke} />
          <ellipse cx={-44} cy={-4} rx={42} ry={18} fill={c.ink} />
        </g>
        <g transform={`rotate(${-legSwing}, 38, -190)`}>
          <rect x={14} y={-190} width={48} height={190} rx={20} fill={look.pants} {...stroke} />
          <ellipse cx={44} cy={-4} rx={42} ry={18} fill={c.ink} />
        </g>
        {/* arms */}
        <path d={`M -80 -360 L ${lx} ${ly}`} {...stroke} stroke={look.shirt} strokeWidth={40} />
        <path d={`M 80 -360 L ${rx} ${ry}`} {...stroke} stroke={look.shirt} strokeWidth={40} />
        {/* body */}
        <rect x={-100} y={-400} width={200} height={235} rx={70} fill={look.shirt} {...stroke} />
        {action === "work" ? prop("laptop", 0, -300, 0.95, "#C9D3DD") : null}
        {action === "cook" ? prop("pan", 10, -285, 0.9, "#555") : null}
        <circle cx={lx} cy={ly} r={22} fill={c.skin} {...stroke} />
        <circle cx={rx} cy={ry} r={22} fill={c.skin} {...stroke} />
        {/* head */}
        <g transform={action === "phone" ? "rotate(8, 0, -400)" : ""}>
          <circle cx={0} cy={-480} r={98} fill={c.skin} {...stroke} />
          {look.beard ? (
            <path d="M -88 -470 Q -80 -385 0 -378 Q 80 -385 88 -470 Q 60 -430 0 -428 Q -60 -430 -88 -470 Z"
              fill={hair} opacity={Math.min(1, age * 1.2)} />
          ) : null}
          <path d={name === "Bob"
            ? "M -100 -500 Q -105 -590 -20 -585 Q 10 -610 50 -585 Q 108 -580 100 -500 Q 70 -560 0 -548 Q -60 -560 -100 -500 Z"
            : "M -102 -490 Q -110 -600 0 -592 Q 110 -600 102 -490 Q 95 -540 40 -545 Q -10 -520 -60 -548 Q -95 -535 -102 -490 Z"}
            fill={hair} {...stroke} />
          <path d={`M -58 ${-530 + brow} L -20 ${-526 + brow}`} {...stroke} />
          <path d={`M 20 ${-526 + brow} L 58 ${-530 + brow}`} {...stroke} />
          {eyes}
          {look.glasses ? (
            <g fill="none" {...stroke} strokeWidth={5}>
              <circle cx={-36} cy={-495} r={28} /><circle cx={36} cy={-495} r={28} /><path d="M -8 -497 L 8 -497" />
            </g>
          ) : null}
          <circle cx={-62} cy={-458} r={13} fill="#F29C86" opacity={0.6} />
          <circle cx={62} cy={-458} r={13} fill="#F29C86" opacity={0.6} />
          {mouth}
          {mood === "shock" || action === "worry"
            ? <path d="M 92 -560 Q 104 -530 92 -520 Q 80 -530 92 -560 Z" fill="#7CC4F2" {...stroke} strokeWidth={4} /> : null}
        </g>
        {/* props in hand, drawn over the hands */}
        {action === "sip" ? prop("coffee", rx + 18, ry - 10, 0.55, c.spend) : null}
        {action === "phone" ? prop("phone", rx + 10, ry - 20, 0.6, "#7CC4F2") : null}
        {action === "shop" ? <>{prop("bag", lx, ly + 60, 0.75, "#E8613C")}{prop("bag", rx, ry + 60, 0.75, "#B388FF")}</> : null}
        {action === "count" ? <>{prop("bill", lx + 10, ly - 30, 0.6, "")}{prop("bill", rx - 10, ry - 45, 0.6, "")}</> : null}
        {action === "sleep" ? (
          <text x={110} y={-600 - ((t * 40) % 60)} fontSize={60} fontWeight={900} fill={c.ink} opacity={0.7}
            fontFamily="Inter, sans-serif">z</text>
        ) : null}
      </g>
    </g>
  );
};
