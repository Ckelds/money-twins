// "Money Twins" long videos (1920x1080): one money decision, followed from 25 for 10, 15 or 20 years in chapters.
// The script is a shot list (studio/twinslong.py SHOTS): each shot is one picture from the library below while its
// narration plays, and its events happen on spoken words (props.shots[].cueAt: event -> seconds). A moving camera,
// varied transitions (cut, whip pan, iris, paper sheet), sound effects on the events, a chapter tag with the score,
// an age ruler and small burned-in subtitles. Every figure comes from the props; nothing here invents one.
import { Audio } from "@remotion/media";
import React from "react";
import { AbsoluteFill, Sequence, staticFile, useCurrentFrame, useVideoConfig } from "remotion";
import "./fonts";
import { Action, Character, type Travel, type TwinKey } from "./Character";
import { entryPath, envelopeAt, rampDistance, type LookKey } from "./motion";
import { Obj } from "./Objects";
import { Place } from "./Places";
import { C, Defs, InkText, body, clamp, display, ease, easeIO, mix, pop } from "./theme";

export const LW = 1920;
export const LH = 1080;

type Word = { text: string; start: number; end: number };
type Point = { d: string; v: number; p: number; s: number };
type Card = { label: string; value: string; tone: "fund" | "habit" | "neutral"; icon: string; note?: string };
export type Shot = {
  type: string; start: number; end: number; chapter: number; chapterKind: string; first: boolean; transition: string;
  age: number; fromAge: number; twin: string; place: string; action: Action; react: Action; place2: string;
  action2: Action; react2: Action; card: string; sticker: string; cueAt: Record<string, number>; words: Word[];
  prop?: string; guest?: string; suit?: boolean;
  talk?: { who: string; start: number; end: number }[];
  accents?: number[];
};
/** The lines a twin speaks in the current shot (absolute times), so his mouth moves while the narrator says them. */
const TalkCtx = React.createContext<{ talk: { who: string; start: number; end: number }[]; shotStart: number; envelope?: string; accents: number[]; suit?: boolean }>(
  { talk: [], shotStart: 0, accents: [] });
type Chapter = { index: number; kind: string; title: string; start: number; spent: string; fund: string };

export type TwinsLongProps = {
  channelName: string;
  title: string;
  thumbText: string;
  isDemo: boolean;
  audioSrc: string;
  sfxDir: string;
  durationSec: number;
  shots: Shot[];
  chapters: Chapter[];
  captions: { text: string; start: number; end: number }[];
  saver: string;
  spender: string;
  signs: [string, string];
  icon: string;
  habitScene?: string;
  spendLabel: string;
  saveLabel: string;
  spendPerMonth: string;
  investPerMonth: string;
  startAge: number;
  startYear: number;
  startMonth?: number; // 1-12, the month the story starts (age 25)
  endAge: number;
  series: Point[];
  prices: { d: string; c: number }[];
  whatIfs: Record<string, number[]>;
  cards: Record<string, Card>;
  final: { value: string; putIn: string; spent: string; valueNum: number; spentNum: number; spenderValueNum?: number; valueToday?: string };
  fall: { fund_fall_pct: number; from: string; to: string; from_label: string; to_label: string; age: number;
    back_to_peak_label?: string; months_from_bottom_to_peak?: number } | null;
  footer: string;
  envelope?: string;
  /** inside a vertical Short: no subtitles, chapter tag, end card, ruler or watermark here (TwinsShort draws its own) */
  short?: boolean;
  topText?: string;
};

export const TWIN: Record<string, string> = { Max: C.blue, Sam: C.mustard };
/** Three significant figures from $1,000 up, like the narration ($12,757 -> $12,800): no figures to the dollar. */
export const r3 = (v: number) => {
  const a = Math.abs(v);
  if (a < 1000) return Math.round(v);
  const d = 10 ** (String(Math.floor(a)).length - 3);
  return Math.round(v / d) * d;
};
export const usd = (v: number) => `$${r3(v).toLocaleString("en-US")}`;
const LEAD = 0.25; // the picture changes a little before the voice starts the new shot
const TRANS = 0.4;

// ---------------------------------------------------------------- helpers
const lerp = (a: number, b: number, k: number) => a + (b - a) * k;
/** Keyframed value: [time, value] pairs, eased in and out between them. */
const key = (t: number, ks: [number, number][]) => {
  if (t <= ks[0][0]) return ks[0][1];
  for (let i = 1; i < ks.length; i++) {
    if (t <= ks[i][0]) return lerp(ks[i - 1][1], ks[i][1], easeIO((t - ks[i - 1][0]) / Math.max(0.001, ks[i][0] - ks[i - 1][0])));
  }
  return ks[ks.length - 1][1];
};
/** Month index (1..240) at an age: 25 -> 0 months, 26 -> 12. */
let SPAN_MONTHS = 240; // set from the props: the story runs 10, 15 or 20 years
const monthsAt = (age: number) => Math.max(0, Math.min(SPAN_MONTHS, Math.round((age - 25) * 12)));
const rowAt = (p: TwinsLongProps, age: number): Point => {
  const m = monthsAt(age);
  return m === 0 ? { d: `${p.startYear}-01-01`, v: 0, p: 0, s: 0 } : p.series[Math.min(p.series.length, m) - 1];
};
const ageFrac = (age: number) => clamp((age - 25) / 20);

/** Camera: look at (x, y) with zoom z. Nothing shakes the frame (owner's rule); an impact is a small scale punch,
 *  a flash or a sound effect. */
const Cam: React.FC<{ x: number; y: number; z: number; t: number; children: React.ReactNode }> = (
  { x, y, z, children }) => (
  <g transform={`translate(${LW / 2}, ${LH / 2}) scale(${z}) translate(${-x}, ${-y})`}>{children}</g>
);
const Paper: React.FC<{ color: string }> = ({ color }) => (
  <g>
    <rect x={-400} y={-400} width={LW + 800} height={LH + 800} fill={color} />
    <rect x={-400} y={-400} width={LW + 800} height={LH + 800} filter="url(#grain)" />
  </g>
);
export const Rays: React.FC<{ t: number; color: string; cx?: number; cy?: number }> = ({ t, color, cx = LW / 2, cy = LH / 2 }) => (
  <g>
    <Paper color={color} />
    <g transform={`translate(${cx}, ${cy}) rotate(${t * 6})`}>
      {Array.from({ length: 22 }, (_, i) => (
        <path key={i} d="M 0 0 L -170 -1900 L 170 -1900 Z" transform={`rotate(${(i * 360) / 22})`} fill="#fff" opacity={0.13} />
      ))}
    </g>
  </g>
);
const Lined: React.FC<{ color?: string }> = ({ color = C.paper }) => (
  <g>
    <Paper color={color} />
    {Array.from({ length: 30 }, (_, i) => <line key={i} x1={-800} x2={LW + 800} y1={-200 + i * 56} y2={-200 + i * 56} stroke={C.paperShade} strokeWidth={2} opacity={0.55} />)}
  </g>
);

/** A twin at (x, y) whose pose eases from `from` to `action` starting at `at`, with a little squash and stretch. */
/** A twin in a shot: his beats (start pose, then `action` from `at`), where he looks, his lines (mouth from the voice,
 *  a "talk" pose and nods on stressed words while he speaks), and walking when `travel` says he is moving. */
const Twin: React.FC<{ name: string; x: number; y: number; s?: number; t: number; age: number; action: Action; from?: Action; at?: number;
  facing?: number; cup?: string; look?: number; travel?: (tt: number) => Travel | null; land?: number }> = (
  { name, x, y, s = 1, t, age, action, from, at = -9, facing = 1, cup, look = 0.45, travel, land }) => {
  const ctx = React.useContext(TalkCtx);
  const keys: TwinKey[] = [{ at: -99, action: from ?? action }];
  if (from !== undefined && from !== action) keys.push({ at, action });
  // his lines in this shot: a talk pose (unless his hands are busy), back to what he was doing after the line
  const lines = ctx.talk.filter((l) => l.who === name).map((l) => ({ start: l.start - ctx.shotStart, end: l.end - ctx.shotStart }));
  for (const l of lines) {
    const before = [...keys].reverse().find((k) => k.at <= l.start)?.action ?? action;
    if (["idle", "walk", "relax", "shrug", "count"].includes(before)) {
      keys.push({ at: l.start - 0.1, action: "talk" }, { at: l.end + 0.25, action: before });
    }
  }
  keys.sort((a, b) => a.at - b.at);
  const speaking = lines.find((l) => t >= l.start - 0.05 && t <= l.end + 0.05);
  const mouth = speaking ? envelopeAt(ctx.envelope, t + ctx.shotStart) : undefined;
  const accents = lines.flatMap((l) => ctx.accents.filter((a) => a >= l.start + ctx.shotStart && a <= l.end + ctx.shotStart)
    .map((a) => a - ctx.shotStart));
  // eyes: toward `look` (the other twin by default), at the camera for a moment when his beat lands,
  // and at the other twin while the other one speaks
  const looks: LookKey[] = [{ at: -99, x: look, y: 0 }];
  if (from !== undefined && from !== action) looks.push({ at: at + 0.12, x: 0, y: 0 }, { at: at + 1.4, x: look, y: 0 });
  for (const l of ctx.talk.filter((l) => l.who !== name)) looks.push({ at: l.start - ctx.shotStart + 0.13, x: 0.8, y: 0 });
  looks.sort((a, b) => a.at - b.at);
  const bubble = speaking ? clamp((t - speaking.start + 0.05) / 0.2) * clamp((speaking.end + 0.25 - t) / 0.2) : 0;
  return (
    <g transform={`translate(${x}, ${y}) scale(${s})`}>
      <Character name={name} t={t} age={ageFrac(age)} facing={facing} cup={cup} keys={keys} looks={looks}
        mouth={mouth} accents={accents} travel={travel} land={land} suit={ctx.suit} />
      {bubble > 0 ? (
        <g transform={`translate(${facing * 150}, ${name.startsWith("kid") ? -420 : -640}) scale(${bubble})`}>
          <path d={`M -90 -50 Q -90 -90 -40 -90 L 50 -90 Q 100 -90 100 -50 Q 100 -10 50 -10 L ${-facing * 10 - 10} -10 L ${-facing * 60} 30 L ${-facing * 30 - 20} -10 L -40 -10 Q -90 -10 -90 -50 Z`}
            fill={C.white} stroke={C.ink} strokeWidth={7} strokeLinejoin="round" />
          {[-40, 5, 50].map((dx, i) => <circle key={dx} cx={dx} cy={-50 - Math.max(0, Math.sin(t * 9 - i)) * 8} r={10} fill={C.ink} />)}
        </g>
      ) : null}
    </g>
  );
};

const Sticker: React.FC<{ x: number; y: number; text: string; t: number; at: number; fill?: string; color?: string; size?: number; rot?: number }> = (
  { x, y, text, t, at, fill = C.white, color = C.ink, size: size0 = 56, rot = -6 }) => {
  const s = pop(t, at, 0.3);
  if (s <= 0 || !text) return null;
  // a long sticker gets smaller and every sticker stays inside the frame, with room for a small camera push
  const size = Math.min(size0, 760 / (text.length * 0.56 + 1.2));
  const w = text.length * size * 0.56 + size * 1.2, h = size * 1.6;
  x = Math.max(w / 2 + 90, Math.min(LW - w / 2 - 90, x));
  y = Math.max(h / 2 + 60, Math.min(LH - h / 2 - 60, y));
  return (
    <g transform={`translate(${x}, ${y}) rotate(${rot}) scale(${s})`}>
      <rect x={-w / 2 + 8} y={-h / 2 + 10} width={w} height={h} rx={h * 0.3} fill={C.ink} opacity={0.35} />
      <rect x={-w / 2} y={-h / 2} width={w} height={h} rx={h * 0.3} fill={fill} stroke={C.ink} strokeWidth={6} />
      <text y={size * 0.35} fontSize={size} fontFamily={display} textAnchor="middle" fill={color}>{text}</text>
    </g>
  );
};
const Burst: React.FC<{ x: number; y: number; text: string; t: number; at: number; color?: string }> = ({ x, y, text, t, at, color = C.mustard }) => {
  const s = pop(t, at, 0.3);
  if (s <= 0 || !text) return null;
  if (text.length > 9) return <Sticker x={x} y={y} text={text} t={t} at={at} fill={color} size={50} rot={8} />;
  const r = Math.max(110, text.length * 22);
  return (
    <g transform={`translate(${x}, ${y}) rotate(10) scale(${s})`}>
      {Array.from({ length: 14 }, (_, i) => <path key={i} d={`M 0 0 L -24 ${-r - 40} L 24 ${-r - 40} Z`} transform={`rotate(${(i * 360) / 14})`} fill={color} stroke={C.ink} strokeWidth={5} />)}
      <circle r={r} fill={color} stroke={C.ink} strokeWidth={7} />
      <InkText x={0} y={22} size={Math.min(80, (r * 1.7) / Math.max(3, text.length) * 1.6)} fill={C.white}>{text}</InkText>
    </g>
  );
};

/** Card values like "$12,345", "−55%", "41", "3.5x": roll the number, keep the rest. */
const rollText = (value: string, k: number) => {
  const m = value.match(/^([^\d]*)([\d,]+(?:\.\d+)?)(.*)$/);
  if (!m) return value;
  const num = parseFloat(m[2].replace(/,/g, ""));
  const dec = (m[2].split(".")[1] ?? "").length;
  const v = num * clamp(k);
  const body_ = dec ? v.toFixed(dec) : Math.round(v).toLocaleString("en-US");
  return `${m[1]}${m[2].includes(",") || num >= 1000 ? body_ : body_.replace(/,/g, "")}${m[3]}`;
};

/** A glass jar with the fund in it: level 0..1, label, optional value on the label. */
const Jar: React.FC<{ x: number; y: number; s?: number; level: number; value?: number; t: number; tint?: string; tilt?: number }> = (
  { x, y, s = 1, level, value, t, tint = C.green, tilt = 0 }) => {
  const w = 300, h = 380;
  const top = -h + (h - 40) * (1 - clamp(level, 0.02, 1));
  const id = `jar${Math.round(x)}${Math.round(y)}${Math.round(s * 100)}`;
  const outline = `M ${-w / 2 + 16} ${-h + 40} L ${w / 2 - 16} ${-h + 40} Q ${w / 2} ${-h + 60} ${w / 2} ${-h + 110} L ${w / 2} -30 Q ${w / 2} 0 ${w / 2 - 30} 0 L ${-w / 2 + 30} 0 Q ${-w / 2} 0 ${-w / 2} -30 L ${-w / 2} ${-h + 110} Q ${-w / 2} ${-h + 60} ${-w / 2 + 16} ${-h + 40} Z`;
  return (
    <g transform={`translate(${x}, ${y}) rotate(${tilt}) scale(${s})`}>
      <defs><clipPath id={id}><path d={outline} /></clipPath></defs>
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
      <path d={outline} fill="none" stroke={C.ink} strokeWidth={8} strokeLinejoin="round" />
      <rect x={-w / 2 + 6} y={-h + 4} width={w - 12} height={44} rx={12} fill={C.navy} stroke={C.ink} strokeWidth={7} />
      <g transform={`translate(0, ${-h * 0.5}) rotate(-3)`}>
        <rect x={-130} y={-50} width={260} height={value !== undefined ? 112 : 70} rx={14} fill={C.white} stroke={C.ink} strokeWidth={6} />
        <text y={-6} fontSize={30} fontFamily={display} textAnchor="middle" fill={C.green}>S&amp;P 500 FUND</text>
        {value !== undefined ? <text y={46} fontSize={50} fontFamily={display} textAnchor="middle" fill={C.ink}>{usd(value)}</text> : null}
      </g>
    </g>
  );
};

const Coin: React.FC<{ x: number; y: number; r?: number; rot?: number }> = ({ x, y, r = 44, rot = 0 }) => (
  <g transform={`translate(${x}, ${y}) rotate(${rot})`}>
    <ellipse rx={r} ry={r} fill={C.mustard} stroke={C.ink} strokeWidth={6} />
    <text y={r * 0.4} fontSize={r * 1.1} fontFamily={display} textAnchor="middle" fill={C.ink}>$</text>
  </g>
);

/** A place from Places.tsx (drawn 1080x1920) blown up to fill the wide frame; floor at `floorY`. Never narrower than
 *  the frame plus the camera's pan and shake margin, so no edge of the drawing ever shows. */
const WidePlace: React.FC<{ kind: string; t: number; s?: number; floorY?: number; cx?: number; cover?: number }> = (
  { kind, t, s = 1.8, floorY = 1250, cx = LW / 2, cover = LW + 360 }) => {
  const k = Math.max(s, cover / 1080);
  return <g transform={`translate(${cx - 540 * k}, ${floorY - 1250 * k}) scale(${k})`}><Place kind={kind} t={t} /></g>;
};

/** Arrow sign on a post (the fork). */
const ArrowSign: React.FC<{ x: number; y: number; dir: 1 | -1; text: string; fill: string; wob: number; glow: number }> = ({ x, y, dir, text, fill, wob, glow }) => {
  const w = Math.max(400, text.length * 38 + 140), h = 110;
  const pts = dir === -1
    ? `${-w / 2},0 ${-w / 2 + 60},${-h / 2} ${w / 2},${-h / 2} ${w / 2},${h / 2} ${-w / 2 + 60},${h / 2}`
    : `${w / 2},0 ${w / 2 - 60},${-h / 2} ${-w / 2},${-h / 2} ${-w / 2},${h / 2} ${w / 2 - 60},${h / 2}`;
  return (
    <g transform={`translate(${x + dir * (w / 2 - 20)}, ${y}) rotate(${wob}, ${-dir * (w / 2 - 20)}, 0) scale(${1 + glow * 0.08})`}>
      {glow > 0 ? <polygon points={pts} fill={C.mustard} opacity={0.5 * glow} transform="scale(1.12)" /> : null}
      <polygon points={pts} fill={C.ink} opacity={0.3} transform="translate(8, 10)" />
      <polygon points={pts} fill={fill} stroke={C.ink} strokeWidth={8} strokeLinejoin="round" />
      <text x={dir * 20} y={22} fontSize={62} fontFamily={display} textAnchor="middle" fill={C.white} stroke={C.ink} strokeWidth={6} paintOrder="stroke">{text.toUpperCase()}</text>
    </g>
  );
};
const wobAt = (t: number, at: number) => (t > at ? Math.sin((t - at) * 14) * 12 * Math.exp(-(t - at) * 3) : 0);

const Gate: React.FC<{ t: number }> = ({ t }) => (
  <g>
    <Paper color={C.sky} />
    <rect x={-400} y={130} width={LW + 800} height={520} fill={mix(C.sky, C.white, 0.5)} stroke={C.ink} strokeWidth={8} />
    {Array.from({ length: 8 }, (_, i) => <line key={i} x1={-400 + i * 340} x2={-400 + i * 340} y1={130} y2={650} stroke={C.ink} strokeWidth={8} />)}
    <rect x={-400} y={520} width={LW + 800} height={130} fill={C.paperShade} opacity={0.5} />
    <rect x={-400} y={650} width={LW + 800} height={800} fill={mix(C.paperDark, C.sky, 0.2)} />
    {Array.from({ length: 16 }, (_, i) => <line key={i} x1={LW / 2 + (i - 8) * 120} y1={650} x2={LW / 2 + (i - 8) * 420} y2={1400} stroke={C.ink} strokeWidth={3} opacity={0.15} />)}
    {[760, 900, 1080].map((y) => <line key={y} x1={-400} x2={LW + 400} y1={y} y2={y} stroke={C.ink} strokeWidth={3} opacity={0.15} />)}
    <line x1={-400} x2={LW + 400} y1={650} y2={650} stroke={C.ink} strokeWidth={8} />
    <g transform={`translate(${-300 + ((t * 60) % 2600)}, 300)`} fill={C.white} stroke={C.ink} strokeWidth={6}>
      <ellipse cx={0} cy={0} rx={110} ry={50} /><ellipse cx={70} cy={-30} rx={70} ry={50} /><ellipse cx={-60} cy={-20} rx={60} ry={40} />
    </g>
  </g>
);

const Chip: React.FC<{ x: number; y: number; anchor: "start" | "end"; role: "fund" | "habit"; amount: string; label: string; icon: string; s: number }> = (
  { x, y, anchor, role, amount, label, icon, s }) => {
  const w = Math.max(300, amount.length * 34 + 170);
  const x0 = anchor === "start" ? x : x - w;
  const color = role === "fund" ? C.green : C.red;
  return (
    <g transform={`translate(${x0 + w / 2}, ${y}) scale(${s}) translate(${-w / 2}, 0)`}>
      <rect x={6} y={-62} width={w} height={124} rx={24} fill={C.ink} opacity={0.35} />
      <rect x={0} y={-70} width={w} height={124} rx={24} fill={C.white} stroke={C.ink} strokeWidth={6} />
      <g transform="translate(62, -8)"><circle r={44} fill={C.paper} stroke={C.ink} strokeWidth={5} /><Obj kind={icon} size={70} color={role === "fund" ? C.green : undefined} /></g>
      <text x={122} y={-24} fontSize={26} fontFamily={body} fontWeight={800} fill={C.inkSoft}>{label}</text>
      <text x={120} y={36} fontSize={60} fontFamily={display} fill={color} stroke={C.ink} strokeWidth={3} paintOrder="stroke">{amount}</text>
    </g>
  );
};

// ---------------------------------------------------------------- shots
type SP = { s: Shot; t: number; cue: (k: string, fallback: number) => number; p: TwinsLongProps; dur: number; prevAge: number; prev?: Shot };
const isMax = (name: string) => name === "Max";
const cupFor = (p: TwinsLongProps) => (p.icon === "party" ? "party" : "coffee");

const Fork: React.FC<SP> = ({ t, cue, s, p, dur }) => {
  const L = cue("left", dur * 0.4), R = cue("right", dur * 0.7);
  // the camera follows the first twin, then pulls back so both stay in frame once the second one walks off
  const x = key(t, [[0, 960], [1.6, 960], [L - 0.2, 960], [L + 0.6, 840], [R - 0.2, 840], [R + 0.6, 960]]);
  const z = key(t, [[0, 1.9], [0.6, 1.9], [Math.min(2.6, L - 0.3), 1.05], [L, 1.05], [L + 0.6, 1.1], [R - 0.2, 1.1], [R + 0.6, 1.0]]);
  const y = key(t, [[0, 520], [0.6, 520], [Math.min(2.6, L - 0.3), 560]]);
  const go = (at: number) => (tt: number): Travel | null => (tt >= at + 0.15 && rampDistance(tt - at - 0.15, 560) < 440 ? { dist: rampDistance(tt - at - 0.15, 560) / 0.85, run: false, moving: true } : null);
  const maxX = 740 - Math.min(440, rampDistance(t - L - 0.15, 560));
  const samX = 1180 + Math.min(440, rampDistance(t - R - 0.15, 560));
  const color = (name: string) => (name === p.spender ? C.red : C.teal);
  return (
    <Cam x={x} y={y} z={z} t={t}>
      <Gate t={t} />
      <rect x={950} y={250} width={22} height={600} fill="#8A6A48" stroke={C.ink} strokeWidth={6} />
      <ArrowSign x={950} y={300} dir={-1} text={p.signs[0]} fill={color("Max")} wob={wobAt(t, L)} glow={t > L ? clamp(1 - (t - L) / 1.5) : 0} />
      <ArrowSign x={972} y={410} dir={1} text={p.signs[1]} fill={color("Sam")} wob={wobAt(t, R)} glow={t > R ? clamp(1 - (t - R) / 1.5) : 0} />
      <Twin name="Max" x={maxX} y={930} s={0.85} t={t} age={s.age} action="walk" from="idle" at={L} facing={t > L + 0.1 ? -1 : 1} travel={go(L)} />
      <Twin name="Sam" x={samX} y={930} s={0.85} t={t} age={s.age} action="walk" from="idle" at={R} facing={t > R + 0.1 ? 1 : -1} travel={go(R)} />
    </Cam>
  );
};

const PriceTag: React.FC<SP> = ({ t, cue, s, p, dur }) => {
  const T = cue("hit", dur * 0.35), H = cue("react", Math.min(dur - 0.6, T + 2.2));
  const left = isMax(p.spender);
  const twinX = left ? 560 : 1360, tagX = left ? 1220 : 700;
  const drop = ease((t - T + 0.25) / 0.35);
  const swing = t > T ? Math.sin((t - T) * 6) * 14 * Math.exp(-(t - T) * 1.4) : 0;
  const z = key(t, [[0, 1.05], [T - 0.2, 1.05], [T + 0.3, 1.22], [H - 0.3, 1.22], [H + 0.3, 1.0]]);
  const x = key(t, [[0, 960], [T - 0.2, 960], [T + 0.3, tagX - 60], [H - 0.3, tagX - 60], [H + 0.3, 960]]);
  return (
    <Cam x={x} y={key(t, [[0, 540], [T + 0.3, 480], [H + 0.3, 540]])} z={z} t={t}>
      <WidePlace kind={s.place || p.habitScene || "street"} t={t} s={2.1} floorY={1180} />
      <rect x={-1000} y={-1000} width={4000} height={3000} fill={C.paper} opacity={0.25} />
      <Twin name={p.spender} x={twinX} y={1000} t={t} age={s.age} action={s.react} from={s.action} at={H} facing={left ? 1 : -1} cup={cupFor(p)} />
      {t > H ? Array.from({ length: 7 }, (_, i) => {
        const k = clamp((t - H - i * 0.08) / 1.2);
        return k > 0 && k < 1 ? <text key={i} x={twinX + Math.cos(i * 0.9 - 2) * 260 * k} y={500 - Math.sin(i * 0.9) * 140 * k - 120 * k} fontSize={70}
          fontFamily={display} fill={i % 2 ? C.red : C.mustard} stroke={C.ink} strokeWidth={4} paintOrder="stroke" opacity={1 - k}>{i % 2 ? "♥" : "★"}</text> : null;
      }) : null}
      {t > T - 0.25 ? (
        <g transform={`translate(${tagX}, ${lerp(-500, 80, drop)}) rotate(${swing})`}>
          <line x1={0} y1={-600} x2={0} y2={60} stroke={C.ink} strokeWidth={6} />
          <g transform="translate(0, 60)">
            <path d="M -60 0 L 60 0 L 250 90 L 250 470 L -250 470 L -250 90 Z" fill={C.ink} opacity={0.3} transform="translate(10, 14)" />
            <path d="M -60 0 L 60 0 L 250 90 L 250 470 L -250 470 L -250 90 Z" fill={C.red} stroke={C.ink} strokeWidth={9} strokeLinejoin="round" />
            <circle cx={0} cy={60} r={24} fill={C.paper} stroke={C.ink} strokeWidth={7} />
            <text y={250} fontSize={p.spendPerMonth.length > 6 ? 112 : 150} fontFamily={display} textAnchor="middle" fill={C.white} stroke={C.ink} strokeWidth={10} paintOrder="stroke">{p.spendPerMonth}</text>
            <text y={330} fontSize={44} fontFamily={body} fontWeight={800} textAnchor="middle" fill={C.white}>a month</text>
            <text y={410} fontSize={36} fontFamily={body} fontWeight={800} textAnchor="middle" fill={C.white} opacity={0.85}>(assumed)</text>
          </g>
        </g>
      ) : null}
      <Sticker x={tagX} y={140} text={s.sticker} t={t} at={H} size={46} rot={5} />
    </Cam>
  );
};

const MONTHS = ["JAN", "FEB", "MAR", "APR", "MAY", "JUN", "JUL", "AUG", "SEP", "OCT", "NOV", "DEC"];
const JarShot: React.FC<SP> = ({ t, cue, s, p, dur }) => {
  const K = cue("first", 0.6), E = cue("rest", Math.min(dur * 0.5, K + 1.5));
  const end = monthsAt(Math.max(26, s.age)), m0 = end - 12;
  const drops = [K, ...Array.from({ length: 11 }, (_, i) => E + 0.3 + (i * Math.max(1.5, dur - E - 0.9)) / 11)];
  const n = drops.filter((d) => t > d + 0.5).length;
  const row = n ? p.series[m0 + n - 1] : m0 > 0 ? p.series[m0 - 1] : { d: "", v: 0, p: 0, s: 0 };
  const month = Math.max(0, Math.min(11, drops.filter((d) => t > d).length - 1));
  const year = p.series[m0].d.slice(0, 4);
  const left = isMax(p.saver);
  const top = p.series[end - 1].v * 1.25;
  return (
    <Cam x={960} y={key(t, [[0, 560], [dur, 520]])} z={key(t, [[0, 1.0], [dur, 1.1]])} t={t}>
      <Paper color={mix(C.green, C.paper, 0.75)} />
      {Array.from({ length: 20 }, (_, i) => <line key={i} x1={-500} x2={LW + 500} y1={i * 60} y2={i * 60} stroke={C.green} strokeWidth={2} opacity={0.15} />)}
      <rect x={-500} y={900} width={LW + 1000} height={400} fill={mix(C.green, C.paper, 0.55)} stroke={C.ink} strokeWidth={6} />
      <Jar x={left ? 1060 : 860} y={880} s={1.2} level={row.v / top} value={row.v} t={t} />
      <Twin name={p.saver} x={left ? 480 : 1440} y={960} t={t} age={s.age} action="count" facing={left ? 1 : -1} />
      {drops.map((d, i) => {
        const k = (t - d) / 0.5;
        if (k < 0 || k > 1.05) return null;
        const x0 = left ? 580 : 1340, x1 = left ? 1060 : 860;
        return <Coin key={i} x={lerp(x0, x1, k)} y={520 - Math.sin(k * Math.PI) * 260 + k * 200} rot={k * 540} />;
      })}
      {t > K - 0.2 ? (
        <g transform={`translate(${left ? 1600 : 330}, 300) rotate(-4) scale(${pop(t, K - 0.2, 0.3)})`}>
          <rect x={-170} y={-150} width={340} height={300} rx={20} fill={C.ink} opacity={0.3} transform="translate(8, 10)" />
          <rect x={-170} y={-150} width={340} height={300} rx={20} fill={C.white} stroke={C.ink} strokeWidth={7} />
          <rect x={-170} y={-150} width={340} height={90} rx={20} fill={C.red} stroke={C.ink} strokeWidth={7} />
          <text y={-88} fontSize={56} fontFamily={display} textAnchor="middle" fill={C.white}>{year}</text>
          <g transform={`translate(0, ${(drops[month] !== undefined && t - drops[month] < 0.2 && t > drops[month]) ? -20 * (1 - (t - drops[month]) / 0.2) : 0})`}>
            <text y={70} fontSize={120} fontFamily={display} textAnchor="middle" fill={C.ink}>{MONTHS[(m0 + month) % 12]}</text>
          </g>
        </g>
      ) : null}
      <Sticker x={left ? 1600 : 330} y={560} text={`+${p.investPerMonth}`} t={t} at={K + 0.45} size={54} fill={C.green} color={C.white} rot={4} />
    </Cam>
  );
};

const Race: React.FC<SP> = ({ t, cue, s, p, dur }) => {
  const S = cue("spent", dur * 0.25), F = cue("fund", dur * 0.7), I = cue("putin", Math.max(S + 0.8, F - 1.2));
  const row = rowAt(p, s.age);
  const spenderLeft = isMax(p.spender);
  const spendX = spenderLeft ? 480 : 1440, fundX = spenderLeft ? 1400 : 520;
  const k = clamp((t - S + 0.6) / 0.9);
  const n = Math.min(12, Math.floor(k * 12));
  const year = row.d.slice(0, 4), mon = MONTHS[Number(row.d.slice(5, 7)) - 1];
  return (
    <Cam x={960} y={540} z={key(t, [[0, 1.04], [dur, 1.0]])} t={t}>
      <Paper color={mix(spenderLeft ? C.red : C.green, C.paper, spenderLeft ? 0.8 : 0.78)} />
      <rect x={960} y={-500} width={1500} height={2200} fill={mix(spenderLeft ? C.green : C.red, C.paper, spenderLeft ? 0.78 : 0.8)} />
      <rect x={960} y={-500} width={1500} height={2200} filter="url(#grain)" />
      <line x1={960} x2={960} y1={-100} y2={1200} stroke={C.ink} strokeWidth={10} />
      <Sticker x={960} y={90} text={`${mon} ${year} · AGE ${s.age}`} t={t} at={0} size={44} fill={C.white} rot={0} />
      <InkText x={spendX} y={220} size={60} fill={TWIN[p.spender]}>{`${p.spender.toUpperCase()} SPENT`}</InkText>
      <InkText x={fundX} y={220} size={60} fill={TWIN[p.saver]}>{`${p.saver.toUpperCase()}'S FUND`}</InkText>
      {Array.from({ length: 12 }, (_, i) => {
        const at = S - 0.6 + (i * 0.9) / 12;
        const q = pop(t, at, 0.25);
        return q > 0 ? <g key={i} transform={`translate(${spendX - 225 + (i % 4) * 150}, ${700 - Math.floor(i / 4) * 140}) scale(${q}) rotate(${(i % 3 - 1) * 8})`}>
          <Obj kind={p.icon} size={150} t={t} /></g> : null;
      })}
      {t > S - 0.6 ? <InkText x={spendX} y={860} size={104} fill={C.red} stroke={16}>{usd(row.s * k)}</InkText> : null}
      <Twin name={p.spender} x={spenderLeft ? 830 : 1090} y={1010} s={0.6} t={t} age={s.age} action={row.v < row.p ? "shrug" : "idle"} facing={spenderLeft ? -1 : 1} cup={cupFor(p)} />
      <Jar x={fundX} y={720} s={1.15} level={0.45 + 0.2 * ease((t - F) / 1)} t={t} />
      <Sticker x={fundX} y={790} text={`put in ${usd(row.p)}`} t={t} at={I} size={40} fill={C.white} rot={-2} />
      {t > F - 0.1 ? <InkText x={fundX} y={900} size={104} fill={C.green} stroke={16}>{usd(lerp(row.p, row.v, ease((t - F + 0.1) / 0.6)))}</InkText> : null}
      <Sticker x={fundX + 280} y={420} text={`${row.v >= row.p ? "+" : "−"}${usd(Math.abs(row.v - row.p))}`} t={t} at={F + 1.0} size={52}
        fill={row.v >= row.p ? C.green : C.red} color={C.white} rot={8} />
      <Twin name={p.saver} x={spenderLeft ? 1780 : 140} y={1010} s={0.6} t={t} age={s.age} action={row.v < row.p ? "worry" : "count"} facing={spenderLeft ? -1 : 1} />
    </Cam>
  );
};

const BigNumber: React.FC<SP> = ({ t, cue, s, p, dur }) => {
  const card = p.cards[s.card] ?? { label: "", value: s.sticker || "", tone: "neutral", icon: "fund" };
  const N0 = cue("number", dur * 0.3), M = cue("react", -1);
  const N = Math.max(0.15, N0 - 1.0); // the count starts early and lands as the number is said
  const color = card.tone === "fund" ? C.green : card.tone === "habit" ? C.red : C.navy;
  const whatIf = s.card.startsWith("whatif_");
  const hero = s.card === "whatif_spender_switched_at_35" || card.tone === "habit" ? p.spender : p.saver;
  const other = hero === p.saver ? p.spender : p.saver;
  const landed = t > N + 1.2;
  const age = whatIf ? p.endAge : s.age; // a what-if is a flash-forward to the end
  const kindReact = (a: Action): Action => (whatIf && ["cheer", "laugh", "dance", "point"].includes(a) ? "shrug" : a);
  const heroLeft = isMax(hero);
  const numX = M > 0 ? key(t, [[0, 960], [M - 0.1, 960], [M + 0.4, heroLeft ? 760 : 1160]]) : 960;
  return (
    <Cam x={960} y={540} z={key(t, [[0, 1], [N, 1.03], [N + 1.2, 1.05], [dur, 1.03]])} t={t}>
      <Rays t={t} color={color} />
      <g transform={`translate(${numX}, 500) scale(${landed ? 1 + 0.12 * Math.max(0, 1 - (t - N - 1.2) / 0.3) : 1})`}>
        <rect x={-500} y={-150} width={1000} height={250} rx={36} fill={C.ink} opacity={0.3} transform="translate(10, 14)" />
        <rect x={-500} y={-150} width={1000} height={250} rx={36} fill={C.white} stroke={C.ink} strokeWidth={8} />
        {wrap(card.label, 46).slice(0, 2).map((l, i, all) => <text key={i} y={all.length > 1 ? -104 + 36 * i : -80} fontSize={all.length > 1 ? 30 : 38}
          fontFamily={body} fontWeight={800} textAnchor="middle" fill={C.inkSoft}>{l}</text>)}
        <text y={50} fontSize={card.value.length > 9 ? 120 : 140} fontFamily={display} textAnchor="middle" fill={color}>{rollText(card.value, ease((t - N) / 1.2))}</text>
        {card.note ? <text y={150} fontSize={38} fontFamily={body} fontWeight={800} textAnchor="middle" fill={C.white} stroke={C.ink} strokeWidth={6} paintOrder="stroke">{card.note}</text> : null}
      </g>
      <Twin name={hero} x={heroLeft ? 320 : 1600} y={1010 + 400 * (1 - pop(t, Math.max(0, N - 0.4), 0.45))} s={0.85} t={t} age={age}
        action={whatIf ? "think" : card.tone === "fund" ? "cheer" : "shock"} from="idle" at={N + 1.2} facing={heroLeft ? 1 : -1} />
      {M > 0 && t > M - 0.2 ? <Twin name={other} x={lerp(heroLeft ? 2200 : -300, heroLeft ? 1640 : 280, ease((t - M + 0.2) / 0.5))} y={1000} s={0.9}
        t={t} age={age} action={kindReact(s.react)} from={s.action} at={M + 0.3} facing={heroLeft ? -1 : 1} cup={cupFor(p)} /> : null}
      <Sticker x={960} y={170} text={s.sticker} t={t} at={landed ? N + 1.3 : 99} size={50} fill={C.mustard} rot={-3} />
    </Cam>
  );
};

const PriceChart: React.FC<SP> = ({ t, cue, s, p, dur }) => {
  const f = p.fall;
  const wantsFall = !!f && ["top", "bottom", "drop"].some((k) => s.cueAt[k] !== undefined);
  let to = rowAt(p, s.age).d;
  if (wantsFall && f!.to > to) {
    // the line names the fall ("from that February high to March 23"): run on to a few months after the bottom
    const after = p.prices.filter((r) => r.d > f!.to);
    to = after.length ? after[Math.min(after.length - 1, Math.max(2, Math.round(after.length / 40)))].d : p.prices[p.prices.length - 1].d;
  }
  let from = s.fromAge <= 25 ? "0" : rowAt(p, s.fromAge).d;
  if (wantsFall && f!.from < from) from = f!.from.slice(0, 7);
  if (f && f.to <= to && f.to >= from && f.from < from) from = f.from.slice(0, 7); // show the whole fall
  const pr = p.prices.filter((r) => r.d >= from && r.d <= to);
  const hasFall = !!f && pr.length > 2 && f.from >= pr[0].d && f.to <= pr[pr.length - 1].d;
  const X0 = 180, X1 = 1740, Y0 = 790, Y1 = 190; // the year labels stay above the subtitles
  const cmax = Math.max(...pr.map((r) => r.c)) * 1.08, cmin = Math.min(...pr.map((r) => r.c)) * 0.75;
  const X = (i: number) => X0 + ((X1 - X0) * i) / Math.max(1, pr.length - 1);
  const Y = (c: number) => Y0 - ((Y0 - Y1) * (c - cmin)) / Math.max(1e-6, cmax - cmin);
  const iTop = hasFall ? Math.max(0, pr.findIndex((r) => r.d === f!.from)) : 0;
  const iBot = hasFall ? Math.max(iTop, pr.findIndex((r) => r.d === f!.to)) : 0;
  const D = cue("drop", dur * 0.7), TOP = cue("top", hasFall ? D * 0.45 : 0), BOT = cue("bottom", hasFall ? D * 0.8 : 0), HIT = cue("hit", dur * 0.75);
  const drawn = !hasFall ? lerp(0, pr.length - 1, ease(t / Math.max(1, dur * 0.7)))
    : t < TOP ? lerp(0, iTop, ease(t / Math.max(0.5, TOP))) : t < BOT ? lerp(iTop, iBot, easeIO((t - TOP) / Math.max(0.4, BOT - TOP)))
      : lerp(iBot, pr.length - 1, ease((t - BOT) / 1.2));
  const n = Math.max(1, Math.min(pr.length - 1, Math.floor(drawn)));
  const path = pr.slice(0, n + 1).map((r, i) => `${i ? "L" : "M"} ${X(i).toFixed(1)} ${Y(r.c).toFixed(1)}`).join(" ");
  const head = { x: X(n), y: Y(pr[n].c) };
  // the whole chart stays in frame: only a slow push, never a crop
  const z = key(t, [[0, 1.0], [dur, 1.03]]);
  const cx = 960, cy = 540;
  const iRec = hasFall ? pr.findIndex((r, i) => i > iBot && r.c >= pr[iTop].c) : -1;
  const topY = hasFall ? Y(pr[iTop].c) : 0, botY = hasFall ? Y(pr[iBot].c) : 0;
  const bx = hasFall ? Math.min(X1 - 40, X(iBot) + 70) : 0;
  const years = Array.from(new Set(pr.map((r) => r.d.slice(0, 4))));
  const step = Math.ceil(years.length / 8);
  const ticks = years.filter((_, k) => k % step === 0).map((y) => ({ y, i: pr.findIndex((r) => r.d.startsWith(y)) }))
    .filter((tk, k, all) => k === 0 || X(tk.i) - X(all[k - 1].i) > 110);
  const change = pr.length > 1 ? Math.round((pr[pr.length - 1].c / pr[0].c - 1) * 100) : 0;
  return (
    <Cam x={cx} y={cy} z={z} t={t}>
      <Lined />
      <line x1={X0} x2={X1} y1={Y0} y2={Y0} stroke={C.ink} strokeWidth={6} />
      {ticks.map(({ y, i }) => <g key={y}><line x1={X(i)} x2={X(i)} y1={Y0} y2={Y0 + 20} stroke={C.ink} strokeWidth={5} />
        <text x={X(i)} y={Y0 + 70} fontSize={44} fontFamily={display} textAnchor="middle" fill={C.ink}>{y}</text></g>)}
      {/* the title gives way to the fall's TOP sticker, which can sit right under it */}
      <g opacity={hasFall ? clamp((TOP - 0.1 - t) / 0.3) : 1}><InkText x={X0} y={168} size={46} anchor="start" fill={C.green}>THE FUND'S PRICE</InkText></g>
      {hasFall && drawn > iTop ? <path d={`M ${X(iTop)} ${Y0} ${pr.slice(iTop, Math.min(n, iBot) + 1).map((r, k) => `L ${X(iTop + k)} ${Y(r.c)}`).join(" ")} L ${X(Math.min(n, iBot))} ${Y0} Z`}
        fill={C.red} opacity={0.18} /> : null}
      <path d={path} fill="none" stroke={C.ink} strokeWidth={14} strokeLinejoin="round" strokeLinecap="round" />
      <path d={path} fill="none" stroke={hasFall && n > iTop && n <= iBot + 3 ? C.red : C.green} strokeWidth={8} strokeLinejoin="round" strokeLinecap="round" />
      <circle cx={head.x} cy={head.y} r={16} fill={C.mustard} stroke={C.ink} strokeWidth={6} />
      {hasFall ? <>
        <Sticker x={X(iTop)} y={Y(pr[iTop].c) - 80} text={`TOP · ${f!.from_label.toUpperCase()}`} t={t} at={TOP} size={34} fill={C.white} rot={-4} />
        <Sticker x={X(iBot) + 40} y={Y(pr[iBot].c) + 80} text={`BOTTOM · ${f!.to_label.toUpperCase()}`} t={t} at={BOT} size={34} fill={C.white} rot={3} />
        {t > TOP ? <line x1={X(iTop)} x2={X1} y1={topY} y2={topY} stroke={C.ink} strokeWidth={4} strokeDasharray="14 12" opacity={0.55 * clamp((t - TOP) / 0.4)} /> : null}
        {t > TOP ? <text x={X1} y={topY - 14} fontSize={30} fontFamily={body} fontWeight={800} textAnchor="end" fill={C.inkSoft} opacity={clamp((t - TOP) / 0.4)}>the old high</text> : null}
        {t > D - 0.1 ? (
          <g>
            {/* the fall as a bracket from the old high down to the bottom */}
            <line x1={bx} x2={bx} y1={topY} y2={lerp(topY, botY, ease((t - D + 0.1) / 0.4))} stroke={C.red} strokeWidth={12} strokeLinecap="round" />
            <line x1={bx - 22} x2={bx + 22} y1={topY} y2={topY} stroke={C.red} strokeWidth={10} strokeLinecap="round" />
            {t > D + 0.3 ? <path d={`M ${bx - 22} ${botY - 26} L ${bx} ${botY} L ${bx + 22} ${botY - 26}`} fill="none" stroke={C.red} strokeWidth={10} strokeLinecap="round" strokeLinejoin="round" /> : null}
            <g transform={`translate(${bx > X1 - 340 ? bx - 40 : bx + 40}, ${(topY + botY) / 2 + 50}) rotate(-6) scale(${pop(t, D + 0.15, 0.35)})`}>
              <InkText x={0} y={0} size={150} anchor={bx > X1 - 340 ? "end" : "start"} fill={C.red} stroke={18}>−{f!.fund_fall_pct}%</InkText>
            </g>
          </g>
        ) : null}
        {iRec > 0 && n >= iRec ? (
          <g opacity={clamp((n - iRec) / 8)}>
            <circle cx={X(iRec)} cy={Y(pr[iRec].c)} r={16} fill={C.green} stroke={C.ink} strokeWidth={6} />
            <line x1={X(iBot)} x2={X(iRec)} y1={Y0 - 30} y2={Y0 - 30} stroke={C.navy} strokeWidth={8} strokeLinecap="round" />
            <line x1={X(iBot)} x2={X(iBot)} y1={Y0 - 46} y2={Y0 - 14} stroke={C.navy} strokeWidth={8} strokeLinecap="round" />
            <line x1={X(iRec)} x2={X(iRec)} y1={Y0 - 46} y2={Y0 - 14} stroke={C.navy} strokeWidth={8} strokeLinecap="round" />
            {f!.months_from_bottom_to_peak ? <text x={(X(iBot) + X(iRec)) / 2} y={Y0 - 50} fontSize={34} fontFamily={display} textAnchor="middle" fill={C.navy}>
              {`${f!.months_from_bottom_to_peak} MONTHS BACK TO THE OLD HIGH`}</text> : null}
          </g>
        ) : null}
      </> : <Sticker x={Math.min(X1 - 150, head.x)} y={head.y - 110} text={s.sticker} t={t} at={HIT}
        size={56} fill={change >= 0 ? C.green : C.red} color={C.white} rot={-5} />}
      {hasFall ? <Sticker x={Math.min(X1 - 100, head.x + 170)} y={head.y - 130} text={s.sticker} t={t} at={cue("hit", 99)} size={44} fill={C.mustard} rot={6} /> : null}
    </Cam>
  );
};

/** Lines over months [m0, m1): fund (green), spent (coral), put in (dashed); `ghost` adds a what-if line. */
const MoneyLines: React.FC<{ p: TwinsLongProps; m0: number; m1: number; upto: number; t: number; ghost?: number[]; ghostUpto?: number;
  showSpent: boolean; labelsAt: number; ghostLabel?: string; ghostAt?: number }> = ({ p, m0, m1, upto, t, ghost, ghostUpto = 0, showSpent, labelsAt, ghostLabel, ghostAt = 99 }) => {
  const X0 = 200, X1 = 1420, Y0 = 790, Y1 = 210;
  const span = Math.max(2, m1 - m0);
  let top = 1;
  for (let j = m0; j < m1; j++) top = Math.max(top, p.series[j].v, showSpent ? p.series[j].s : 0, ghost ? ghost[j] : 0);
  const X = (j: number) => X0 + ((X1 - X0) * (j - m0)) / (span - 1);
  const Y = (v: number) => Y0 - ((Y0 - Y1) * v) / (top * 1.1);
  const line = (vals: (j: number) => number, to: number) => {
    let d = "";
    for (let j = m0; j <= Math.min(to, m1 - 1); j++) d += `${d ? "L" : "M"}${X(j).toFixed(1)},${Y(vals(j)).toFixed(1)}`;
    return d;
  };
  const u = Math.max(m0, Math.min(m1 - 1, Math.floor(upto)));
  const years = Array.from({ length: span }, (_, k) => m0 + k).filter((j) => j === m0 || p.series[j].d.slice(0, 4) !== p.series[j - 1].d.slice(0, 4));
  const step = Math.ceil(years.length / 8);
  const ink = { fill: "none", stroke: C.ink, strokeLinecap: "round" as const, strokeLinejoin: "round" as const };
  const pt = p.series[u];
  const g = Math.max(m0, Math.min(m1 - 1, Math.floor(ghostUpto)));
  // end labels never overlap: two labels closer than a label's height are pushed apart around their middle
  let yF = Y(pt.v) - 10, yS = Y(pt.s) + 10;
  if (showSpent && Math.abs(yF - yS) < 120) {
    const mid = Math.min(Y0 - 80, (yF + yS) / 2);
    [yF, yS] = yF <= yS ? [mid - 60, mid + 60] : [mid + 60, mid - 60];
  }
  const yG = ghost ? Y(ghost[g]) + 10 : 0;
  const yGhost = ghost && g === u && Math.abs(yG - yF) < 120 ? (yG <= yF ? yF - 120 : yF + 120) : yG;
  return (
    <g>
      <line x1={X0} x2={X1} y1={Y0} y2={Y0} stroke={C.ink} strokeWidth={6} />
      {years.filter((_, k) => k % step === 0).filter((j, k, all) => k === 0 || X(j) - X(all[k - 1]) > 110).map((j) => <g key={j}><line x1={X(j)} x2={X(j)} y1={Y0} y2={Y0 + 18} stroke={C.ink} strokeWidth={5} />
        <text x={X(j)} y={Y0 + 64} fontSize={40} fontFamily={display} textAnchor="middle" fill={C.ink}>{p.series[j].d.slice(0, 4)}</text></g>)}
      <path d={line((j) => p.series[j].p, u)} {...ink} strokeWidth={5} strokeDasharray="12 12" opacity={0.7} />
      {showSpent ? <><path d={line((j) => p.series[j].s, u)} {...ink} strokeWidth={20} />
        <path d={line((j) => p.series[j].s, u)} fill="none" stroke={C.red} strokeWidth={11} strokeLinecap="round" strokeLinejoin="round" /></> : null}
      {ghost && ghostUpto > m0 ? <path d={line((j) => ghost[j], g)} fill="none" stroke={C.navy} strokeWidth={10} strokeDasharray="22 14" strokeLinecap="round" opacity={0.85} /> : null}
      <path d={line((j) => p.series[j].v, u)} {...ink} strokeWidth={20} />
      <path d={line((j) => p.series[j].v, u)} fill="none" stroke={C.green} strokeWidth={11} strokeLinecap="round" strokeLinejoin="round" />
      <circle cx={X(u)} cy={Y(pt.v)} r={15} fill={C.green} stroke={C.ink} strokeWidth={5} />
      {showSpent ? <circle cx={X(u)} cy={Y(pt.s)} r={15} fill={C.red} stroke={C.ink} strokeWidth={5} /> : null}
      <g transform={`translate(${X(u) + 30}, ${yF}) scale(${pop(t, labelsAt)})`}>
        <InkText x={0} y={0} size={56} anchor="start" fill={C.green}>{usd(pt.v)}</InkText>
        <text x={0} y={36} fontSize={28} fontFamily={body} fontWeight={800} fill={C.inkSoft}>{`${p.saver}'s fund`}</text>
      </g>
      {showSpent ? <g transform={`translate(${X(u) + 30}, ${yS}) scale(${pop(t, labelsAt + 0.2)})`}>
        <InkText x={0} y={0} size={56} anchor="start" fill={C.red}>{usd(pt.s)}</InkText>
        <text x={0} y={36} fontSize={28} fontFamily={body} fontWeight={800} fill={C.inkSoft}>{Math.abs(pt.p - pt.s) < 1 ? `${p.spender} spent = ${p.saver} put in` : `${p.spender} spent`}</text>
      </g> : null}
      {ghost && ghostLabel ? <g transform={`translate(${X(g) + 30}, ${yGhost}) scale(${pop(t, ghostAt)})`}>
        <InkText x={0} y={0} size={60} anchor="start" fill={C.navy}>{ghostLabel}</InkText>
      </g> : null}
    </g>
  );
};

const MoneyShot: React.FC<SP> = ({ t, cue, s, p, dur }) => {
  const m0 = Math.max(0, monthsAt(s.fromAge) - 1), m1 = Math.max(m0 + 2, monthsAt(s.age));
  const H = cue("hit", dur * 0.75);
  const upto = lerp(m0, m1 - 1, ease(t / Math.max(0.8, H - 0.1)));
  return (
    <Cam x={960} y={key(t, [[0, 520], [dur, 540]])} z={key(t, [[0, 1.08], [H, 1.0]])} t={t}>
      <Lined />
      <g fontFamily={body} fontWeight={800} fontSize={32}>
        <rect x={210} y={168} width={34} height={14} rx={7} fill={C.green} stroke={C.ink} strokeWidth={3} />
        <text x={256} y={184} fill={C.ink}>{p.saver}'s fund</text>
        <rect x={520} y={168} width={34} height={14} rx={7} fill={C.red} stroke={C.ink} strokeWidth={3} />
        <text x={566} y={184} fill={C.ink}>{p.spender}'s spending</text>
        <line x1={900} x2={940} y1={176} y2={176} stroke={C.ink} strokeWidth={5} strokeDasharray="10 8" />
        <text x={954} y={184} fill={C.inkSoft}>what {p.saver} put in</text>
      </g>
      <MoneyLines p={p} m0={m0} m1={m1} upto={upto} t={t} showSpent labelsAt={H} />
      <Sticker x={1500} y={150} text={s.sticker} t={t} at={H + 0.3} size={46} fill={C.mustard} rot={4} />
    </Cam>
  );
};

const WhatIf: React.FC<SP> = ({ t, cue, s, p, dur }) => {
  const card = p.cards[s.card];
  const ghost = p.whatIfs[s.card];
  const G = cue("ghost", dur * 0.4), N = cue("number", dur * 0.75);
  const m0 = 0, m1 = p.series.length;
  const upto = lerp(m0, m1 - 1, ease(t / Math.max(0.8, G - 0.1)));
  const gUp = t < G ? 0 : lerp(m0, m1 - 1, easeIO((t - G) / Math.max(0.8, N - G)));
  return (
    <Cam x={960} y={540} z={key(t, [[0, 1.0], [N, 1.0], [N + 0.4, 1.06]])} t={t}>
      <Lined color={mix(C.sky, C.paper, 0.6)} />
      <InkText x={200} y={175} size={58} anchor="start" fill={C.navy}>WHAT IF...</InkText>
      <text x={560} y={175} fontSize={40} fontFamily={body} fontWeight={800} fill={C.ink}>{card ? card.label : ""}</text>
      <MoneyLines p={p} m0={m0} m1={m1} upto={upto} t={t} ghost={ghost} ghostUpto={gUp} showSpent={false} labelsAt={G - 0.4}
        ghostLabel={card ? card.value : ""} ghostAt={N} />
      <Sticker x={640} y={300} text={s.sticker} t={t} at={N + 0.5} size={44} fill={C.mustard} rot={-3} />
    </Cam>
  );
};

const Closeup: React.FC<SP> = ({ t, cue, s, p, dur }) => {
  const H = cue("hit", -1);
  const name = s.twin === "Sam" || s.twin === "Max" ? s.twin : p.saver;
  const z = key(t, [[0, 1.0], [dur, 1.06]]);
  const guest = !!s.guest && s.guest !== "none";
  const side = (guest ? !isMax(name) : isMax(name)) ? 1440 : 480;
  return (
    <Cam x={960} y={key(t, [[0, 470], [dur, 450]])} z={H > 0 ? z * (1 + 0.03 * Math.max(0, 1 - (t - H) / 0.3) * (t > H ? 1 : 0)) : z} t={t}>
      <WidePlace kind={s.place} t={t} />
      <Twin name={name} x={960} y={1180} s={1.5} t={t} age={s.age} action={H > 0 ? s.react : s.action} from={H > 0 ? s.action : undefined} at={H}
        facing={isMax(name) ? 1 : -1} cup={cupFor(p)} />
      {s.guest && s.guest !== "none" ? <Twin name={s.guest} x={s.guest.startsWith("kid") ? (isMax(name) ? 1340 : 580) : isMax(name) ? 1500 : 420}
        y={s.guest.startsWith("kid") ? 900 : 1180} s={s.guest.startsWith("kid") ? 1.45 : 1.3} t={t} age={s.age} action="idle"
        facing={isMax(name) ? -1 : 1} look={0.7} /> : null}
      {/* the prop and the sticker go on the side away from the guest, so they never cover a face */}
      <PropPop kind={s.prop} x={side} y={VEHICLES.has(s.prop ?? "") ? 860 : 640} t={t} at={H > 0 ? H : 0.3} size={260} />
      {H > 0 ? <Burst x={side} y={s.prop && s.prop !== "none" ? 250 : 330} text={s.sticker} t={t} at={H} /> : null}
    </Cam>
  );
};

/** Props that stand on the ground in a scene instead of floating beside someone. */
const VEHICLES = new Set(["car", "bus", "train", "bike", "scooter", "boat"]);

/** A thing the narration names, popping in on `at` (or from the start), with a little bob. */
const PropPop: React.FC<{ kind?: string; x: number; y: number; t: number; at: number; size?: number }> = ({ kind, x, y, t, at, size = 220 }) => {
  if (!kind || kind === "none") return null;
  const k = pop(t, Math.max(0, at), 0.35);
  if (k <= 0) return null;
  const still = VEHICLES.has(kind);
  return (
    <g transform={`translate(${x}, ${y + (still ? 0 : Math.sin(t * 2) * 6)}) scale(${k}) rotate(${still ? 0 : Math.sin(t * 1.3) * 3})`}>
      <ellipse cx={0} cy={size * 0.55} rx={size * 0.4} ry={size * 0.07} fill={C.ink} opacity={0.15} />
      <Obj kind={kind} size={size} t={t} />
    </g>
  );
};

/** Thought bubble with one twin's money, for scenes where both are in the same place. */
const Bubble: React.FC<{ x: number; saver: boolean; tail: 1 | -1; amount: string; icon: string; s: number; t: number }> = ({ x, saver, tail, amount, icon, s, t }) => (
  <g transform={`translate(${x}, ${210 + Math.sin(t * 2 + x) * 5}) scale(${s})`}>
    <circle cx={70 * tail} cy={150} r={12} fill={C.white} stroke={C.ink} strokeWidth={5} />
    <circle cx={40 * tail} cy={118} r={18} fill={C.white} stroke={C.ink} strokeWidth={5} />
    <path d="M -190 0 Q -210 -80 -110 -96 Q -60 -140 10 -110 Q 90 -140 150 -90 Q 230 -60 200 10 Q 220 80 130 92 Q 60 120 -10 96 Q -110 120 -160 70 Q -230 50 -190 0 Z"
      fill={C.white} stroke={C.ink} strokeWidth={7} strokeLinejoin="round" />
    <g transform="translate(-120, -6)"><Obj kind={saver ? "fund" : icon} size={100} color={saver ? C.green : undefined} /></g>
    <text x={-50} y={-20} fontSize={26} fontFamily={body} fontWeight={800} fill={C.inkSoft}>{saver ? "in the fund" : "spent so far"}</text>
    <text x={-54} y={32} fontSize={58} fontFamily={display} fill={saver ? C.green : C.red} stroke={C.ink} strokeWidth={3} paintOrder="stroke">{amount}</text>
  </g>
);

const Together: React.FC<SP> = ({ t, cue, s, p, dur, prev }) => {
  const H = cue("hit", -1);
  const row = rowAt(p, s.age);
  const money = s.chapterKind !== "cold_open" && s.age > 25 && s.sticker === "";
  // a new place: the twins walk in from the sides; the same place: they are already there
  const walkIn = !prev || prev.place !== s.place || !["together", "split", "closeup"].includes(prev.type);
  const seed = Math.round(s.start * 10);
  const depth = seed % 3; // 0 level, 1 Max a step back, 2 Sam a step back
  const pos = (name: "Max" | "Sam") => {
    const back = (depth === 1 && name === "Max") || (depth === 2 && name === "Sam");
    const home = name === "Max" ? (back ? 700 : 640) : (back ? 1220 : 1280);
    const from = name === "Max" ? -260 : LW + 260;
    const arrive = walkIn ? entryPath(t, name === "Max" ? 0 : 0.15, from, home) : null;
    return { x: arrive ? arrive.x : home, y: back ? 925 : 965, s: back ? 0.9 : 1.02,
      travel: walkIn ? (tt: number): Travel | null => { const e = entryPath(tt, name === "Max" ? 0 : 0.15, from, home); return { dist: e.dist / (back ? 0.9 : 1.02), run: false, moving: e.moving }; } : undefined,
      land: arrive ? arrive.land : 0 };
  };
  const mx = pos("Max"), sm = pos("Sam");
  // on the hit the camera pushes in toward whoever reacts
  const who = s.react !== s.action ? mx.x : s.react2 !== s.action2 ? sm.x : 960;
  const camX = H > 0 ? key(t, [[0, 960], [H, 960], [H + 0.5, lerp(960, who, 0.35)]]) : 960;
  const camZ = H > 0 ? key(t, [[0, 1.0], [H, 1.02], [H + 0.5, 1.1]]) : key(t, [[0, 1.0], [dur, 1.05]]);
  return (
    <g>
    <Cam x={camX} y={key(t, [[0, 560], [dur, 540]])} z={camZ} t={t}>
      <WidePlace kind={s.place} t={t} s={2.1} floorY={1060} />
      {[...([["Max", mx], ["Sam", sm]] as const)].sort((a, b) => a[1].y - b[1].y).map(([n, q]) => (
        <Twin key={n} name={n} x={q.x} y={q.y} s={q.s} t={t} age={s.age} travel={q.travel} land={q.land}
          action={H > 0 ? (n === "Max" ? s.react : s.react2) : (n === "Max" ? s.action : s.action2)}
          from={H > 0 ? (n === "Max" ? s.action : s.action2) : undefined} at={n === "Max" ? H : H + 0.08}
          facing={walkIn && t < 1.1 ? (n === "Max" ? 1 : -1) : n === "Max" ? 1 : -1} cup={cupFor(p)} />
      ))}
      {s.guest && s.guest !== "none" ? (
        <Twin name={s.guest} x={s.guest.endsWith("_sam") ? 1560 : s.guest.endsWith("_max") ? 360 : 960} y={s.guest === "mom" ? 930 : 955} s={0.92} t={t} age={s.age}
          action={H > 0 ? "cheer" : "idle"} from={H > 0 ? "idle" : undefined} at={H + 0.15} facing={s.guest.endsWith("_sam") ? -1 : 1} look={0.6} />
      ) : null}
      {(() => {
        // the prop goes to the free side: away from a partner or kid at the side, beside the named twin when Mom
        // stands in the middle, so it never covers a face
        const g = s.guest && s.guest !== "none" ? s.guest : "";
        const right = g.endsWith("_max") ? true : g.endsWith("_sam") ? false : s.twin === "Sam";
        const x = g ? (right ? 1700 : 220) : right ? 1530 : 390;
        const size = VEHICLES.has(s.prop ?? "") ? 300 : g ? 190 : 210;
        return <PropPop kind={s.prop} x={x} y={VEHICLES.has(s.prop ?? "") ? 965 - size * 0.42 : 640} t={t} at={H > 0 ? H : 0.3} size={size} />;
      })()}
    </Cam>
    {money && (!s.guest || s.guest === "none") ? (["Max", "Sam"] as const).map((n, k) => {
      const saver = n === p.saver;
      return <Bubble key={n} x={k ? 1530 : 390} tail={k ? -1 : 1} saver={saver} amount={usd(saver ? row.v : row.s)} icon={p.icon} s={pop(t, 1.0 + k * 0.15, 0.4)} t={t} />;
    }) : null}
    {H > 0 ? <Sticker x={960} y={170} text={s.sticker} t={t} at={H} size={56} fill={C.mustard} rot={-3} /> : null}
    </g>
  );
};

const Half: React.FC<{ name: string; x0: number; place: string; action: Action; react: Action; at: number; age: number; t: number; id: string; cup: string;
  guest?: string; prop?: string }> = ({ name, x0, place, action, react, at, age, t, id, cup, guest, prop }) => {
  const left = x0 === 0;
  return (
    <g>
      <defs><clipPath id={id}><rect x={left ? -400 : x0} y={-200} width={LW / 2 + 400} height={LH + 400} /></clipPath></defs>
      <g clipPath={`url(#${id})`}>
        <g transform={`translate(${x0 - 60}, -400)`}>
          <Place kind={place} t={t + (left ? 0 : 7)} />
          <Twin name={name} x={guest ? (left ? 420 : 660) : 540} y={1250} t={t} age={age} action={at > 0 ? react : action} from={at > 0 ? action : undefined} at={at} facing={left ? 1 : -1} cup={cup} />
          {guest ? <Twin name={guest} x={left ? 760 : 320} y={guest.startsWith("kid") ? 1130 : 1250} s={0.92} t={t} age={age} action="idle" facing={left ? -1 : 1} look={0.6} /> : null}
          {/* with a guest beside him, the prop floats above the two of them instead of over the guest */}
          <PropPop kind={prop} x={guest ? (left ? 590 : 490) : left ? 800 : 280} y={guest ? 560 : 880} t={t} at={at > 0 ? at : 0.3} size={guest ? 160 : 190} />
        </g>
      </g>
    </g>
  );
};

const Split: React.FC<SP> = ({ t, cue, s, p, dur }) => {
  const H = cue("hit", -1);
  const row = rowAt(p, s.age);
  const zig = `M ${LW / 2} -220 ${Array.from({ length: 30 }, (_, k) => `L ${LW / 2 + (k % 2 ? 8 : -8)} ${-200 + k * 48}`).join(" ")}`;
  const showMoney = s.chapterKind !== "cold_open" && s.age > 25;
  return (
    <g>
    <Cam x={H > 0 ? key(t, [[0, 960], [H, 960], [H + 0.5, s.react !== s.action ? 820 : s.react2 !== s.action2 ? 1100 : 960]]) : 960}
      y={key(t, [[0, 560], [dur, 540]])} z={H > 0 ? key(t, [[0, 1.0], [H, 1.01], [H + 0.5, 1.07]]) : key(t, [[0, 1.0], [dur, 1.04]])} t={t}>
      <Half name="Max" x0={0} place={s.place} action={s.action} react={s.react} at={H} age={s.age} t={t} id={`spl${Math.round(s.start * 10)}l`} cup={cupFor(p)}
        guest={s.guest?.endsWith("_max") || s.guest === "mom" ? s.guest : undefined} prop={s.twin === "Max" ? s.prop : undefined} />
      <Half name="Sam" x0={LW / 2} place={s.place2} action={s.action2} react={s.react2} at={H > 0 ? H + 0.08 : H} age={s.age} t={t} id={`spl${Math.round(s.start * 10)}r`} cup={cupFor(p)}
        guest={s.guest?.endsWith("_sam") ? s.guest : undefined} prop={s.twin !== "Max" ? s.prop : undefined} />
      <path d={zig} fill="none" stroke={C.ink} strokeWidth={20} strokeLinejoin="round" />
      <path d={zig} fill="none" stroke={C.white} strokeWidth={9} strokeLinejoin="round" />
    </Cam>
    {/* money chips and the sticker sit on the screen, not in the scene, so the camera push never moves them off it */}
    {showMoney ? (["Max", "Sam"] as const).map((n) => {
      const saver = n === p.saver, left = isMax(n);
      return <Chip key={n} x={left ? 70 : LW - 70} y={200} anchor={left ? "start" : "end"} role={saver ? "fund" : "habit"} amount={usd(saver ? row.v : row.s)}
        label={saver ? "in the fund" : "spent so far"} icon={saver ? "fund" : p.icon} s={pop(t, 0.2, 0.35)} />;
    }) : null}
    {H > 0 ? <Sticker x={960} y={showMoney ? 340 : 170} text={s.sticker} t={t} at={H} size={52} fill={C.mustard} rot={-3} /> : null}
    </g>
  );
};

const Mirror: React.FC<SP> = ({ t, cue, s, p, dur }) => {
  const M = cue("left", 0), S = cue("right", Math.min(dur * 0.35, 2)), F = cue("hit", dur * 0.7);
  const split = t < S - 0.15 ? 0 : ease((t - S + 0.15) / 0.4);
  const hit = t > F;
  const edge = lerp(LW + 200, LW / 2, split);
  const id = `mir${Math.round(s.start * 10)}`;
  const Panel: React.FC<{ name: string; place: string; cx: number }> = ({ name, place, cx }) => (
    <g>
      <WidePlace kind={place} t={t} s={1.5} floorY={1150} cx={cx} cover={1300} />
      <Twin name={name} x={cx} y={1180} s={1.45} t={t} age={s.age} action={s.react} from={s.action} at={F} facing={isMax(name) ? 1 : -1} cup={cupFor(p)} />
      {hit ? <InkText x={cx + (isMax(name) ? -150 : 150)} y={330} size={150} fill={C.mustard} opacity={pop(t, F, 0.25)}>!</InkText> : null}
    </g>
  );
  if (s.place === s.place2) {
    // one room: a seam down the middle would read as a glitch, so both twins stand in the same picture
    const hop = (at: number) => Math.min(1, Math.max(0, (t - at) / 0.35));
    return (
      <Cam x={960} y={540} z={hit ? 1 + 0.03 * Math.max(0, 1 - (t - F) / 0.3) : key(t, [[0, 1.0], [dur, 1.04]])} t={t}>
        <WidePlace kind={s.place} t={t} s={1.7} floorY={1150} />
        {(["Max", "Sam"] as const).map((n) => {
          const x = isMax(n) ? 520 : 1400, k = hop(isMax(n) ? M : S);
          return <g key={n} opacity={k}><Twin name={n} x={x} y={1160 - (1 - k) * 40} s={1.3} t={t} age={s.age} action={s.react} from={s.action} at={F} facing={isMax(n) ? 1 : -1} cup={cupFor(p)} /></g>;
        })}
        <Sticker x={960} y={130} text={s.sticker} t={t} at={F + 0.2} size={56} fill={C.mustard} rot={-3} />
      </Cam>
    );
  }
  return (
    <Cam x={960} y={540} z={hit ? 1 + 0.03 * Math.max(0, 1 - (t - F) / 0.3) : 1} t={t}>
      <defs>
        <clipPath id={`${id}l`}><polygon points={`-400,-400 ${edge + 60},-400 ${edge - 60},1500 -400,1500`} /></clipPath>
        <clipPath id={`${id}r`}><polygon points={`${edge + 60},-400 2400,-400 2400,1500 ${edge - 60},1500`} /></clipPath>
      </defs>
      <g clipPath={`url(#${id}l)`}><g transform={`translate(${-lerp(0, 480, split) + (t < M ? 0 : 0)}, 0)`}><Panel name="Max" place={s.place} cx={960} /></g></g>
      {split > 0 ? <g clipPath={`url(#${id}r)`}><g transform={`translate(${lerp(1400, 480, split)}, 0)`}><Panel name="Sam" place={s.place2} cx={960} /></g></g> : null}
      {split > 0 ? <line x1={edge + 60} y1={-400} x2={edge - 60} y2={1500} stroke={C.ink} strokeWidth={12} /> : null}
      <Sticker x={960} y={130} text={s.sticker} t={t} at={F + 0.2} size={56} fill={C.mustard} rot={-3} />
    </Cam>
  );
};

const CalendarShot: React.FC<SP> = ({ t, cue, s, p, dur }) => {
  const H = cue("hit", dur * 0.85);
  const k = ease(t / Math.max(0.6, H));
  const age = lerp(s.fromAge, s.age, k);
  const year = p.startYear + Math.floor(((p.startMonth ?? 1) - 1 + monthsAt(age)) / 12); // the calendar year at that month of the story
  const flipK = (age - Math.floor(age));
  return (
    <Cam x={960} y={540} z={key(t, [[0, 1.0], [H, 1.04], [H + 0.3, 1.0]])} t={t}>
      <Rays t={t * 3} color={C.navy} />
      <Twin name="Max" x={420} y={1000} s={0.95} t={t} age={age} action="idle" from="idle" at={H} />
      <Twin name="Sam" x={1500} y={1000} s={0.95} t={t} age={age} action={s.react2 === "idle" ? "shrug" : s.react2} from="idle" at={H + 0.1} facing={-1} />
      <g transform="translate(960, 520) rotate(-3)">
        <rect x={-260} y={-280} width={520} height={520} rx={30} fill={C.ink} opacity={0.35} transform="translate(12, 14)" />
        <rect x={-260} y={-280} width={520} height={520} rx={30} fill={C.white} stroke={C.ink} strokeWidth={9} />
        <rect x={-260} y={-280} width={520} height={130} rx={30} fill={C.red} stroke={C.ink} strokeWidth={9} />
        {[-150, 0, 150].map((x) => <rect key={x} x={x - 12} y={-310} width={24} height={60} rx={10} fill={C.paperShade} stroke={C.ink} strokeWidth={6} />)}
        <text y={-185} fontSize={60} fontFamily={display} textAnchor="middle" fill={C.white}>{`AGE ${Math.floor(age)}`}</text>
        <text y={110} fontSize={190} fontFamily={display} textAnchor="middle" fill={C.ink}>{year}</text>
        {t < H ? <g transform={`translate(0, ${-150 - flipK * 500}) rotate(${flipK * 40})`} opacity={1 - flipK}>
          <rect x={-250} y={0} width={500} height={380} rx={24} fill={C.white} stroke={C.ink} strokeWidth={6} />
        </g> : null}
      </g>
      <Sticker x={960} y={940} text={s.sticker} t={t} at={H} size={50} fill={C.mustard} rot={2} />
    </Cam>
  );
};

const Reveal: React.FC<SP> = ({ t, cue, s, p, dur }) => {
  const SP_ = cue("spent", dur * 0.25), F = cue("fund", dur * 0.6), H = cue("hit", -1);
  const spenderLeft = isMax(p.spender);
  const spendX = spenderLeft ? 500 : 1420, fundX = spenderLeft ? 1420 : 500;
  return (
    <Cam x={960} y={540} z={key(t, [[0, 1.0], [F + 1.4, 1.06], [dur, 1.08]])} t={t}>
      <WidePlace kind="stage" t={t} s={2.1} floorY={1150} />
      <rect x={-500} y={-500} width={LW + 1000} height={LH + 1000} fill={C.ink} opacity={0.25} />
      {t > SP_ - 0.2 ? <g transform={`translate(${spendX}, 230) scale(${pop(t, SP_ - 0.2)})`}>
        <rect x={-380} y={-120} width={760} height={230} rx={30} fill={C.white} stroke={C.ink} strokeWidth={8} />
        <text y={-60} fontSize={36} fontFamily={body} fontWeight={800} textAnchor="middle" fill={C.inkSoft}>{`${p.spender} spent`}</text>
        <text y={60} fontSize={120} fontFamily={display} textAnchor="middle" fill={C.red}>{usd(p.final.spentNum * ease((t - SP_ + 0.2) / 0.7))}</text>
        {p.final.spenderValueNum ? <g transform={`translate(0, ${150 + 200 * (1 - ease((t - F - 0.4) / 0.6))})`} opacity={clamp((t - F - 0.4) / 0.4, 0, 1)}>
          <rect x={-340} y={10} width={680} height={150} rx={26} fill={C.white} stroke={C.ink} strokeWidth={7} />
          <text y={58} fontSize={30} fontFamily={body} fontWeight={800} textAnchor="middle" fill={C.inkSoft}>{`...and ${p.spender}'s fund`}</text>
          <text y={135} fontSize={78} fontFamily={display} textAnchor="middle" fill={C.green}>{usd(p.final.spenderValueNum * ease((t - F - 0.4) / 1.0))}</text>
        </g> : null}
      </g> : null}
      {t > F - 0.2 ? <g transform={`translate(${fundX}, 230) scale(${pop(t, F - 0.2)})`}>
        <rect x={-380} y={-120} width={760} height={230} rx={30} fill={C.white} stroke={C.ink} strokeWidth={8} />
        <text y={-60} fontSize={36} fontFamily={body} fontWeight={800} textAnchor="middle" fill={C.inkSoft}>{`${p.saver}'s fund`}</text>
        <text y={60} fontSize={120} fontFamily={display} textAnchor="middle" fill={C.green}>{usd(p.final.valueNum * ease((t - F + 0.2) / 0.7))}</text>
        {p.final.valueToday ? <text y={150} fontSize={34} fontFamily={body} fontWeight={800} textAnchor="middle" fill={C.white} stroke={C.ink}
          strokeWidth={6} paintOrder="stroke" opacity={clamp((t - F - 0.8) / 0.4)}>{`about ${p.final.valueToday} in today's money`}</text> : null}
      </g> : null}
      <Twin name={p.spender} x={spendX} y={960} s={0.62} t={t} age={s.age} action={t > F + 1.4 ? s.react : s.action} from={s.action} at={F + 1.4} facing={spenderLeft ? 1 : -1} cup={cupFor(p)} />
      <Twin name={p.saver} x={fundX} y={960} s={0.62} t={t} age={s.age} action={t > F + 1.4 ? s.react2 : s.action2} from={s.action2} at={F + 1.4} facing={spenderLeft ? -1 : 1} cup={cupFor(p)} />
      {H > 0 ? <Burst x={960} y={640} text={s.sticker} t={t} at={H} /> : null}
    </Cam>
  );
};

const Title: React.FC<SP> = ({ t, cue, s, prevAge }) => {
  const S = cue("stamp", 0.9);
  const from = ageFrac(prevAge) > 0.05 ? prevAge : 25;
  const age = t < S ? lerp(from, 25, ease(t / Math.max(0.5, S - 0.1))) : 25;
  const rewinding = from > 25 && t < S;
  return (
    <Cam x={960} y={540} z={key(t, [[0, 1.12], [S, 1.0]])} t={t}>
      <Rays t={rewinding ? t * 6 : t} color={t < S ? C.navy : C.red} />
      {rewinding ? Array.from({ length: 6 }, (_, i) => <rect key={i} x={0} y={((t * 1400 + i * 190) % 1200) - 60} width={LW} height={14} fill="#fff" opacity={0.25} />) : null}
      {rewinding ? <InkText x={170} y={150} size={90} fill={C.white}>◀◀</InkText> : null}
      <Twin name="Max" x={t > S ? 420 : 800} y={1010} s={0.95} t={t} age={age} action={t > S ? "cheer" : "idle"} from="idle" at={S} />
      <Twin name="Sam" x={t > S ? 1500 : 1120} y={1010} s={0.95} t={t} age={age} action={t > S ? "cheer" : "idle"} from="idle" at={S} facing={-1} />
      {t > S ? (
        <g transform={`translate(960, 470) rotate(-4) scale(${pop(t, S, 0.3) * (1 + Math.max(0, 0.4 - (t - S)) * 0.8)})`}>
          <InkText x={0} y={-10} size={190} fill={C.white} stroke={22}>MONEY</InkText>
          <InkText x={0} y={170} size={190} fill={C.mustard} stroke={22}>TWINS</InkText>
        </g>
      ) : null}
    </Cam>
  );
};

const SHOTS: Record<string, React.FC<SP>> = {
  fork: Fork, pricetag: PriceTag, jar: JarShot, race: Race, bignumber: BigNumber, chart: PriceChart, money: MoneyShot,
  whatif: WhatIf, closeup: Closeup, together: Together, split: Split, mirror: Mirror, calendar: CalendarShot, reveal: Reveal, title: Title,
};

// ---------------------------------------------------------------- sound effects, from the cues
type Sfx = { at: number; name: string; vol: number };
const sfxFor = (s: Shot, p: TwinsLongProps): Sfx[] => {
  const dur = s.end - s.start;
  const at = (k: string, fallback: number) => s.start + (s.cueAt[k] !== undefined ? s.cueAt[k] - s.start : fallback);
  const has = (k: string) => s.cueAt[k] !== undefined;
  const out: Sfx[] = [];
  const add = (time: number, name: string, vol: number) => out.push({ at: time, name, vol });
  if (s.transition === "whip") add(s.start - LEAD - 0.1, "whoosh", 0.3);
  if (s.transition === "paper") add(s.start - LEAD, "whoosh", 0.18);
  switch (s.type) {
    case "fork": add(at("left", dur * 0.4), "boing", 0.35); add(at("right", dur * 0.7), "boing", 0.35); break;
    case "pricetag": add(at("hit", dur * 0.35) + 0.1, "kaching", 0.5); add(at("hit", dur * 0.35) + 0.1, "stamp", 0.35); break;
    case "jar": {
      const K = at("first", 0.6) - s.start, E = at("rest", Math.min(dur * 0.5, K + 1.5)) - s.start;
      [K, ...Array.from({ length: 11 }, (_, i) => E + 0.3 + (i * Math.max(1.5, dur - E - 0.9)) / 11)].forEach((d, i) => add(s.start + d + 0.5, "clink", i ? 0.22 : 0.4));
      break;
    }
    case "race": {
      const S = at("spent", dur * 0.25);
      for (let i = 0; i < 12; i++) add(S - 0.6 + (i * 0.9) / 12, "tick", 0.3);
      add(at("fund", dur * 0.7) + 1.0, "kaching", 0.45);
      break;
    }
    case "bignumber": {
      const n = at("number", dur * 0.3);
      for (let k = 0; k < 18; k++) add(n + k * 0.075, "tick", 0.22);
      add(n + 1.4, p.cards[s.card]?.tone === "habit" ? "dun" : "kaching", 0.5);
      if (has("react")) add(at("react", 0), "pop", 0.3);
      break;
    }
    case "chart": if (has("top")) add(at("top", 0) + 0.2, "slide", 0.35); if (has("drop")) add(at("drop", 0), "dun", 0.6); if (has("hit")) add(at("hit", 0), "pop", 0.3); break;
    case "money": add(at("hit", dur * 0.75), "kaching", 0.4); break;
    case "whatif": add(at("ghost", dur * 0.4), "whoosh", 0.25); add(at("number", dur * 0.75), "pop", 0.4); break;
    case "mirror": add(at("right", Math.min(dur * 0.35, 2)) - 0.15, "whoosh", 0.3); add(at("hit", dur * 0.7), "dun", 0.55); break;
    case "calendar": {
      const years = Math.max(1, Math.min(20, s.age - s.fromAge)), hit = at("hit", dur * 0.85) - s.start;
      for (let k = 1; k <= years; k++) add(s.start + (hit * k) / years, "tick", 0.35);
      break;
    }
    case "reveal": add(at("spent", dur * 0.25) + 1.2, "dun", 0.4); add(at("fund", dur * 0.6) + 1.4, "kaching", 0.6); if (has("hit")) add(at("hit", 0), "stamp", 0.45); break;
    case "title": add(s.start, "rewind", 0.4); add(at("stamp", 0.9), "stamp", 0.65); break;
    default: if (has("hit")) add(at("hit", 0), s.sticker ? "stamp" : "pop", 0.35);
  }
  return out.filter((x) => x.at >= 0);
};

// ---------------------------------------------------------------- overlays
const Subtitles: React.FC<{ groups: TwinsLongProps["captions"]; time: number }> = ({ groups, time }) => {
  const g = groups.find((c) => time >= c.start - 0.05 && time < c.end + 0.2);
  if (!g) return null;
  return (
    <div style={{ position: "absolute", left: 260, right: 260, bottom: 56, display: "flex", justifyContent: "center" }}>
      {/* a full line (up to two rows), small, like broadcast subtitles */}
      <div style={{ fontFamily: body, fontWeight: 800, fontSize: 38, lineHeight: 1.22, color: C.white, background: "rgba(31,43,37,0.82)",
        borderRadius: 12, padding: "6px 22px", textAlign: "center", maxWidth: 1100 }}>{g.text}</div>
    </div>
  );
};

const AgeRuler: React.FC<{ age: number; end: number }> = ({ age, end }) => {
  const X0 = 60, X1 = LW - 60, y = LH - 16, span = Math.max(1, end - 25);
  const px = X0 + (X1 - X0) * clamp((age - 25) / span);
  return (
    <g>
      <line x1={X0} x2={X1} y1={y} y2={y} stroke={C.ink} strokeWidth={14} strokeLinecap="round" opacity={0.5} />
      <line x1={X0} x2={px} y1={y} y2={y} stroke={C.green} strokeWidth={9} strokeLinecap="round" />
      {Array.from({ length: Math.floor(span / 5) + 1 }, (_, k) => 25 + k * 5).map((a) => <g key={a}>
        <circle cx={X0 + ((X1 - X0) * (a - 25)) / span} cy={y} r={6} fill={C.white} stroke={C.ink} strokeWidth={3} />
        <text x={X0 + ((X1 - X0) * (a - 25)) / span} y={y - 14} fontSize={22} fontFamily={body} fontWeight={800} textAnchor="middle" fill={C.ink} opacity={0.7}>{a}</text>
      </g>)}
      <circle cx={px} cy={y} r={11} fill={C.mustard} stroke={C.ink} strokeWidth={4} />
    </g>
  );
};

const ChapterTag: React.FC<{ ch: Chapter; n: number; k: number; p: TwinsLongProps }> = ({ ch, n, k }) => {
  const w = ch.title.length * 21 + 140;
  return (
    <g transform={`translate(${lerp(-w - 60, 40, ease(k))}, 26) rotate(-1)`}>
      <rect x={6} y={8} width={w} height={62} rx={14} fill={C.ink} opacity={0.3} />
      <rect x={0} y={0} width={w} height={62} rx={14} fill={C.white} stroke={C.ink} strokeWidth={5} />
      <circle cx={36} cy={31} r={20} fill={C.mustard} stroke={C.ink} strokeWidth={4} />
      <text x={36} y={42} fontSize={28} fontFamily={display} textAnchor="middle" fill={C.ink}>{n}</text>
      <text x={70} y={43} fontSize={32} fontFamily={display} fill={C.ink}>{ch.title.toUpperCase()}</text>
    </g>
  );
};

const EndCard: React.FC<{ k: number; p: TwinsLongProps }> = ({ k, p }) => (
  <g transform={`translate(960, ${lerp(1400, 540, ease(k))}) rotate(-2)`}>
    <rect x={-640} y={-220} width={1280} height={420} rx={36} fill={C.ink} opacity={0.35} transform="translate(12, 14)" />
    <rect x={-640} y={-220} width={1280} height={420} rx={36} fill={C.white} stroke={C.ink} strokeWidth={9} />
    <InkText x={0} y={-60} size={130} fill={C.green} stroke={14}>MONEY TWINS</InkText>
    <text y={40} fontSize={40} fontFamily={body} fontWeight={800} textAnchor="middle" fill={C.ink}>One hypothetical plan, real fund history.</text>
    <text y={110} fontSize={28} fontFamily={body} fontWeight={800} textAnchor="middle" fill={C.inkSoft}>{p.footer.length > 90 ? p.footer.slice(0, 90) + "…" : p.footer}</text>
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
  return (
    <g transform={`translate(0, ${(1 - e) * (LH + 60)}) rotate(${(1 - e) * 4}, ${LW / 2}, ${LH})`}>
      <rect x={-20} y={-30} width={LW + 40} height={LH + 60} fill={C.ink} opacity={0.35} />
      {children}
    </g>
  );
};

export const TwinsLong: React.FC<TwinsLongProps> = (p) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const time = frame / fps;
  SPAN_MONTHS = p.series.length || 240;
  const shots = p.shots;
  const sfx = React.useMemo(() => shots.flatMap((s) => sfxFor(s, p)), [shots, p]);
  if (!shots.length) return <AbsoluteFill style={{ backgroundColor: C.paper }} />;
  const vStart = (i: number) => (i === 0 ? 0 : shots[i].start - LEAD);
  const vEnd = (i: number) => (i === shots.length - 1 ? p.durationSec : vStart(i + 1) + (shots[i + 1].transition === "cut" ? 0 : TRANS));
  const visible = shots.map((_, i) => i).filter((i) => time >= vStart(i) && time < vEnd(i));
  const lastEnd = shots[shots.length - 1].end;
  const cur = shots[visible[visible.length - 1] ?? 0];
  const chapterNo = (ch: Chapter) => p.chapters.filter((c) => c.kind !== "cold_open" && c.start <= ch.start).length;
  const activeCh = p.chapters.find((c) => c.kind !== "cold_open" && time >= c.start - 0.1 && time < c.start + 4.5);
  return (
    <AbsoluteFill style={{ backgroundColor: C.paper }}>
      {p.audioSrc ? <Audio src={staticFile(p.audioSrc)} /> : null}
      {p.sfxDir ? sfx.map((x, i) => (
        <Sequence key={i} from={Math.max(0, Math.round(x.at * fps))} durationInFrames={Math.round(1.4 * fps)}>
          <Audio src={staticFile(`${p.sfxDir}/${x.name}${["", "1", "2"][i % 3]}.wav`)} volume={x.vol} />
        </Sequence>
      )) : null}
      <svg width={LW} height={LH} viewBox={`0 0 ${LW} ${LH}`} style={{ position: "absolute", inset: 0 }}>
        <Defs frame={frame} />
        {visible.map((i) => {
          const s = shots[i];
          const Comp = SHOTS[s.type] ?? Closeup;
          const t = time - s.start;
          const cue = (k: string, fallback: number) => (s.cueAt[k] !== undefined ? s.cueAt[k] - s.start : fallback);
          const k = i === 0 ? 1 : (time - vStart(i)) / TRANS;
          return (
            <Transition key={i} kind={s.transition} k={k} id={String(i)}>
              <TalkCtx.Provider value={{ talk: s.talk ?? [], shotStart: s.start, envelope: p.envelope, accents: s.accents ?? [], suit: !!s.suit }}>
                <g filter="url(#boil)"><Comp s={s} t={t} cue={cue} p={p} dur={s.end - s.start} prevAge={i > 0 ? shots[i - 1].age : 25} prev={i > 0 ? shots[i - 1] : undefined} /></g>
              </TalkCtx.Provider>
            </Transition>
          );
        })}
        {activeCh && !p.short ? <ChapterTag ch={activeCh} n={chapterNo(activeCh)} p={p}
          k={time < activeCh.start + 4 ? (time - activeCh.start + 0.1) / 0.5 : (activeCh.start + 4.5 - time) / 0.5} /> : null}
        {time > lastEnd + 0.1 && !p.short ? <rect width={LW} height={LH} fill={C.ink} opacity={0.4 * clamp((time - lastEnd) / 0.6)} /> : null}
        {time > lastEnd + 0.1 && !p.short ? <EndCard k={(time - lastEnd - 0.1) / 0.6} p={p} /> : null}
        {cur.type !== "title" && !p.short ? <AgeRuler age={cur.age} end={p.endAge} /> : null}
        <rect width={LW} height={LH} fill="url(#vignette)" opacity={0.6} />
      </svg>
      {!p.short ? <Subtitles groups={p.captions} time={time} /> : null}
      {p.isDemo && !p.short ? (
        <div style={{ position: "absolute", right: 30, top: 34, fontFamily: display, fontSize: 30, color: C.white, background: "rgba(236,106,72,0.85)",
          padding: "4px 16px", borderRadius: 10, rotate: "3deg" }}>DEMO DATA · NOT FOR PUBLISHING</div>
      ) : null}
    </AbsoluteFill>
  );
};

export function wrap(text: string, max: number): string[] {
  const lines: string[] = [];
  for (const w of text.split(/\s+/)) {
    const last = lines[lines.length - 1];
    if (last && (last + " " + w).length <= max) lines[lines.length - 1] = last + " " + w;
    else lines.push(w);
  }
  return lines;
}
