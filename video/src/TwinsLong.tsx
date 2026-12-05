// "Money Twins" long videos (1920x1080): one money decision, followed from 25 to 45 in chapters.
// The script is a list of beats; each beat is one picture while its narration plays:
//   scene  - the twins side by side, Max on the left and Sam on the right, each in his own place doing something
//   chart  - the fund and the spending, drawn up to the beat's age
//   ledger - both twins' totals at the beat's age
//   card   - one big number from props.cards (computed in studio/twinslong.py)
// plus a title card after the cold open and a paper banner at the start of each chapter. Beats slide in like paper
// sheets; small subtitles are burned in at the bottom. Every figure comes from the props; nothing here invents one.
import { Audio } from "@remotion/media";
import React from "react";
import { AbsoluteFill, staticFile, useCurrentFrame, useVideoConfig } from "remotion";
import "./fonts";
import { Action, Character } from "./Character";
import { Obj } from "./Objects";
import { FLOOR, Place } from "./Places";
import { C, Defs, InkText, body, clamp, display, ease, mix, pop } from "./theme";

export const LW = 1920;
export const LH = 1080;

type Word = { text: string; start: number; end: number };
type Caption = { text: string; start: number; end: number; words: Word[] };
type Point = { d: string; v: number; p: number; s: number };
type Card = { label: string; value: string; tone: "fund" | "habit" | "neutral"; icon: string };
export type Beat = {
  kind: string; start: number; end: number; chapter: number; chapterTitle: string; first: boolean;
  visual: string; age: number; card: string; maxPlace: string; samPlace: string; maxAction: Action; samAction: Action;
};

export type TwinsLongProps = {
  channelName: string;
  title: string;
  thumbText: string;
  isDemo: boolean;
  audioSrc: string;
  durationSec: number;
  segments: Beat[];
  chapterCount: number;
  captions: Caption[];
  saver: string;
  spender: string;
  icon: string;
  habitScene?: string;
  spendLabel: string;
  saveLabel: string;
  spendPerMonth: string;
  investPerMonth: string;
  startAge: number;
  startYear: number;
  endAge: number;
  series: Point[];
  cards: Record<string, Card>;
  final: { value: string; putIn: string; spent: string; valueNum: number; spentNum: number };
  fall: { label: string; date: string } | null;
  footer: string;
};

const SLIDE = 0.35;
const BANNER = 3.2;
export const TWIN: Record<string, string> = { Max: C.blue, Sam: C.mustard };
const TONE = { fund: C.green, habit: C.red, neutral: C.navy };
export const usd = (v: number) => `$${Math.round(v).toLocaleString("en-US")}`;

export const atAge = (p: TwinsLongProps, age: number, k: "v" | "p" | "s") => {
  const m = Math.round((age - p.startAge) * 12);
  if (m <= 0) return 0;
  return p.series[Math.min(p.series.length - 1, m - 1)][k];
};

/** The calendar year of the month the twins reach `age` (the data month, so the tag matches the numbers). */
export const yearAt = (p: TwinsLongProps, age: number) => {
  const m = Math.round((age - p.startAge) * 12);
  return m <= 0 ? p.startYear : Number(p.series[Math.min(p.series.length - 1, m - 1)].d.slice(0, 4));
};

/** Paper with slowly turning rays, 1920x1080. */
export const Rays: React.FC<{ t: number; color: string; cx?: number; cy?: number }> = ({ t, color, cx = LW / 2, cy = LH / 2 }) => (
  <g>
    <rect width={LW} height={LH} fill={color} />
    <g transform={`translate(${cx}, ${cy}) rotate(${t * 5})`}>
      {Array.from({ length: 22 }, (_, i) => (
        <path key={i} d="M 0 0 L -150 -1500 L 150 -1500 Z" transform={`rotate(${(i * 360) / 22})`} fill="#fff" opacity={0.13} />
      ))}
    </g>
    <rect width={LW} height={LH} filter="url(#grain)" />
  </g>
);

/** A ledger of lines on paper, the backdrop of the chart and ledger beats. */
export const Ledger: React.FC = () => (
  <g>
    <rect width={LW} height={LH} fill={C.paper} />
    {Array.from({ length: 20 }, (_, i) => <line key={i} x1={0} x2={LW} y1={i * 56} y2={i * 56} stroke={C.paperShade} strokeWidth={2} opacity={0.55} />)}
    <line x1={150} x2={150} y1={0} y2={LH} stroke={C.red} strokeWidth={3} opacity={0.35} />
    <rect width={LW} height={LH} filter="url(#grain)" />
  </g>
);

/** One twin in his own half: place, character, name tag. */
export const Half: React.FC<{ name: string; x0: number; place: string; action: Action; ageFrac: number; t: number; i: number }> = (
  { name, x0, place, action, ageFrac, t, i }) => {
  const left = x0 === 0;
  const dx = action === "walk" ? Math.sin(t * 1.3 + (left ? 0 : 2)) * 40 : 0;
  return (
    <g>
      <defs><clipPath id={`h${i}${left ? "l" : "r"}`}><rect x={x0} y={0} width={LW / 2} height={LH} /></clipPath></defs>
      <g clipPath={`url(#h${i}${left ? "l" : "r"})`}>
        <g transform={`translate(${x0 - 60}, -400)`}>
          <Place kind={place} t={t + (left ? 0 : 7)} />
          <g transform={`translate(${540 + dx}, ${FLOOR}) scale(${0.97 + 0.03 * pop(t, 0.05, 0.4)})`}>
            <Character name={name} action={action} age={ageFrac} t={t + (left ? 0 : 1.3)} facing={left ? 1 : -1} />
          </g>
        </g>
      </g>
    </g>
  );
};

export const NameTag: React.FC<{ name: string; x: number; y: number; s: number; rot: number }> = ({ name, x, y, s, rot }) => (
  <g transform={`translate(${x}, ${y}) rotate(${rot}) scale(${s})`}>
    <rect x={-90} y={-34} width={180} height={68} rx={20} fill={C.ink} opacity={0.35} transform="translate(5, 7)" />
    <rect x={-90} y={-34} width={180} height={68} rx={20} fill={C.white} stroke={C.ink} strokeWidth={6} />
    <text y={20} fontSize={52} fontFamily={display} textAnchor="middle" fill={TWIN[name] ?? C.blue} stroke={C.ink} strokeWidth={3} paintOrder="stroke">{name.toUpperCase()}</text>
  </g>
);

/** Money chip in a top corner of a half: what this twin has in the fund, or has spent, at this age. */
export const Chip: React.FC<{ x: number; anchor: "start" | "end"; role: "fund" | "habit"; amount: string; label: string; icon: string; s: number }> = (
  { x, anchor, role, amount, label, icon, s }) => {
  const w = Math.max(300, amount.length * 34 + 170);
  const x0 = anchor === "start" ? x : x - w;
  const color = role === "fund" ? C.green : C.red;
  return (
    <g transform={`translate(${x0 + w / 2}, 150) scale(${s}) translate(${-w / 2}, 0)`}>
      <rect x={6} y={-62} width={w} height={124} rx={24} fill={C.ink} opacity={0.35} />
      <rect x={0} y={-70} width={w} height={124} rx={24} fill={C.white} stroke={C.ink} strokeWidth={6} />
      <g transform="translate(62, -8)"><circle r={44} fill={C.paper} stroke={C.ink} strokeWidth={5} /><Obj kind={icon} size={70} color={role === "fund" ? C.green : undefined} /></g>
      <text x={122} y={-24} fontSize={26} fontFamily={body} fontWeight={800} fill={C.inkSoft}>{label}</text>
      <text x={120} y={36} fontSize={60} fontFamily={display} fill={color} stroke={C.ink} strokeWidth={3} paintOrder="stroke" style={{ fontVariantNumeric: "tabular-nums" }}>{amount}</text>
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
    <text x={-54} y={32} fontSize={58} fontFamily={display} fill={saver ? C.green : C.red} stroke={C.ink} strokeWidth={3} paintOrder="stroke"
      style={{ fontVariantNumeric: "tabular-nums" }}>{amount}</text>
  </g>
);

/** The twins side by side; the saver's fund and the spender's spending roll up to this beat's age. */
const SceneBeat: React.FC<{ p: TwinsLongProps; b: Beat; prevAge: number; i: number; t: number }> = ({ p, b, prevAge, i, t }) => {
  const roll = ease((t - 0.1) / 1.0);
  const age = prevAge + (b.age - prevAge) * roll;
  const ageFrac = clamp((age - p.startAge) / (p.endAge - p.startAge));
  const dur = Math.max(0.5, b.end - b.start);
  const push = 1 + 0.035 * clamp(t / dur);
  const val = (k: "v" | "s") => atAge(p, prevAge, k) + (atAge(p, b.age, k) - atAge(p, prevAge, k)) * roll;
  const twins = [{ name: "Max", x0: 0, place: b.maxPlace, action: b.maxAction }, { name: "Sam", x0: LW / 2, place: b.samPlace, action: b.samAction }];
  const showMoney = b.kind !== "cold_open" && b.age > p.startAge;
  if (b.maxPlace === b.samPlace) {
    // together: one shared place across the frame, money in thought bubbles
    return (
      <g>
        <g transform={`translate(${LW / 2}, ${LH * 0.55}) scale(${push}) translate(${-LW / 2}, ${-LH * 0.55})`} filter="url(#boil)">
          <g transform="translate(0, -1180) scale(1.7778)"><Place kind={b.maxPlace} t={t} /></g>
          {twins.map((tw, k) => {
            const dx = tw.action === "walk" ? Math.sin(t * 1.3 + k * 2) * 40 : 0;
            return (
              <g key={tw.name} transform={`translate(${(k ? 1280 : 640) + dx}, 955) scale(${0.95 + 0.03 * pop(t, 0.05, 0.4)})`}>
                <Character name={tw.name} action={tw.action} age={ageFrac} t={t + k * 1.3} facing={k ? -1 : 1} cup={p.icon === "party" ? "party" : "coffee"} />
              </g>
            );
          })}
        </g>
        {showMoney ? twins.map((tw, k) => {
          const saver = tw.name === p.saver;
          return <Bubble key={tw.name} x={k ? 1520 : 400} tail={k ? -1 : 1} saver={saver} amount={usd(val(saver ? "v" : "s"))} icon={p.icon} s={pop(t, 0.2 + k * 0.15, 0.4)} t={t} />;
        }) : twins.map((tw, k) => <NameTag key={tw.name} name={tw.name} x={k ? 1280 : 640} y={430} s={pop(t, 0.15 + k * 0.12, 0.4)} rot={k ? 3 : -3} />)}
        <AgeTag age={age} year={yearAt(p, age)} s={pop(t, 0, 0.3)} />
      </g>
    );
  }
  return (
    <g>
      <g transform={`translate(${LW / 2}, ${LH * 0.55}) scale(${push}) translate(${-LW / 2}, ${-LH * 0.55})`}>
        <g filter="url(#boil)">
          {twins.map((tw) => <Half key={tw.name} {...tw} ageFrac={ageFrac} t={t} i={i} />)}
          <path d={`M ${LW / 2} -20 ${Array.from({ length: 24 }, (_, k) => `L ${LW / 2 + (k % 2 ? 8 : -8)} ${k * 48}`).join(" ")} L ${LW / 2} ${LH + 20}`}
            fill="none" stroke={C.ink} strokeWidth={20} strokeLinejoin="round" />
          <path d={`M ${LW / 2} -20 ${Array.from({ length: 24 }, (_, k) => `L ${LW / 2 + (k % 2 ? 8 : -8)} ${k * 48}`).join(" ")} L ${LW / 2} ${LH + 20}`}
            fill="none" stroke={C.white} strokeWidth={9} strokeLinejoin="round" />
        </g>
      </g>
      {twins.map((tw) => (
        <NameTag key={tw.name} name={tw.name} x={tw.x0 + 480} y={918} s={pop(t, 0.15 + (tw.x0 ? 0.12 : 0), 0.4)} rot={tw.x0 ? 3 : -3} />
      ))}
      {showMoney ? twins.map((tw) => {
        const saver = tw.name === p.saver;
        const left = tw.x0 === 0;
        return (
          <Chip key={tw.name} x={left ? 40 : LW - 40} anchor={left ? "start" : "end"} role={saver ? "fund" : "habit"}
            amount={usd(val(saver ? "v" : "s"))} label={saver ? "in the fund" : "spent so far"}
            icon={saver ? "fund" : p.icon} s={0.92 + 0.08 * pop(t, 0.05, 0.35)} />
        );
      }) : null}
      <AgeTag age={age} year={yearAt(p, age)} s={pop(t, 0, 0.3)} />
    </g>
  );
};

export const AgeTag: React.FC<{ age: number; year: number; s: number }> = ({ age, year, s }) => {
  const text = `${year} · AGE ${Math.round(age)}`;
  return (
    <g transform={`translate(${LW / 2}, 74) rotate(-1.5) scale(${0.9 + 0.1 * s})`}>
      <rect x={-200} y={-38} width={400} height={76} rx={22} fill={C.ink} opacity={0.35} transform="translate(5, 7)" />
      <rect x={-200} y={-38} width={400} height={76} rx={22} fill={C.white} stroke={C.ink} strokeWidth={6} />
      <g transform="translate(-150, 0)"><Obj kind="calendar" size={54} color={C.green} /></g>
      <text x={30} y={17} fontSize={46} fontFamily={display} textAnchor="middle" fill={C.ink} style={{ fontVariantNumeric: "tabular-nums" }}>{text}</text>
    </g>
  );
};

/** The fund (green), the spending (coral) and what went in (dashed), drawn to the beat's age. */
const ChartBeat: React.FC<{ p: TwinsLongProps; b: Beat; prevAge: number; t: number }> = ({ p, b, prevAge, t }) => {
  const n = p.series.length;
  const X0 = 210, X1 = 1700, Y0 = 210, Y1 = 830;
  const months = (a: number) => Math.max(1, Math.min(n, Math.round((a - p.startAge) * 12)));
  const from = months(Math.min(prevAge, b.age)), to = months(b.age);
  const upto = Math.max(1, Math.round(from + (to - from) * ease((t - 0.2) / 1.6))) - 1;
  // zoom on the years so far (at least 3), so an early chart is not a dot in a corner
  const span = Math.min(n, Math.max(36, Math.round(to * 1.12)));
  let top = 1;
  for (let j = 0; j < span; j++) top = Math.max(top, p.series[j].v, p.series[j].s);
  const yMax = top * 1.12;
  const px = (j: number) => X0 + ((X1 - X0) * j) / (span - 1);
  const py = (v: number) => Y1 - ((Y1 - Y0) * v) / yMax;
  const line = (k: "v" | "p" | "s") => {
    let d = "";
    for (let j = 0; j <= upto; j++) d += `${d ? "L" : "M"}${px(j).toFixed(1)},${py(p.series[j][k]).toFixed(1)}`;
    return d;
  };
  const ink = { fill: "none", stroke: C.ink, strokeLinecap: "round" as const, strokeLinejoin: "round" as const };
  const pt = p.series[upto];
  const yearStarts = Array.from({ length: span }, (_, j) => j).filter((j) => j === 0 || p.series[j].d.slice(0, 4) !== p.series[j - 1].d.slice(0, 4));
  const step = Math.ceil(yearStarts.length / 6);
  const ticks = yearStarts.filter((_, k) => k % step === 0);
  const fallX = p.fall ? p.series.findIndex((s) => s.d >= p.fall!.date) : -1;
  return (
    <g>
      <Ledger />
      <g transform={`translate(${LW / 2}, ${LH / 2}) scale(${0.94 + 0.06 * pop(t, 0, 0.4)}) translate(${-LW / 2}, ${-LH / 2})`}>
        <rect x={130} y={150} width={1660} height={790} rx={30} fill={C.ink} opacity={0.3} transform="translate(8, 10)" />
        <rect x={130} y={150} width={1660} height={790} rx={30} fill={C.white} stroke={C.ink} strokeWidth={7} />
        {[0.25, 0.5, 0.75, 1].map((k) => <line key={k} x1={X0} x2={X1} y1={Y1 - (Y1 - Y0) * k} y2={Y1 - (Y1 - Y0) * k} stroke={C.ink} strokeWidth={2} opacity={0.12} />)}
        <line x1={X0} x2={X1} y1={Y1} y2={Y1} stroke={C.ink} strokeWidth={5} />
        {ticks.map((j) => (
          <g key={j}>
            <line x1={px(j)} x2={px(j)} y1={Y1} y2={Y1 + 12} stroke={C.ink} strokeWidth={4} />
            <text x={px(j)} y={Y1 + 50} fontSize={34} fontFamily={body} fontWeight={800} textAnchor="middle" fill={C.inkSoft}>{p.series[j].d.slice(0, 4)}</text>
          </g>
        ))}
        {fallX >= 0 && fallX <= upto && p.fall ? (
          <g transform={`translate(${px(fallX)}, ${py(p.series[fallX].v) - 70}) rotate(-6) scale(${pop(t, 0.4)})`}>
            <rect x={-130} y={-36} width={260} height={66} rx={14} fill={C.white} stroke={C.red} strokeWidth={6} />
            <text y={14} fontSize={40} fontFamily={display} textAnchor="middle" fill={C.red}>{p.fall.label}</text>
          </g>
        ) : null}
        <path d={line("p")} {...ink} strokeWidth={5} strokeDasharray="12 12" opacity={0.7} />
        <path d={line("s")} {...ink} strokeWidth={20} />
        <path d={line("s")} fill="none" stroke={C.red} strokeWidth={11} strokeLinecap="round" strokeLinejoin="round" />
        <path d={line("v")} {...ink} strokeWidth={20} />
        <path d={line("v")} fill="none" stroke={C.green} strokeWidth={11} strokeLinecap="round" strokeLinejoin="round" />
        {(["v", "s"] as const).map((k) => (
          <g key={k}>
            <circle cx={px(upto)} cy={py(pt[k])} r={15} fill={k === "v" ? C.green : C.red} stroke={C.ink} strokeWidth={5} />
            <text x={Math.min(px(upto) + 26, X1 - 10)} y={py(pt[k]) + (k === "v" ? -22 : 44)} fontSize={44} fontFamily={display}
              fill={k === "v" ? C.green : C.red} stroke={C.ink} strokeWidth={3} paintOrder="stroke" textAnchor={px(upto) > X1 - 260 ? "end" : "start"}>{usd(pt[k])}</text>
          </g>
        ))}
        <g fontFamily={body} fontWeight={800} fontSize={32}>
          <rect x={220} y={180} width={34} height={14} rx={7} fill={C.green} stroke={C.ink} strokeWidth={3} />
          <text x={266} y={196} fill={C.ink}>{p.saver}'s fund</text>
          <rect x={560} y={180} width={34} height={14} rx={7} fill={C.red} stroke={C.ink} strokeWidth={3} />
          <text x={606} y={196} fill={C.ink}>{p.spender}'s spending</text>
          <line x1={950} x2={990} y1={188} y2={188} stroke={C.ink} strokeWidth={5} strokeDasharray="10 8" />
          <text x={1004} y={196} fill={C.inkSoft}>what {p.saver} put in</text>
        </g>
      </g>
      <AgeTag age={b.age} year={yearAt(p, b.age)} s={1} />
    </g>
  );
};

/** Both twins' totals at the beat's age, as two ledger cards with the twins beside them. */
const LedgerBeat: React.FC<{ p: TwinsLongProps; b: Beat; t: number }> = ({ p, b, t }) => {
  const ageFrac = clamp((b.age - p.startAge) / (p.endAge - p.startAge));
  const rows = [
    { name: p.saver, color: C.green, big: usd(atAge(p, b.age, "v")), note: `in the fund · ${usd(atAge(p, b.age, "p"))} put in`, chip: "index fund", icon: "fund", action: "count" as Action },
    { name: p.spender, color: C.red, big: usd(atAge(p, b.age, "s")), note: "spent so far", chip: p.spendLabel, icon: p.icon, action: "shrug" as Action },
  ];
  const left = (name: string) => name === "Max";
  return (
    <g>
      <Rays t={t} color={mix(C.paper, C.sage, 0.35)} />
      {rows.map((r, k) => {
        const lx = left(r.name) ? 120 : LW / 2 + 60;
        const s = pop(t, 0.1 + k * 0.2, 0.45);
        return (
          <g key={r.name} transform={`translate(${lx + 400}, 560) scale(${s}) translate(${-(lx + 400)}, -560)`}>
            <g filter="url(#boil)" transform={`translate(${lx + (left(r.name) ? 110 : 690)}, 900) scale(0.62)`}>
              <Character name={r.name} action={r.action} age={ageFrac} t={t + k} facing={left(r.name) ? 1 : -1} cup={p.icon === "party" ? "party" : "coffee"} />
            </g>
            <g transform={`translate(${lx + (left(r.name) ? 250 : 0)}, 330)`}>
              <rect x={8} y={10} width={540} height={330} rx={30} fill={C.ink} opacity={0.35} />
              <rect width={540} height={330} rx={30} fill={C.white} stroke={C.ink} strokeWidth={7} />
              <text x={36} y={78} fontSize={64} fontFamily={display} fill={TWIN[r.name]} stroke={C.ink} strokeWidth={3} paintOrder="stroke">{r.name}</text>
              <g transform="translate(470, 56)"><circle r={46} fill={C.paper} stroke={C.ink} strokeWidth={5} /><Obj kind={r.icon} size={74} color={r.icon === "fund" ? C.green : undefined} /></g>
              <text x={36} y={200} fontSize={104} fontFamily={display} fill={r.color} stroke={C.ink} strokeWidth={4} paintOrder="stroke" style={{ fontVariantNumeric: "tabular-nums" }}>{r.big}</text>
              <text x={36} y={272} fontSize={32} fontFamily={body} fontWeight={800} fill={C.inkSoft}>{r.note}</text>
            </g>
          </g>
        );
      })}
      <AgeTag age={b.age} year={yearAt(p, b.age)} s={1} />
    </g>
  );
};

/** One big number from props.cards. */
const CardBeat: React.FC<{ p: TwinsLongProps; b: Beat; t: number }> = ({ p, b, t }) => {
  const c = p.cards[b.card];
  if (!c) return <Ledger />;
  const color = TONE[c.tone] ?? C.navy;
  const s = t < 0.3 ? 2.0 - 1.0 * ease(t / 0.3) : 1;
  const shake = t > 0.3 && t < 0.5 ? Math.sin(t * 90) * 6 : 0;
  const twin = c.tone === "habit" ? p.spender : p.saver;
  const action: Action = c.tone === "habit" ? (c.value.startsWith("−") ? "worry" : "shrug") : "cheer";
  const valueSize = c.value.length > 9 ? 190 : 230;
  return (
    <g>
      <g filter="url(#boil)"><Rays t={t} color={color} /></g>
      <g transform={`translate(${LW / 2 + 160 + shake}, 520) rotate(-3) scale(${s})`} opacity={Math.min(1, t * 5)}>
        <rect x={-640} y={-260} width={1280} height={520} rx={40} fill={C.ink} opacity={0.35} transform="translate(10, 12)" />
        <rect x={-640} y={-260} width={1280} height={520} rx={40} fill={C.paper} stroke={C.ink} strokeWidth={10} />
        <rect x={-608} y={-228} width={1216} height={456} rx={28} fill="none" stroke={color} strokeWidth={10} strokeDasharray="38 14" />
        <text x={0} y={-130} fontSize={50} fontFamily={body} fontWeight={800} textAnchor="middle" fill={C.inkSoft}>{c.label}</text>
        <text x={0} y={110} fontSize={valueSize} fontFamily={display} textAnchor="middle" fill={color} stroke={C.ink} strokeWidth={8} paintOrder="stroke"
          style={{ fontVariantNumeric: "tabular-nums" }}>{c.value}</text>
      </g>
      <g filter="url(#boil)" transform={`translate(250, 1060) scale(0.95)`}>
        <Character name={twin} action={action} age={clamp((b.age - p.startAge) / (p.endAge - p.startAge))} t={t} />
      </g>
      <g transform={`translate(${LW - 170}, 870) rotate(${Math.sin(t * 2) * 6}) scale(${pop(t, 0.35)})`}>
        <circle r={110} fill={C.white} stroke={C.ink} strokeWidth={7} />
        <Obj kind={c.icon} size={150} t={t} color={c.icon === "fund" ? C.green : undefined} />
      </g>
    </g>
  );
};

/** The title card after the cold open. */
const TitleBeat: React.FC<{ p: TwinsLongProps; t: number }> = ({ p, t }) => {
  const lines = wrap(p.title.toUpperCase(), 26);
  return (
    <g>
      <g filter="url(#boil)"><Rays t={t} color={C.green} /></g>
      <g filter="url(#boil)">
        <g transform={`translate(260, 1080) scale(${0.9 + 0.1 * pop(t, 0.1)})`}><Character name="Max" action="cheer" t={t} /></g>
        <g transform={`translate(${LW - 260}, 1080) scale(${0.9 + 0.1 * pop(t, 0.25)})`}><Character name="Sam" action="cheer" t={t + 1} facing={-1} /></g>
      </g>
      <g transform={`translate(${LW / 2}, 0) scale(${pop(t, 0, 0.45)})`}>
        <InkText x={0} y={300} size={150} fill={C.white} stroke={16} letterSpacing={4}>MONEY <tspan fill={C.mustard}>TWINS</tspan></InkText>
        {lines.map((l, k) => <InkText key={k} x={0} y={480 + k * 96} size={78} fill={C.white} stroke={12}>{l}</InkText>)}
      </g>
    </g>
  );
};

/** Paper banner with the chapter's number and title, at the start of each chapter. */
const ChapterBanner: React.FC<{ p: TwinsLongProps; b: Beat; t: number; number: number }> = ({ p, b, t, number }) => {
  if (t > BANNER) return null;
  const inn = ease(t / 0.4), out = ease((t - BANNER + 0.4) / 0.4);
  const y = -200 + 440 * inn - 440 * out;
  const head = b.kind === "ending" ? "THE RESULT" : `CHAPTER ${number}`;
  const score = b.age > p.startAge
    ? `${p.saver}'s fund ${usd(atAge(p, b.age, "v"))} · ${p.spender} spent ${usd(atAge(p, b.age, "s"))}` : "";
  const w = Math.max(760, b.chapterTitle.length * 34 + 160, score.length * 17 + 120);
  return (
    <g transform={`translate(${LW / 2}, ${y}) rotate(-1.5)`}>
      <rect x={-w / 2 + 8} y={-80} width={w} height={170} rx={26} fill={C.ink} opacity={0.35} />
      <rect x={-w / 2} y={-90} width={w} height={170} rx={26} fill={C.paper} stroke={C.ink} strokeWidth={7} />
      <rect x={-w / 2 + 20} y={-70} width={w - 40} height={130} rx={18} fill="none" stroke={C.green} strokeWidth={5} strokeDasharray="24 10" />
      <text y={-28} fontSize={34} fontFamily={body} fontWeight={800} textAnchor="middle" fill={C.green} letterSpacing={6}>{head}</text>
      <text y={44} fontSize={66} fontFamily={display} textAnchor="middle" fill={C.ink}>{b.chapterTitle}</text>
      {score ? (
        <g transform="translate(0, 118)">
          <rect x={-(score.length * 17 + 60) / 2} y={-30} width={score.length * 17 + 60} height={56} rx={16} fill={C.ink} />
          <text y={9} fontSize={30} fontFamily={body} fontWeight={800} textAnchor="middle" fill={C.white} style={{ fontVariantNumeric: "tabular-nums" }}>{score}</text>
        </g>
      ) : null}
    </g>
  );
};

/** Thin age ruler along the bottom edge: 25 to 45, filled up to the current age. */
const Progress: React.FC<{ p: TwinsLongProps; age: number }> = ({ p, age }) => {
  const X0 = 60, X1 = LW - 60, y = LH - 10;
  const px = (a: number) => X0 + ((X1 - X0) * (a - p.startAge)) / (p.endAge - p.startAge);
  return (
    <g>
      <line x1={X0} x2={X1} y1={y} y2={y} stroke={C.ink} strokeWidth={12} strokeLinecap="round" opacity={0.55} />
      <line x1={X0} x2={px(age)} y1={y} y2={y} stroke={C.green} strokeWidth={8} strokeLinecap="round" />
      {Array.from({ length: (p.endAge - p.startAge) / 5 + 1 }, (_, k) => (
        <circle key={k} cx={px(p.startAge + k * 5)} cy={y} r={5} fill={C.white} stroke={C.ink} strokeWidth={2} />
      ))}
      <circle cx={px(age)} cy={y} r={10} fill={C.mustard} stroke={C.ink} strokeWidth={4} />
    </g>
  );
};

/** Small burned-in subtitles at the bottom. */
const Subtitles: React.FC<{ groups: Caption[]; time: number }> = ({ groups, time }) => {
  const g = groups.find((c) => time >= c.start - 0.05 && time < c.end + 0.2);
  if (!g) return null;
  return (
    <div style={{ position: "absolute", left: 200, right: 200, bottom: 34, display: "flex", justifyContent: "center" }}>
      <div style={{ fontFamily: body, fontWeight: 800, fontSize: 40, lineHeight: 1.25, color: C.white, background: "rgba(31,43,37,0.78)",
        borderRadius: 14, padding: "6px 22px", textAlign: "center" }}>{g.text}</div>
    </div>
  );
};

export const TwinsLong: React.FC<TwinsLongProps> = (p) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const time = frame / fps;
  const segs = p.segments;
  const si = Math.max(0, segs.findIndex((s, i) => time >= s.start && (i === segs.length - 1 || time < segs[i + 1].start)));
  const visible = [si - 1, si].filter((i) => i >= 0 && (i === si || time < segs[si].start + SLIDE));
  const chapterNumber = (b: Beat) => {
    let n = 0;
    for (const s of segs) if (s.first && s.kind === "chapter") { n++; if (s === b) return n; }
    return n;
  };
  const chapterStart = (() => {
    for (let k = si; k >= 0; k--) if (segs[k].first) return segs[k];
    return undefined;
  })();
  const prevAge = (i: number) => (i > 0 && segs[i - 1].kind !== "title" ? segs[i - 1].age : segs[i].age);

  const beat = (i: number, t: number) => {
    const b = segs[i];
    if (b.kind === "title") return <TitleBeat p={p} t={t} />;
    if (b.visual === "chart") return <ChartBeat p={p} b={b} prevAge={prevAge(i)} t={t} />;
    if (b.visual === "ledger") return <LedgerBeat p={p} b={b} t={t} />;
    if (b.visual === "card") return <CardBeat p={p} b={b} t={t} />;
    return <SceneBeat p={p} b={b} prevAge={prevAge(i)} i={i} t={t} />;
  };

  return (
    <AbsoluteFill style={{ background: C.ink, fontFamily: body, color: C.ink }}>
      {p.audioSrc ? <Audio src={staticFile(p.audioSrc)} /> : null}
      <svg width={LW} height={LH} style={{ position: "absolute", inset: 0 }}>
        <Defs frame={frame} />
        {visible.map((i) => {
          const t = time - segs[i].start;
          const enter = i === 0 ? 1 : ease(t / SLIDE);
          const dir = i % 3;
          const dx = dir === 0 ? LW * (1 - enter) : dir === 1 ? -LW * (1 - enter) : 0;
          const dy = dir === 2 ? LH * (1 - enter) : 0;
          return (
            <g key={i} transform={`translate(${dx}, ${dy}) rotate(${(1 - enter) * (dir === 1 ? -3 : 3)}, ${LW / 2}, ${LH / 2})`}>
              <svg width={LW} height={LH} overflow="hidden">{beat(i, t)}</svg>
              {enter < 1 ? <rect width={LW} height={LH} fill="none" stroke={C.ink} strokeWidth={10} /> : null}
            </g>
          );
        })}
        {chapterStart && chapterStart.kind !== "cold_open" && chapterStart.kind !== "title" ? (
          <ChapterBanner p={p} b={chapterStart} t={time - chapterStart.start} number={chapterNumber(chapterStart)} />
        ) : null}
        {segs[si].kind !== "title" && segs[si].kind !== "cold_open" ? (
          <Progress p={p} age={prevAge(si) + (segs[si].age - prevAge(si)) * ease((time - segs[si].start - 0.1) / 1.0)} />
        ) : null}
        <text x={34} y={LH - 40} fontSize={22} fontFamily={body} fontWeight={800} fill={C.white} opacity={0.85} stroke={C.ink} strokeWidth={5} paintOrder="stroke">
          {p.channelName.toUpperCase()}</text>
        <text x={LW - 34} y={LH - 40} fontSize={20} fontFamily={body} fontWeight={800} fill={C.white} opacity={0.85} stroke={C.ink} strokeWidth={5} paintOrder="stroke" textAnchor="end">
          HYPOTHETICAL · PRICES ASSUMED · NOT ADVICE</text>
      </svg>
      <Subtitles groups={p.captions} time={time} />
      {p.isDemo ? (
        <AbsoluteFill style={{ justifyContent: "center", alignItems: "center", pointerEvents: "none" }}>
          <div style={{ rotate: "-20deg", fontFamily: display, fontSize: 170, color: "rgba(236,106,72,0.2)", border: "10px solid rgba(236,106,72,0.2)",
            padding: "10px 50px", borderRadius: 24 }}>DEMO DATA</div>
        </AbsoluteFill>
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

