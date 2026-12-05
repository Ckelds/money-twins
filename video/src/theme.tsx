// Shared look for Money Twins: paper and ink, flat fills, a light hand-drawn "boil" on the lines.
// The paper-and-ink technique comes from our Odd Footnotes channel; the palette is Money Twins's own:
// pale ledger-green paper, green-black ink, money green for the fund, coral for the habit, Max blue, Sam yellow.
import React from "react";
import { interpolate, Easing } from "remotion";

export const W = 1080;
export const H = 1920;
export const FPS = 30;

export const C = {
  paper: "#EEF1DD",
  paperDark: "#DCE3C4",
  paperShade: "#C2CDA2",
  ink: "#1F2B25",
  inkSoft: "#4E5E55",
  green: "#2E9E6A", // the fund, saving
  red: "#EC6A48", // the habit, spending (coral)
  blue: "#3E7BD0", // Max
  mustard: "#F3B73F", // Sam
  teal: "#35A7A0",
  navy: "#24405E",
  sage: "#9CCB94", // banknotes
  plum: "#B9507A", // raspberry accent
  sky: "#CDE8EE",
  sea: "#7FC4D4",
  skin: ["#F4CBA2", "#D9A27A", "#B07A55", "#8A5A3C"],
  white: "#FCFCF3",
};

export const STROKE = 6;
export const display = "LilitaOne, sans-serif";
export const body = "Nunito, sans-serif";

export const clamp = (x: number, a = 0, b = 1) => Math.min(b, Math.max(a, x));
export const ease = (x: number) => Easing.bezier(0.33, 1, 0.68, 1)(clamp(x));
export const easeIO = (x: number) => Easing.bezier(0.65, 0, 0.35, 1)(clamp(x));
/** 0..1 over `dur` seconds starting at `at` (seconds), eased. */
export const since = (t: number, at: number, dur: number) => ease((t - at) / dur);
/** Overshooting pop 0 -> 1.12 -> 1 over `dur` seconds. */
export const pop = (t: number, at: number, dur = 0.35) => {
  const x = clamp((t - at) / dur);
  return x <= 0 ? 0 : interpolate(x, [0, 0.6, 1], [0, 1.12, 1]);
};
export const wobble = (t: number, speed = 1, amp = 1, phase = 0) => Math.sin(t * speed * Math.PI * 2 + phase) * amp;

/** Deterministic pseudo-random in [0,1) from an integer seed. */
export const rand = (seed: number) => {
  const x = Math.sin(seed * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
};

const hex = (c: string) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16));
/** Mix two #rrggbb colours, k = 0 gives a, 1 gives b. */
export const mix = (a: string, b: string, k: number) => {
  const A = hex(a), B = hex(b);
  return "#" + A.map((v, i) => Math.round(v + (B[i] - v) * clamp(k)).toString(16).padStart(2, "0")).join("");
};

/** SVG <defs> with the paper grain and the line "boil" (re-seeded every 4 frames). */
export const Defs: React.FC<{ frame: number }> = ({ frame }) => {
  const seed = Math.floor(frame / 4) % 5;
  return (
    <defs>
      <filter id="boil" x="-5%" y="-5%" width="110%" height="110%">
        <feTurbulence type="fractalNoise" baseFrequency="0.018" numOctaves={2} seed={seed} result="n" />
        <feDisplacementMap in="SourceGraphic" in2="n" scale={5} xChannelSelector="R" yChannelSelector="G" />
      </filter>
      <filter id="grain" x="0" y="0" width="100%" height="100%">
        <feTurbulence type="fractalNoise" baseFrequency="0.9" numOctaves={2} seed={3} />
        <feColorMatrix type="matrix" values="0 0 0 0 0.12  0 0 0 0 0.17  0 0 0 0 0.14  0 0 0 0.09 0" />
      </filter>
      <radialGradient id="vignette" cx="50%" cy="45%" r="75%">
        <stop offset="60%" stopColor="#000" stopOpacity={0} />
        <stop offset="100%" stopColor={C.ink} stopOpacity={0.34} />
      </radialGradient>
      <pattern id="hatch" width="18" height="18" patternUnits="userSpaceOnUse" patternTransform="rotate(35)">
        <line x1="0" y1="0" x2="0" y2="18" stroke={C.ink} strokeWidth={2} opacity={0.18} />
      </pattern>
    </defs>
  );
};

/** Paper sheet that fills the frame. */
export const PaperBg: React.FC<{ color?: string }> = ({ color = C.paper }) => (
  <>
    <rect width={W} height={H} fill={color} />
    <rect width={W} height={H} filter="url(#grain)" />
  </>
);

export const Vignette: React.FC = () => <rect width={W} height={H} fill="url(#vignette)" pointerEvents="none" />;

/** Text with a thick ink outline (paint-order stroke). */
export const InkText: React.FC<{
  x: number; y: number; size: number; children: React.ReactNode; fill?: string; anchor?: "start" | "middle" | "end";
  font?: string; stroke?: number; rotate?: number; opacity?: number; letterSpacing?: number;
}> = ({ x, y, size, children, fill = C.white, anchor = "middle", font = display, stroke, rotate = 0, opacity = 1, letterSpacing = 0 }) => (
  <text x={x} y={y} fontSize={size} fontFamily={font} textAnchor={anchor} fill={fill} stroke={C.ink}
    strokeWidth={stroke ?? Math.max(4, size / 9)} strokeLinejoin="round" paintOrder="stroke" opacity={opacity}
    letterSpacing={letterSpacing} transform={rotate ? `rotate(${rotate}, ${x}, ${y})` : undefined}>
    {children}
  </text>
);

/** A paper label with ink border and a dropped ink shadow. */
export const Tag: React.FC<{ x: number; y: number; text: string; size?: number; fill?: string; color?: string; rotate?: number; scale?: number; font?: string }> = (
  { x, y, text, size = 44, fill = C.white, color = C.ink, rotate = 0, scale = 1, font = body }) => {
  const w = Math.max(80, text.length * size * (font === display ? 0.5 : 0.56) + size * 0.9);
  const h = size * 1.45;
  return (
    <g transform={`translate(${x}, ${y}) rotate(${rotate}) scale(${scale})`}>
      <rect x={-w / 2 + 6} y={-h / 2 + 8} width={w} height={h} rx={h * 0.28} fill={C.ink} opacity={0.35} />
      <rect x={-w / 2} y={-h / 2} width={w} height={h} rx={h * 0.28} fill={fill} stroke={C.ink} strokeWidth={5} />
      <text x={0} y={size * 0.36} fontSize={size} fontFamily={font} fontWeight={800} textAnchor="middle" fill={color}>{text}</text>
    </g>
  );
};

/** Slowly turning sunburst on paper: the backdrop of the title cards. */
export const Burst: React.FC<{ t: number; color: string; cy?: number }> = ({ t, color, cy = H * 0.42 }) => (
  <g>
    <rect width={W} height={H} fill={color} />
    <g transform={`translate(${W / 2}, ${cy}) rotate(${t * 6})`}>
      {Array.from({ length: 18 }, (_, i) => (
        <path key={i} d="M 0 0 L -160 -1700 L 160 -1700 Z" transform={`rotate(${i * 20})`} fill="#FFFFFF" opacity={0.12} />
      ))}
    </g>
    <rect width={W} height={H} filter="url(#grain)" />
  </g>
);
