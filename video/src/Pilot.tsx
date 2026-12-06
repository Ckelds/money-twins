// Pilot of the new long-video style (1920x1080): shots built from the numbers, events timed to the spoken words,
// a moving camera, varied transitions and sound effects. Driven by pilot/build.py (props: shots with cue times).
import React from "react";
import { AbsoluteFill, Audio, Sequence, staticFile, useCurrentFrame, useVideoConfig } from "remotion";
import { C, Defs, InkText, body, clamp, display, ease, easeIO, mix, pop, rand } from "./theme";
import { Character, type Action } from "./Character";
import { Obj } from "./Objects";
import { Place } from "./Places";
import { LH, LW, TWIN, usd } from "./TwinsLong";

type Word = { text: string; start: number; end: number };
export type Shot = {
  type: string; start: number; end: number; age: number; transition: string; text: string;
  cueAt: Record<string, number>; words: Word[]; upto?: string; from?: string; to?: string; at?: string;
};
type Row = { d: string; v: number; p: number; s: number };
export type PilotProps = {
  audioSrc: string; durationSec: number; isDemo: boolean; chapterTitle: string; shots: Shot[]; series: Row[];
  prices: { d: string; c: number }[]; fall: { fund_fall_pct: number; from: string; to: string; from_label: string; to_label: string };
  spendLabel: string; saveLabel: string; spendPerMonth: number; icon: string; fundValue: number;
  captions: { text: string; start: number; end: number }[];
};

type SP = { s: Shot; t: number; cue: (k: string) => number; p: PilotProps; dur: number };

const LEAD = 0.25; // the picture changes a little before the voice starts the new shot
const TRANS = 0.4;

// ---------------------------------------------------------------- small helpers
const lerp = (a: number, b: number, k: number) => a + (b - a) * k;
/** Keyframed value: [time, value] pairs, eased in and out between them. */
const key = (t: number, ks: [number, number][]) => {
  if (t <= ks[0][0]) return ks[0][1];
  for (let i = 1; i < ks.length; i++) {
    if (t <= ks[i][0]) return lerp(ks[i - 1][1], ks[i][1], easeIO((t - ks[i - 1][0]) / (ks[i][0] - ks[i - 1][0])));
  }
  return ks[ks.length - 1][1];
};
/** Camera: look at (x, y) with zoom z; `shake` adds a decaying jolt after the time it is given. */
const Cam: React.FC<{ x: number; y: number; z: number; t: number; shakeAt?: number[]; children: React.ReactNode }> = (
  { x, y, z, t, shakeAt = [], children }) => {
  let sx = 0, sy = 0;
  for (const at of shakeAt) {
    const k = t - at;
    if (k > 0 && k < 0.5) {
      const a = 14 * (1 - k / 0.5);
      sx += Math.sin(k * 90) * a;
      sy += Math.cos(k * 77) * a;
    }
  }
  return <g transform={`translate(${LW / 2 + sx}, ${LH / 2 + sy}) scale(${z}) translate(${-x}, ${-y})`}>{children}</g>;
};
const Paper: React.FC<{ color: string }> = ({ color }) => (
  <g>
    <rect x={-400} y={-400} width={LW + 800} height={LH + 800} fill={color} />
    <rect x={-400} y={-400} width={LW + 800} height={LH + 800} filter="url(#grain)" />
  </g>
);
const Rays: React.FC<{ t: number; color: string; cx?: number; cy?: number }> = ({ t, color, cx = LW / 2, cy = LH / 2 }) => (
  <g>
    <Paper color={color} />
    <g transform={`translate(${cx}, ${cy}) rotate(${t * 6})`}>
      {Array.from({ length: 22 }, (_, i) => (
        <path key={i} d="M 0 0 L -170 -1900 L 170 -1900 Z" transform={`rotate(${(i * 360) / 22})`} fill="#fff" opacity={0.13} />
      ))}
    </g>
  </g>
);
/** A twin standing at (x, y): smooth pose changes from `from` to `action` starting at `at`. */
const Twin: React.FC<{ name: string; x: number; y: number; s?: number; t: number; age: number; action: Action; from?: Action; at?: number;
  facing?: number; cup?: string; squashAt?: number }> = ({ name, x, y, s = 1, t, age, action, from, at = -9, facing = 1, cup, squashAt }) => {
  const k = from ? clamp((t - at) / 0.25) : 1;
  // a little squash and stretch when the pose changes (anticipation, then overshoot)
  const q = squashAt ?? (from ? at : -9);
  const d = t - q;
  const sq = d > 0 && d < 0.4 ? Math.sin((d / 0.4) * Math.PI) * 0.06 * (1 - d / 0.4) : 0;
  return (
    <g transform={`translate(${x}, ${y}) scale(${s * (1 - sq)}, ${s * (1 + sq)})`}>
      <Character name={name} action={action} from={from} blend={k} age={age} t={t + (name === "Sam" ? 1.3 : 0)} facing={facing} cup={cup} />
    </g>
  );
};
const Counter: React.FC<{ x: number; y: number; size: number; value: number; color: string; anchor?: "middle" | "start" | "end"; s?: number }> = (
  { x, y, size, value, color, anchor = "middle", s = 1 }) => (
  <g transform={`translate(${x}, ${y}) scale(${s})`}>
    <InkText x={0} y={0} size={size} fill={color} anchor={anchor} stroke={size / 7}>{usd(value)}</InkText>
  </g>
);
/** Rolls 0 -> value over `dur` seconds from `at`. */
const roll = (t: number, at: number, dur: number, value: number, from = 0) => from + (value - from) * ease((t - at) / dur);

const Sticker: React.FC<{ x: number; y: number; text: string; t: number; at: number; fill?: string; color?: string; size?: number; rot?: number }> = (
  { x, y, text, t, at, fill = C.white, color = C.ink, size = 56, rot = -6 }) => {
  const s = pop(t, at, 0.3);
  if (s <= 0) return null;
  const w = text.length * size * 0.56 + size * 1.2, h = size * 1.6;
  return (
    <g transform={`translate(${x}, ${y}) rotate(${rot}) scale(${s})`}>
      <rect x={-w / 2 + 8} y={-h / 2 + 10} width={w} height={h} rx={h * 0.3} fill={C.ink} opacity={0.35} />
      <rect x={-w / 2} y={-h / 2} width={w} height={h} rx={h * 0.3} fill={fill} stroke={C.ink} strokeWidth={6} />
      <text y={size * 0.35} fontSize={size} fontFamily={display} textAnchor="middle" fill={color}>{text}</text>
    </g>
  );
};

/** A glass jar with the fund in it: level 0..1, label, optional value on the label. */
const Jar: React.FC<{ x: number; y: number; s?: number; level: number; value?: number; t: number; tint?: string; tilt?: number }> = (
  { x, y, s = 1, level, value, t, tint = C.green, tilt = 0 }) => {
  const w = 300, h = 380;
  const top = -h + (h - 40) * (1 - clamp(level));
  const id = `jar${Math.round(x)}${Math.round(y)}`;
  return (
    <g transform={`translate(${x}, ${y}) rotate(${tilt}) scale(${s})`}>
      <defs><clipPath id={id}><path d={`M ${-w / 2 + 16} ${-h + 40} L ${w / 2 - 16} ${-h + 40} Q ${w / 2} ${-h + 60} ${w / 2} ${-h + 110} L ${w / 2} -30 Q ${w / 2} 0 ${w / 2 - 30} 0 L ${-w / 2 + 30} 0 Q ${-w / 2} 0 ${-w / 2} -30 L ${-w / 2} ${-h + 110} Q ${-w / 2} ${-h + 60} ${-w / 2 + 16} ${-h + 40} Z`} /></clipPath></defs>
      <ellipse cx={0} cy={8} rx={w * 0.6} ry={20} fill={C.ink} opacity={0.18} />
      <g clipPath={`url(#${id})`}>
        <rect x={-w} y={-h} width={w * 2} height={h} fill={C.white} opacity={0.55} />
        <path d={`M ${-w} ${top + Math.sin(t * 3) * 6} Q 0 ${top - 14} ${w} ${top + Math.cos(t * 3) * 6} L ${w} 10 L ${-w} 10 Z`} fill={tint} />
        {Array.from({ length: 14 }, (_, i) => {
          const cy = -20 - (i % 7) * 46, cx = -110 + Math.floor(i / 7) * 120 + (i % 2) * 50;
          return cy > top + 20 ? <ellipse key={i} cx={cx} cy={cy} rx={34} ry={12} fill={C.mustard} stroke={C.ink} strokeWidth={4} /> : null;
        })}
        <path d={`M ${-w / 2 + 40} ${-h + 120} L ${-w / 2 + 40} -60`} stroke="#fff" strokeWidth={16} strokeLinecap="round" opacity={0.55} />
      </g>
      <path d={`M ${-w / 2 + 16} ${-h + 40} L ${w / 2 - 16} ${-h + 40} Q ${w / 2} ${-h + 60} ${w / 2} ${-h + 110} L ${w / 2} -30 Q ${w / 2} 0 ${w / 2 - 30} 0 L ${-w / 2 + 30} 0 Q ${-w / 2} 0 ${-w / 2} -30 L ${-w / 2} ${-h + 110} Q ${-w / 2} ${-h + 60} ${-w / 2 + 16} ${-h + 40} Z`}
        fill="none" stroke={C.ink} strokeWidth={8} strokeLinejoin="round" />
      <rect x={-w / 2 + 6} y={-h + 4} width={w - 12} height={44} rx={12} fill={C.navy} stroke={C.ink} strokeWidth={7} />
      <g transform={`translate(0, ${-h * 0.5}) rotate(-3)`}>
        <rect x={-130} y={-50} width={260} height={value !== undefined ? 112 : 70} rx={14} fill={C.white} stroke={C.ink} strokeWidth={6} />
        <text y={-6} fontSize={30} fontFamily={display} textAnchor="middle" fill={C.green}>S&amp;P 500 FUND</text>
        {value !== undefined ? <text y={46} fontSize={50} fontFamily={display} textAnchor="middle" fill={C.ink}>{usd(value)}</text> : null}
      </g>
    </g>
  );
};

/** An arrow sign on a post (the fork at the gate). */
const ArrowSign: React.FC<{ x: number; y: number; dir: 1 | -1; text: string; fill: string; wob: number; glow: number }> = ({ x, y, dir, text, fill, wob, glow }) => {
  const w = 470, h = 110;
  const pts = dir === -1
    ? `${-w / 2},0 ${-w / 2 + 60},${-h / 2} ${w / 2},${-h / 2} ${w / 2},${h / 2} ${-w / 2 + 60},${h / 2}`
    : `${w / 2},0 ${w / 2 - 60},${-h / 2} ${-w / 2},${-h / 2} ${-w / 2},${h / 2} ${w / 2 - 60},${h / 2}`;
  return (
    <g transform={`translate(${x + dir * (w / 2 - 20)}, ${y}) rotate(${wob}, ${-dir * (w / 2 - 20)}, 0) scale(${1 + glow * 0.08})`}>
      {glow > 0 ? <polygon points={pts} fill={C.mustard} opacity={0.5 * glow} transform="scale(1.12)" /> : null}
      <polygon points={pts} fill={C.ink} opacity={0.3} transform="translate(8, 10)" />
      <polygon points={pts} fill={fill} stroke={C.ink} strokeWidth={8} strokeLinejoin="round" />
      <text x={dir * 20} y={22} fontSize={62} fontFamily={display} textAnchor="middle" fill={C.white} stroke={C.ink} strokeWidth={6} paintOrder="stroke">{text}</text>
    </g>
  );
};
const wobAt = (t: number, at: number) => (t > at ? Math.sin((t - at) * 14) * 12 * Math.exp(-(t - at) * 3) : 0);

/** The gate: a wall with a big window (a plane going by), floor tiles. */
const Gate: React.FC<{ t: number }> = ({ t }) => (
  <g>
    <Paper color={C.sky} />
    <rect x={-400} y={130} width={LW + 800} height={520} fill={mix(C.sky, C.white, 0.5)} stroke={C.ink} strokeWidth={8} />
    {Array.from({ length: 8 }, (_, i) => <line key={i} x1={-400 + i * 340} x2={-400 + i * 340} y1={130} y2={650} stroke={C.ink} strokeWidth={8} />)}
    <rect x={-400} y={520} width={LW + 800} height={130} fill={C.paperShade} opacity={0.5} />
    <g transform={`translate(${-300 + ((t * 120) % 2600)}, ${330 - t * 6})`}><Obj kind="plane" size={260} t={t} /></g>
    <rect x={-400} y={650} width={LW + 800} height={800} fill={mix(C.paperDark, C.sky, 0.2)} />
    {Array.from({ length: 16 }, (_, i) => <line key={i} x1={LW / 2 + (i - 8) * 120} y1={650} x2={LW / 2 + (i - 8) * 420} y2={1400} stroke={C.ink} strokeWidth={3} opacity={0.15} />)}
    {[760, 900, 1080].map((y) => <line key={y} x1={-400} x2={LW + 400} y1={y} y2={y} stroke={C.ink} strokeWidth={3} opacity={0.15} />)}
    <line x1={-400} x2={LW + 400} y1={650} y2={650} stroke={C.ink} strokeWidth={8} />
  </g>
);

/** A place from Places.tsx (drawn 1080x1920) blown up to fill the wide frame; floor at `floorY`. */
const WidePlace: React.FC<{ kind: string; t: number; s?: number; floorY?: number; cx?: number }> = ({ kind, t, s = 1.8, floorY = 1250, cx = LW / 2 }) => (
  <g transform={`translate(${cx - 540 * s}, ${floorY - 1250 * s}) scale(${s})`}><Place kind={kind} t={t} /></g>
);

// ---------------------------------------------------------------- shots
const Fork: React.FC<SP> = ({ t, cue, s }) => {
  const L = cue("left"), R = cue("right");
  const x = key(t, [[0, 960], [1.6, 960], [L - 0.2, 960], [L + 0.6, 800], [R - 0.2, 800], [R + 0.6, 1120]]);
  const z = key(t, [[0, 1.9], [0.6, 1.9], [2.6, 1.05], [L, 1.05], [L + 0.6, 1.15], [R + 0.6, 1.15]]);
  const y = key(t, [[0, 520], [0.6, 520], [2.6, 560]]);
  const maxX = t < L + 0.15 ? 740 : 740 - Math.pow(Math.max(0, t - L - 0.15), 1.25) * 640;
  const samX = t < R + 0.15 ? 1180 : 1180 + Math.pow(Math.max(0, t - R - 0.15), 1.25) * 640;
  const same = ["gate,", "flight,", "face."].map((w) => s.words.find((x) => x.text.toLowerCase() === w)?.start ?? 99);
  return (
    <Cam x={x} y={y} z={z} t={t}>
      <Gate t={t} />
      <rect x={950} y={250} width={22} height={600} fill="#8A6A48" stroke={C.ink} strokeWidth={6} />
      <ArrowSign x={950} y={300} dir={-1} text="BUSINESS" fill={C.red} wob={wobAt(t, L)} glow={t > L ? clamp(1 - (t - L) / 1.5) : 0} />
      <ArrowSign x={972} y={410} dir={1} text="ECONOMY" fill={C.teal} wob={wobAt(t, R)} glow={t > R ? clamp(1 - (t - R) / 1.5) : 0} />
      <Twin name="Max" x={maxX} y={930} s={0.85} t={t} age={s.age} action={t > L ? "walk" : "idle"} from={t > L ? "idle" : undefined} at={L} facing={t > L + 0.1 ? -1 : 1} />
      <Twin name="Sam" x={samX} y={930} s={0.85} t={t} age={s.age} action={t > R ? "walk" : "idle"} from={t > R ? "idle" : undefined} at={R} facing={t > R + 0.1 ? 1 : -1} />
      {same.map((at, i) => (
        <Sticker key={i} x={640 + i * 320} y={150 + (i % 2) * 40} text={["SAME GATE", "SAME FLIGHT", "SAME FACE"][i]} t={t} at={at}
          size={40} rot={[-6, 4, -3][i]} fill={C.mustard} />
      )).filter((_, i) => t < L - 0.2 || i < 0)}
    </Cam>
  );
};

const BigNumber: React.FC<SP> = ({ t, cue, s, p }) => {
  const N = cue("number"), M = cue("memories");
  const v = t < N ? 0 : roll(t, N, 1.4, p.fundValue);
  const z = key(t, [[0, 1], [N, 1.08], [N + 1.4, 1.12], [M, 1.0]]);
  const numY = key(t, [[0, 560], [M - 0.1, 560], [M + 0.4, 500]]);
  const numX = key(t, [[0, 900], [M - 0.1, 900], [M + 0.4, 1060]]);
  const landed = t > N + 1.4;
  return (
    <Cam x={960} y={540} z={z} t={t} shakeAt={[N + 1.4]}>
      <Rays t={t} color={C.green} cy={numY} />
      <Sticker x={960} y={190} text="20 YEARS LATER" t={t} at={0.1} size={64} fill={C.white} rot={-3} />
      <g transform={`translate(${numX}, ${numY}) scale(${landed ? 1 + 0.12 * Math.max(0, 1 - (t - N - 1.4) / 0.3) : 1})`}>
        <rect x={-470} y={-130} width={940} height={210} rx={36} fill={C.ink} opacity={0.3} transform="translate(10, 14)" />
        <rect x={-470} y={-130} width={940} height={210} rx={36} fill={C.white} stroke={C.ink} strokeWidth={8} />
        <text y={-70} fontSize={40} fontFamily={body} fontWeight={800} textAnchor="middle" fill={C.inkSoft}>one twin's fund, at 45</text>
        <text y={52} fontSize={130} fontFamily={display} textAnchor="middle" fill={C.green}>{t < N ? "$ ? ? ?" : usd(v)}</text>
      </g>
      {t > N ? <Twin name="Sam" x={1700} y={LH + 40 - 360 * pop(t, N, 0.45)} s={0.95} t={t} age={s.age} action={landed ? "cheer" : "idle"} from={landed ? "idle" : undefined} at={N + 1.4} /> : null}
      {t > M - 0.2 ? (
        <g>
          <Twin name="Max" x={lerp(-300, 380, ease((t - M + 0.2) / 0.5))} y={1000} s={0.9} t={t} age={s.age} action="relax" />
          <g transform={`translate(330, 260) scale(${pop(t, M + 0.3, 0.4) * 0.85})`}>
            {[[-110, 190, 16], [-70, 130, 24]].map(([x, y, r], i) => <circle key={i} cx={x} cy={y} r={r} fill={C.white} stroke={C.ink} strokeWidth={5} />)}
            <ellipse cx={60} cy={0} rx={190} ry={120} fill={C.white} stroke={C.ink} strokeWidth={7} />
            <g transform="translate(10, 0) rotate(-12)"><Obj kind="plane" size={170} t={t} /></g>
            <text x={130} y={50} fontSize={90} fontFamily={display} fill={C.red}>♥</text>
          </g>
        </g>
      ) : null}
    </Cam>
  );
};

const Title: React.FC<SP> = ({ t, cue, s }) => {
  const R = cue("rewind"), S = cue("stamp");
  const age = t < R ? 1 : 1 - ease((t - R) / Math.max(0.6, S - R - 0.1));
  const rewinding = t > R && t < S;
  const lines = rewinding ? Array.from({ length: 6 }, (_, i) => (
    <rect key={i} x={0} y={((t * 1400 + i * 190) % 1200) - 60} width={LW} height={14} fill="#fff" opacity={0.25} />
  )) : null;
  return (
    <Cam x={960} y={540} z={key(t, [[0, 1.12], [S, 1.0]])} t={t} shakeAt={[S]}>
      <Rays t={rewinding ? t * 6 : t} color={t < S ? C.navy : C.red} />
      {lines}
      {rewinding ? <InkText x={170} y={150} size={90} fill={C.white}>◀◀</InkText> : null}
      {rewinding ? <InkText x={960} y={170} size={90} fill={C.white}>{Math.round(2026 - 19 * (1 - age))}</InkText> : null}
      <Twin name="Max" x={t > S ? 420 : 800} y={1010} s={0.95} t={t} age={age} action={t > S ? "cheer" : "idle"} from={t > S ? "idle" : undefined} at={S} />
      <Twin name="Sam" x={t > S ? 1500 : 1120} y={1010} s={0.95} t={t} age={age} action={t > S ? "cheer" : "idle"} from={t > S ? "idle" : undefined} at={S} facing={-1} />
      {t > S ? (
        <g transform={`translate(960, 470) rotate(-4) scale(${pop(t, S, 0.3) * (1 + Math.max(0, 0.4 - (t - S)) * 0.8)})`}>
          <InkText x={0} y={-10} size={190} fill={C.white} stroke={22}>MONEY</InkText>
          <InkText x={0} y={170} size={190} fill={C.mustard} stroke={22}>TWINS</InkText>
        </g>
      ) : null}
    </Cam>
  );
};

const PriceTag: React.FC<SP> = ({ t, cue, s }) => {
  const S = cue("say"), T = cue("tag"), H = cue("happy");
  const drop = ease((t - T + 0.25) / 0.35);
  const swing = t > T ? Math.sin((t - T) * 6) * 14 * Math.exp(-(t - T) * 1.4) : 0;
  const z = key(t, [[0, 1.05], [T - 0.2, 1.05], [T + 0.3, 1.25], [H - 0.3, 1.25], [H + 0.3, 1.0]]);
  const x = key(t, [[0, 960], [T - 0.2, 960], [T + 0.3, 1150], [H - 0.3, 1150], [H + 0.3, 960]]);
  return (
    <Cam x={x} y={key(t, [[0, 540], [T + 0.3, 480], [H + 0.3, 540]])} z={z} t={t} shakeAt={[T + 0.1]}>
      <WidePlace kind="beach" t={t} s={1.5} floorY={1180} />
      <rect x={-1000} y={-1000} width={4000} height={3000} fill={C.paper} opacity={0.25} />
      <Twin name="Max" x={560} y={1000} t={t} age={s.age} action={t > H ? "cheer" : "relax"} from={t > H ? "relax" : undefined} at={H} />
      {t > H ? Array.from({ length: 7 }, (_, i) => {
        const k = clamp((t - H - i * 0.08) / 1.2);
        return k > 0 && k < 1 ? <text key={i} x={560 + Math.cos(i * 0.9 - 2) * 260 * k} y={500 - Math.sin(i * 0.9) * 140 * k - 120 * k} fontSize={70}
          fontFamily={display} fill={i % 2 ? C.red : C.mustard} stroke={C.ink} strokeWidth={4} paintOrder="stroke" opacity={1 - k}>{i % 2 ? "♥" : "★"}</text> : null;
      }) : null}
      <Sticker x={1500} y={170} text="let's say..." t={t} at={S} size={46} rot={5} />
      {t > T - 0.25 ? (
        <g transform={`translate(1220, ${lerp(-500, 80, drop)}) rotate(${swing})`}>
          <line x1={0} y1={-600} x2={0} y2={60} stroke={C.ink} strokeWidth={6} />
          <g transform="translate(0, 60)">
            <path d="M -60 0 L 60 0 L 230 90 L 230 470 L -230 470 L -230 90 Z" fill={C.ink} opacity={0.3} transform="translate(10, 14)" />
            <path d="M -60 0 L 60 0 L 230 90 L 230 470 L -230 470 L -230 90 Z" fill={C.red} stroke={C.ink} strokeWidth={9} strokeLinejoin="round" />
            <circle cx={0} cy={60} r={24} fill={C.paper} stroke={C.ink} strokeWidth={7} />
            <text y={250} fontSize={150} fontFamily={display} textAnchor="middle" fill={C.white} stroke={C.ink} strokeWidth={10} paintOrder="stroke">$250</text>
            <text y={330} fontSize={44} fontFamily={body} fontWeight={800} textAnchor="middle" fill={C.white}>a month extra</text>
            <text y={410} fontSize={36} fontFamily={body} fontWeight={800} textAnchor="middle" fill={C.white} opacity={0.85}>(assumed)</text>
          </g>
        </g>
      ) : null}
    </Cam>
  );
};

const JarShot: React.FC<SP> = ({ t, cue, s, p, dur }) => {
  const K = cue("coin"), E = cue("every");
  // month k (0 = January 2007) drops at drops[k]
  const drops = [K, ...Array.from({ length: 11 }, (_, i) => E + 0.3 + (i * (dur - E - 0.9)) / 11)];
  const n = drops.filter((d) => t > d + 0.5).length;
  const row = n ? p.series[n - 1] : { v: 0, p: 0 };
  const month = Math.max(0, Math.min(11, drops.filter((d) => t > d).length - 1));
  const MONTHS = ["JAN", "FEB", "MAR", "APR", "MAY", "JUN", "JUL", "AUG", "SEP", "OCT", "NOV", "DEC"];
  return (
    <Cam x={960} y={key(t, [[0, 560], [dur, 520]])} z={key(t, [[0, 1.0], [dur, 1.1]])} t={t}>
      <Paper color={mix(C.green, C.paper, 0.75)} />
      {Array.from({ length: 20 }, (_, i) => <line key={i} x1={-500} x2={LW + 500} y1={i * 60} y2={i * 60} stroke={C.green} strokeWidth={2} opacity={0.15} />)}
      <rect x={-500} y={900} width={LW + 1000} height={400} fill={mix(C.green, C.paper, 0.55)} stroke={C.ink} strokeWidth={6} />
      <Jar x={860} y={930} s={1.25} level={(row.v / (12 * 250 * 1.25))} value={row.v} t={t} />
      <Twin name="Sam" x={1440} y={960} t={t} age={s.age} action="count" facing={-1} />
      {drops.map((d, i) => {
        const k = (t - d) / 0.5;
        if (k < 0 || k > 1.05) return null;
        const x = lerp(1340, 860, k), y = 520 - Math.sin(k * Math.PI) * 260 + k * 200;
        return <g key={i} transform={`translate(${x}, ${y}) rotate(${k * 540})`}><ellipse rx={44} ry={44} fill={C.mustard} stroke={C.ink} strokeWidth={6} />
          <text y={18} fontSize={50} fontFamily={display} textAnchor="middle" fill={C.ink}>$</text></g>;
      })}
      {t > K ? (
        <g transform={`translate(330, 300) rotate(-4) scale(${pop(t, K, 0.3)})`}>
          <rect x={-170} y={-150} width={340} height={300} rx={20} fill={C.ink} opacity={0.3} transform="translate(8, 10)" />
          <rect x={-170} y={-150} width={340} height={300} rx={20} fill={C.white} stroke={C.ink} strokeWidth={7} />
          <rect x={-170} y={-150} width={340} height={90} rx={20} fill={C.red} stroke={C.ink} strokeWidth={7} />
          <text y={-88} fontSize={56} fontFamily={display} textAnchor="middle" fill={C.white}>2007</text>
          <g transform={`translate(0, ${(drops[month] && t - drops[month] < 0.2) ? -20 * (1 - (t - drops[month]) / 0.2) : 0})`}>
            <text y={70} fontSize={120} fontFamily={display} textAnchor="middle" fill={C.ink}>{MONTHS[month]}</text>
          </g>
        </g>
      ) : null}
      <Sticker x={330} y={560} text={`+$250`} t={t} at={K + 0.45} size={54} fill={C.green} color={C.white} rot={4} />
    </Cam>
  );
};

const Race: React.FC<SP> = ({ t, cue, s, p, dur }) => {
  const S = cue("spent"), I = cue("putin"), F = cue("fund");
  const n = Math.min(12, Math.floor(clamp((t - S + 0.6) / 0.9) * 12));
  const dec = p.series[11];
  return (
    <Cam x={960} y={540} z={key(t, [[0, 1.04], [dur, 1.0]])} t={t} shakeAt={[F + 1.0]}>
      <Paper color={mix(C.red, C.paper, 0.8)} />
      <rect x={960} y={-500} width={1500} height={2200} fill={mix(C.green, C.paper, 0.78)} />
      <rect x={960} y={-500} width={1500} height={2200} filter="url(#grain)" />
      <line x1={960} x2={960} y1={-100} y2={1200} stroke={C.ink} strokeWidth={10} />
      <Sticker x={960} y={90} text="DECEMBER 2007" t={t} at={0} size={48} fill={C.white} rot={0} />
      <InkText x={480} y={220} size={60} fill={C.blue}>MAX SPENT</InkText>
      <InkText x={1440} y={220} size={60} fill={C.mustard}>SAM'S FUND</InkText>
      {Array.from({ length: 12 }, (_, i) => {
        const at = S - 0.6 + (i * 0.9) / 12;
        const k = pop(t, at, 0.25);
        return k > 0 ? <g key={i} transform={`translate(${255 + (i % 4) * 150}, ${700 - Math.floor(i / 4) * 140}) scale(${k}) rotate(${(i % 3 - 1) * 8})`}>
          <Obj kind="ticket" size={175} t={t} /></g> : null;
      })}
      <Counter x={480} y={890} size={110} value={roll(t, S - 0.6, 0.9, n ? p.series[n - 1].s : 0)} color={C.red} />
      <Twin name="Max" x={820} y={1090} s={0.7} t={t} age={s.age} action="cheer" />
      <Jar x={1400} y={790} s={1.3} level={t > F ? 0.55 + 0.1 * ease((t - F) / 1) : 0.55} t={t} />
      {t > I ? <Sticker x={1400} y={860} text={`put in ${usd(dec.p)}`} t={t} at={I} size={40} fill={C.white} rot={-2} /> : null}
      <Counter x={1440} y={330 + 0} size={0} value={0} color={C.green} />
      {t > F - 0.1 ? <Counter x={1400} y={1000} size={110} value={roll(t, F - 0.1, 1.0, dec.v, dec.p)} color={C.green} /> : null}
      <Sticker x={1680} y={420} text={`+${usd(dec.v - dec.p)}`} t={t} at={F + 1.0} size={52} fill={C.green} color={C.white} rot={8} />
      <Twin name="Sam" x={1790} y={1090} s={0.7} t={t} age={s.age} action="count" facing={-1} />
    </Cam>
  );
};

const React_: React.FC<SP> = ({ t, cue, s }) => {
  const W_ = cue("win"), S = cue("sam"), P = cue("pour");
  const onSam = t > S - 0.1;
  return onSam ? (
    <Cam x={960} y={key(t, [[S, 470], [P + 1, 450]])} z={key(t, [[S, 1.0], [P + 1, 1.08]])} t={t}>
      <WidePlace kind="apartment" t={t} />
      <Twin name="Sam" x={960} y={1250} s={1.8} t={t} age={s.age} action={t > P ? "shrug" : "idle"} from={t > P ? "idle" : undefined} at={P} />
      <Jar x={1420} y={1060} s={0.9} level={0.6} t={t} tilt={t > P ? -14 * ease((t - P) / 0.3) : 0} />
      {t > P + 0.3 ? <g transform={`translate(1560, 560) scale(${pop(t, P + 0.3)})`}>
        <ellipse rx={120} ry={80} fill={C.white} stroke={C.ink} strokeWidth={7} />
        <text y={20} fontSize={90} fontFamily={display} textAnchor="middle" fill={C.ink}>...</text></g> : null}
    </Cam>
  ) : (
    <Cam x={960} y={key(t, [[0, 470], [W_, 440]])} z={key(t, [[0, 1.0], [W_, 1.1]])} t={t} shakeAt={[W_]}>
      <WidePlace kind="beach" t={t} />
      <Twin name="Max" x={960} y={1250} s={1.8} t={t} age={s.age} action={t > W_ + 0.6 ? "sip" : t > W_ ? "cheer" : "relax"} from={t > W_ + 0.6 ? "cheer" : t > W_ ? "relax" : undefined} at={t > W_ + 0.6 ? W_ + 0.6 : W_} cup="party" />
      <g transform={`translate(1420, 330) rotate(12) scale(${pop(t, W_, 0.3)})`}>
        {Array.from({ length: 12 }, (_, i) => <path key={i} d="M 0 0 L -26 -150 L 26 -150 Z" transform={`rotate(${i * 30})`} fill={C.mustard} stroke={C.ink} strokeWidth={5} />)}
        <circle r={115} fill={C.mustard} stroke={C.ink} strokeWidth={7} />
        <InkText x={0} y={30} size={90} fill={C.white}>WIN!</InkText>
      </g>
    </Cam>
  );
};

const Chart: React.FC<SP> = ({ t, cue, p, dur }) => {
  const F = cue("fall"), TOP = cue("top"), BOT = cue("bottom"), D = cue("drop");
  const pr = p.prices;
  const X0 = 180, X1 = 1740, Y0 = 860, Y1 = 170;
  const cmax = Math.max(...pr.map((r) => r.c)) * 1.08, cmin = Math.min(...pr.map((r) => r.c)) * 0.75;
  const X = (i: number) => X0 + ((X1 - X0) * i) / (pr.length - 1);
  const Y = (c: number) => Y0 - ((Y0 - Y1) * (c - cmin)) / (cmax - cmin);
  const iTop = pr.reduce((b, r, i) => (r.d <= p.fall.to && r.c > pr[b].c ? i : b), 0);
  const iBot = pr.reduce((b, r, i) => (r.d >= pr[iTop].d && r.d <= p.fall.to && r.c < pr[b].c ? i : b), iTop);
  // how much of the line is drawn: to the top by TOP, down to the bottom by BOT, the rest after
  const drawn = t < TOP ? lerp(0, iTop, ease(t / Math.max(0.5, TOP))) : t < BOT ? lerp(iTop, iBot, easeIO((t - TOP) / Math.max(0.4, BOT - TOP))) : lerp(iBot, pr.length - 1, ease((t - BOT) / 1.2));
  const n = Math.max(1, Math.floor(drawn));
  const path = pr.slice(0, n + 1).map((r, i) => `${i ? "L" : "M"} ${X(i).toFixed(1)} ${Y(r.c).toFixed(1)}`).join(" ");
  const head = { x: X(n), y: Y(pr[n].c) };
  const zoomed = t < D - 0.2;
  const z = zoomed ? key(t, [[0, 1.0], [0.6, 1.0], [1.4, 1.3]]) : key(t, [[D - 0.2, 1.3], [D + 0.5, 1.0]]);
  const cx = zoomed ? clamp(head.x, 600, 1320) : key(t, [[D - 0.2, clamp(head.x, 600, 1320)], [D + 0.5, 960]]);
  const cy = zoomed ? clamp(head.y + 60, 340, 740) : key(t, [[D - 0.2, clamp(head.y + 60, 340, 740)], [D + 0.5, 540]]);
  const years = ["2007", "2008", "2009"].map((y) => ({ y, i: pr.findIndex((r) => r.d.startsWith(y)) }));
  return (
    <Cam x={cx} y={cy} z={z} t={t} shakeAt={[D]}>
      <Paper color={C.paper} />
      {Array.from({ length: 30 }, (_, i) => <line key={i} x1={-800} x2={LW + 800} y1={-200 + i * 56} y2={-200 + i * 56} stroke={C.paperShade} strokeWidth={2} opacity={0.55} />)}
      <line x1={X0} x2={X1} y1={Y0} y2={Y0} stroke={C.ink} strokeWidth={6} />
      {years.map(({ y, i }) => <g key={y}><line x1={X(i)} x2={X(i)} y1={Y0} y2={Y0 + 20} stroke={C.ink} strokeWidth={5} />
        <text x={X(i)} y={Y0 + 70} fontSize={44} fontFamily={display} textAnchor="middle" fill={C.ink}>{y}</text></g>)}
      <InkText x={X1} y={150} size={50} anchor="end" fill={C.green}>THE FUND'S PRICE</InkText>
      {drawn > iTop ? <path d={`M ${X(iTop)} ${Y0} ${pr.slice(iTop, Math.min(n, iBot) + 1).map((r, k) => `L ${X(iTop + k)} ${Y(r.c)}`).join(" ")} L ${X(Math.min(n, iBot))} ${Y0} Z`}
        fill={C.red} opacity={0.18} /> : null}
      <path d={path} fill="none" stroke={C.ink} strokeWidth={14} strokeLinejoin="round" strokeLinecap="round" />
      <path d={path} fill="none" stroke={n > iTop ? C.red : C.green} strokeWidth={8} strokeLinejoin="round" strokeLinecap="round" />
      <circle cx={head.x} cy={head.y} r={16} fill={C.mustard} stroke={C.ink} strokeWidth={6} />
      {t > TOP ? <g transform={`translate(${X(iTop)}, ${Y(pr[iTop].c) - 50}) scale(${pop(t, TOP)})`}>
        <Sticker x={0} y={-30} text={`TOP · ${p.fall.from_label.toUpperCase()}`} t={t} at={TOP} size={34} fill={C.white} rot={-4} /></g> : null}
      {t > BOT ? <Sticker x={X(iBot) + 40} y={Y(pr[iBot].c) + 80} text={`BOTTOM · ${p.fall.to_label.toUpperCase()}`} t={t} at={BOT} size={34} fill={C.white} rot={3} /> : null}
      {t > D - 0.1 ? (
        <g>
          <path d={`M ${X(iTop) + 30} ${Y(pr[iTop].c) + 30} Q ${(X(iTop) + X(iBot)) / 2 + 160} ${(Y(pr[iTop].c) + Y(pr[iBot].c)) / 2 - 40} ${X(iBot) - 10} ${Y(pr[iBot].c) - 40}`}
            fill="none" stroke={C.red} strokeWidth={14} strokeLinecap="round" strokeDasharray="1600" strokeDashoffset={1600 * (1 - ease((t - D + 0.1) / 0.4))} />
          <g transform={`translate(${(X(iTop) + X(iBot)) / 2 + 300}, ${(Y(pr[iTop].c) + Y(pr[iBot].c)) / 2}) rotate(-8) scale(${pop(t, D + 0.15, 0.35)})`}>
            <InkText x={0} y={40} size={170} fill={C.red} stroke={20}>−{p.fall.fund_fall_pct}%</InkText>
          </g>
        </g>
      ) : null}
      {t > F && t < TOP + 1 ? <Sticker x={head.x + 150} y={head.y - 130} text="uh-oh" t={t} at={F} size={44} fill={C.mustard} rot={6} /> : null}
    </Cam>
  );
};

const Mirror: React.FC<SP> = ({ t, cue, s, dur }) => {
  const M = cue("max"), S = cue("sam"), F = cue("face");
  const split = t < S - 0.15 ? 0 : ease((t - S + 0.15) / 0.4); // 0 = Max alone, 1 = halves
  const shocked = t > F;
  const punch = shocked ? 1 + 0.07 * Math.max(0, 1 - (t - F) / 0.35) : 1;
  const edge = lerp(LW + 200, LW / 2, split);
  const Panel: React.FC<{ name: string; place: string; cx: number }> = ({ name, place, cx }) => (
    <g>
      <WidePlace kind={place} t={t} s={1.5} floorY={1150} cx={cx} />
      <Twin name={name} x={cx} y={1180} s={1.45} t={t} age={s.age} action={shocked ? "shock" : "phone"} from={shocked ? "phone" : undefined} at={F} facing={name === "Max" ? 1 : -1} />
      <g transform={`translate(${cx + (name === "Max" ? 260 : -260)}, 260) rotate(${name === "Max" ? 5 : -5}) scale(${pop(t, name === "Max" ? M + 0.4 : S + 0.4)})`}>
        <rect x={-190} y={-60} width={380} height={120} rx={16} fill={C.white} stroke={C.ink} strokeWidth={6} />
        <text y={-12} fontSize={28} fontFamily={body} fontWeight={800} textAnchor="middle" fill={C.inkSoft}>NEWS</text>
        <text y={34} fontSize={44} fontFamily={display} textAnchor="middle" fill={C.red}>FUNDS TUMBLE</text>
      </g>
      {shocked ? <InkText x={cx + (name === "Max" ? -150 : 150)} y={330} size={150} fill={C.mustard} opacity={pop(t, F, 0.25)}>!</InkText> : null}
    </g>
  );
  return (
    <Cam x={960} y={540} z={punch} t={t} shakeAt={[F]}>
      <defs>
        <clipPath id="mirL"><polygon points={`-400,-400 ${edge + 60},-400 ${edge - 60},1500 -400,1500`} /></clipPath>
        <clipPath id="mirR"><polygon points={`${edge + 60},-400 2400,-400 2400,1500 ${edge - 60},1500`} /></clipPath>
      </defs>
      <g clipPath="url(#mirL)"><g transform={`translate(${-lerp(0, 480, split)}, 0)`}><Panel name="Max" place="beach" cx={960} /></g></g>
      {split > 0 ? <g clipPath="url(#mirR)"><g transform={`translate(${lerp(1400, 480, split)}, 0)`}><Panel name="Sam" place="office" cx={960} /></g></g> : null}
      {split > 0 ? <line x1={edge + 60} y1={-400} x2={edge - 60} y2={1500} stroke={C.ink} strokeWidth={12} /> : null}
      {shocked ? <Sticker x={960} y={130} text="SAME FACE" t={t} at={F + 0.2} size={56} fill={C.mustard} rot={-3} /> : null}
    </Cam>
  );
};

const Cliff: React.FC<SP> = ({ t, cue, s, p, dur }) => {
  const P = cue("putin"), SH = cue("shows"), K = cue("coin"), D = cue("down");
  const row = p.series.find((r) => r.d.startsWith(s.at ?? "")) ?? p.series[25];
  const end = s.end - s.start;
  const z = key(t, [[0, 1.0], [K, 1.04], [D, 1.12], [end, 1.15]]);
  return (
    <Cam x={key(t, [[0, 960], [K, 960], [D, 900]])} y={key(t, [[0, 540], [D, 520]])} z={z} t={t}>
      <WidePlace kind="office" t={t} />
      <rect x={-1000} y={-1000} width={4000} height={3000} fill={C.navy} opacity={clamp((t - D) / 1.5) * 0.25} />
      <Twin name="Sam" x={1280} y={1250} s={1.7} t={t} age={s.age} action={t > K ? "worry" : "count"} from={t > K ? "count" : undefined} at={K} facing={-1} />
      <Jar x={600} y={1000} s={1.0} level={row.v / (row.p * 1.25)} t={t} tint={mix(C.green, C.red, 0.35)} />
      <Sticker x={420} y={210} text={`put in ${usd(row.p)}`} t={t} at={P} size={46} fill={C.white} rot={-4} />
      <Sticker x={640} y={330} text={`fund ${usd(row.v)}`} t={t} at={SH} size={52} fill={C.red} color={C.white} rot={3} />
      {t > K ? (
        <g transform={`translate(${lerp(1120, 640, ease((t - K) / 0.8))}, ${lerp(640, 420, ease((t - K) / 0.8)) + Math.sin(t * 3) * 10})`}>
          <ellipse rx={54} ry={54} fill={C.mustard} stroke={C.ink} strokeWidth={7} />
          <text y={22} fontSize={60} fontFamily={display} textAnchor="middle" fill={C.ink}>$</text>
          {[0, 1, 2, 3].map((i) => <line key={i} x1={0} y1={-80} x2={0} y2={-110} stroke={C.ink} strokeWidth={6} strokeLinecap="round"
            transform={`rotate(${i * 90 + t * 40})`} opacity={0.6 + 0.4 * Math.sin(t * 6 + i)} />)}
        </g>
      ) : null}
    </Cam>
  );
};

const SHOTS: Record<string, React.FC<SP>> = {
  fork: Fork, bignumber: BigNumber, title: Title, pricetag: PriceTag, jar: JarShot, race: Race, react: React_, chart: Chart,
  mirror: Mirror, cliff: Cliff,
};

// ---------------------------------------------------------------- sound effects, from the cues
type Sfx = { at: number; name: string; vol: number };
const sfxFor = (s: Shot, dur: number): Sfx[] => {
  const c = (k: string) => s.start + (s.cueAt[k] ?? 0) - s.start;
  const a = (k: string, name: string, vol = 0.5, d = 0) => (s.cueAt[k] !== undefined ? [{ at: s.cueAt[k] + d, name, vol }] : []);
  const out: Sfx[] = [];
  if (s.transition === "whip") out.push({ at: s.start - LEAD - 0.1, name: "whoosh", vol: 0.35 });
  if (s.transition === "paper") out.push({ at: s.start - LEAD, name: "whoosh", vol: 0.2 });
  switch (s.type) {
    case "fork": out.push(...a("left", "boing", 0.35), ...a("left", "whoosh", 0.3, 0.15), ...a("right", "boing", 0.35), ...a("right", "whoosh", 0.3, 0.15));
      for (const w of ["gate,", "flight,", "face."]) { const x = s.words.find((y) => y.text.toLowerCase() === w); if (x) out.push({ at: x.start, name: "pop", vol: 0.35 }); }
      break;
    case "bignumber": {
      const n = s.cueAt.number;
      for (let k = 0; k < 18; k++) out.push({ at: n + k * 0.075, name: "tick", vol: 0.25 });
      out.push({ at: n + 1.4, name: "kaching", vol: 0.55 }, ...a("memories", "pop", 0.35, 0.3), { at: s.start + 0.1, name: "stamp", vol: 0.4 });
      break;
    }
    case "title": out.push(...a("rewind", "rewind", 0.45), ...a("stamp", "stamp", 0.7)); break;
    case "pricetag": out.push(...a("say", "pop", 0.35), ...a("tag", "kaching", 0.55, 0.1), ...a("tag", "stamp", 0.4, 0.1), ...a("happy", "pop", 0.3)); break;
    case "jar": {
      const K = s.cueAt.coin, E = s.cueAt.every;
      const drops = [K, ...Array.from({ length: 11 }, (_, i) => E + 0.3 + (i * (s.end - E - 0.9)) / 11)];
      drops.forEach((d, i) => out.push({ at: d + 0.5, name: "clink", vol: i ? 0.25 : 0.45 }));
      break;
    }
    case "race": {
      for (let i = 0; i < 12; i++) out.push({ at: s.cueAt.spent - 0.6 + (i * 0.9) / 12, name: "tick", vol: 0.35 });
      out.push(...a("putin", "pop", 0.3), ...a("fund", "kaching", 0.5, 1.0));
      break;
    }
    case "react": out.push(...a("win", "stamp", 0.5), ...a("sam", "whoosh", 0.2, -0.1), ...a("pour", "pop", 0.3, 0.3)); break;
    case "chart": out.push(...a("fall", "pop", 0.3), ...a("top", "pop", 0.3), ...a("top", "slide", 0.4, 0.2), ...a("drop", "dun", 0.7)); break;
    case "mirror": out.push(...a("face", "dun", 0.6), ...a("sam", "whoosh", 0.3, -0.15)); break;
    case "cliff": out.push(...a("putin", "pop", 0.3), ...a("shows", "slide", 0.3), ...a("coin", "clink", 0.3, 0.8), ...a("down", "dun", 0.45, 0.4)); break;
  }
  void c; void dur;
  return out;
};

// ---------------------------------------------------------------- overlays
const Subtitles: React.FC<{ groups: PilotProps["captions"]; time: number }> = ({ groups, time }) => {
  const g = groups.find((c) => time >= c.start - 0.05 && time < c.end + 0.2);
  if (!g) return null;
  return (
    <div style={{ position: "absolute", left: 240, right: 240, bottom: 38, display: "flex", justifyContent: "center" }}>
      <div style={{ fontFamily: body, fontWeight: 800, fontSize: 36, lineHeight: 1.25, color: C.white, background: "rgba(31,43,37,0.72)",
        borderRadius: 12, padding: "5px 20px", textAlign: "center" }}>{g.text}</div>
    </div>
  );
};

const AgeRuler: React.FC<{ age: number }> = ({ age }) => {
  const X0 = 60, X1 = LW - 60, y = LH - 10;
  const px = X0 + (X1 - X0) * clamp((age - 25) / 20);
  return (
    <g>
      <line x1={X0} x2={X1} y1={y} y2={y} stroke={C.ink} strokeWidth={10} strokeLinecap="round" opacity={0.45} />
      <line x1={X0} x2={px} y1={y} y2={y} stroke={C.green} strokeWidth={6} strokeLinecap="round" />
      <circle cx={px} cy={y} r={8} fill={C.mustard} stroke={C.ink} strokeWidth={3} />
    </g>
  );
};

const ChapterTag: React.FC<{ title: string; k: number }> = ({ title, k }) => (
  <g transform={`translate(${lerp(-700, 40, ease(k))}, 40)`}>
    <rect x={0} y={0} width={title.length * 23 + 150} height={64} rx={14} fill={C.ink} opacity={0.82} />
    <circle cx={34} cy={32} r={20} fill={C.mustard} stroke={C.white} strokeWidth={3} />
    <text x={34} y={42} fontSize={30} fontFamily={display} textAnchor="middle" fill={C.ink}>1</text>
    <text x={70} y={44} fontSize={34} fontFamily={display} fill={C.white}>{title.toUpperCase()}</text>
  </g>
);

const EndCard: React.FC<{ k: number }> = ({ k }) => (
  <g transform={`translate(960, ${lerp(1300, 860, ease(k))}) rotate(-2)`}>
    <rect x={-520} y={-80} width={1040} height={150} rx={26} fill={C.ink} opacity={0.35} transform="translate(10, 12)" />
    <rect x={-520} y={-80} width={1040} height={150} rx={26} fill={C.white} stroke={C.ink} strokeWidth={8} />
    <text y={-20} fontSize={34} fontFamily={body} fontWeight={800} textAnchor="middle" fill={C.inkSoft}>NEXT · CHAPTER 2</text>
    <text y={44} fontSize={64} fontFamily={display} textAnchor="middle" fill={C.red}>RACE AGAINST THE FALL</text>
  </g>
);

// ---------------------------------------------------------------- transitions
const Transition: React.FC<{ kind: string; k: number; children: React.ReactNode; id: string }> = ({ kind, k, children, id }) => {
  if (k >= 1 || kind === "cut") return <g>{children}</g>;
  const e = easeIO(k);
  if (kind === "whip") {
    return (
      <g>
        <defs><filter id={`blur${id}`} x="-20%" y="0" width="140%" height="100%"><feGaussianBlur stdDeviation={`${60 * Math.sin(Math.PI * k)} 0`} /></filter></defs>
        <g transform={`translate(${(1 - e) * LW}, 0)`} filter={`url(#blur${id})`}>{children}</g>
      </g>
    );
  }
  if (kind === "iris") {
    return (
      <g>
        <defs><clipPath id={`iris${id}`}><circle cx={LW / 2} cy={LH / 2} r={e * 1150} /></clipPath></defs>
        <circle cx={LW / 2} cy={LH / 2} r={e * 1150 + 12} fill={C.ink} />
        <g clipPath={`url(#iris${id})`}>{children}</g>
      </g>
    );
  }
  // paper: a new sheet slides up with a slight turn and a shadow
  return (
    <g transform={`translate(0, ${(1 - e) * (LH + 60)}) rotate(${(1 - e) * 4}, ${LW / 2}, ${LH})`}>
      <rect x={-20} y={-30} width={LW + 40} height={LH + 60} fill={C.ink} opacity={0.35} />
      {children}
    </g>
  );
};

export const Pilot: React.FC<PilotProps> = (p) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const time = frame / fps;
  const shots = p.shots;
  const vStart = (i: number) => (i === 0 ? 0 : shots[i].start - LEAD);
  const vEnd = (i: number) => (i === shots.length - 1 ? p.durationSec : vStart(i + 1) + (shots[i + 1].transition === "cut" ? 0 : TRANS));
  const visible = shots.map((_, i) => i).filter((i) => time >= vStart(i) && time < vEnd(i));
  const lastEnd = shots[shots.length - 1].end;
  const afterTitle = shots.findIndex((s) => s.type === "title");
  const titleEnd = afterTitle >= 0 ? vStart(afterTitle + 1) : 0;
  const curAge = 25 + (shots[visible[visible.length - 1] ?? 0]?.age ?? 0) * 20;
  const sfx = shots.flatMap((s) => sfxFor(s, s.end - s.start));
  return (
    <AbsoluteFill style={{ backgroundColor: C.paper }}>
      <Audio src={staticFile(p.audioSrc)} />
      {sfx.map((x, i) => (
        <Sequence key={i} from={Math.max(0, Math.round(x.at * fps))} durationInFrames={Math.round(1.4 * fps)}>
          <Audio src={staticFile(`pilot/sfx/${x.name}.wav`)} volume={x.vol} />
        </Sequence>
      ))}
      <svg width={LW} height={LH} viewBox={`0 0 ${LW} ${LH}`} style={{ position: "absolute", inset: 0 }}>
        <Defs frame={frame} />
        {visible.map((i) => {
          const s = shots[i];
          const Comp = SHOTS[s.type];
          const t = time - s.start;
          const cue = (k: string) => (s.cueAt[k] ?? s.start) - s.start;
          const k = i === 0 ? 1 : (time - vStart(i)) / TRANS;
          return (
            <Transition key={i} kind={s.transition} k={k} id={String(i)}>
              <g filter="url(#boil)"><Comp s={s} t={t} cue={cue} p={p} dur={s.end - s.start} /></g>
            </Transition>
          );
        })}
        {time > titleEnd && time < titleEnd + 4 ? <ChapterTag title={p.chapterTitle} k={time < titleEnd + 3.5 ? (time - titleEnd) / 0.5 : (titleEnd + 4 - time) / 0.5} /> : null}
        {time > lastEnd + 0.1 ? <rect width={LW} height={LH} fill={C.ink} opacity={0.35 * clamp((time - lastEnd) / 0.6)} /> : null}
        {time > lastEnd + 0.1 ? <EndCard k={(time - lastEnd - 0.1) / 0.6} /> : null}
        {time > titleEnd ? <AgeRuler age={curAge} /> : null}
        <rect width={LW} height={LH} fill="url(#vignette)" opacity={0.6} />
      </svg>
      <Subtitles groups={p.captions} time={time} />
      {p.isDemo ? (
        <div style={{ position: "absolute", right: 30, top: 34, fontFamily: display, fontSize: 30, color: C.white, background: "rgba(236,106,72,0.85)",
          padding: "4px 16px", borderRadius: 10, rotate: "3deg" }}>PILOT · DEMO PRICES</div>
      ) : null}
    </AbsoluteFill>
  );
};
