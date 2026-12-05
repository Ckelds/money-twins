// "Two Paths": Max and Sam, cartoon twin brothers, followed from 25 to 45. One spends on a habit every month, the
// other puts the money into an S&P 500 index fund. The story is a run of quick scenes chosen by the script: each
// segment has a place and an action for each friend; when the places differ the screen splits ("Meanwhile").
// Each scene comes in on a paper slide over the last one, lines "boil" like hand-drawn animation, the camera
// pushes in slowly, the age tag and the counters jump to each scene's age, the crash scene stamps the fund's
// biggest fall, and the reveal opens with a "years later" card and draws both paths as a chart.
// All figures come from the props (data.json via studio/twopaths.py); nothing here invents a number.
import { Audio } from "@remotion/media";
import React from "react";
import { AbsoluteFill, staticFile, useCurrentFrame, useVideoConfig } from "remotion";
import "./fonts";
import { Action, Character } from "./Character";
import { Obj } from "./Objects";
import { FLOOR, Place } from "./Places";
import { Burst, C, Defs, H, InkText, Tag, Vignette, W, body, clamp, display, ease, pop, rand } from "./theme";

type Word = { text: string; start: number; end: number };
type Caption = { text: string; start: number; end: number; words: Word[] };
type Point = { d: string; v: number; p: number; s: number };
type Segment = {
  kind: string; start: number; end: number; age: number;
  saverScene: string; spenderScene: string; saverAction: Action; spenderAction: Action;
};

export type TwoPathsProps = {
  channelName: string;
  isDemo: boolean;
  hookText: string;
  audioSrc: string;
  durationSec: number;
  segments: Segment[];
  captions: Caption[];
  saver: string;
  spender: string;
  icon: string;
  spendLabel: string;
  saveLabel: string;
  spendPerMonth: string;
  investPerMonth: string;
  startAge: number;
  startYear: number;
  endAge: number;
  series: Point[];
  final: { value: string; putIn: string; spent: string; valueNum: number; spentNum: number };
  fall: { label: string; date: string } | null;
  footer: string;
};

const usd = (v: number) => `$${Math.round(v).toLocaleString("en-US")}`;
const SLIDE = 0.3; // seconds a new scene takes to slide in over the last one
const CARD = 1.5; // seconds the "years later" card stays at the start of the reveal
const FRIEND: Record<string, string> = { Max: C.blue, Sam: C.mustard };
const SYMBOL: Partial<Record<Action, string>> = { shock: "!?", cheer: "!", facepalm: "...", worry: "?!", shrug: "?", count: "$" };

/** The friends' money and age at local time `local` of segment i: counters roll from the last scene's age. */
function useStory(props: TwoPathsProps) {
  const segs = props.segments;
  const n = props.series.length;
  const at = (age: number, k: "v" | "p" | "s") => {
    const months = (age - props.startAge) * 12;
    if (months <= 0) return 0;
    return props.series[Math.min(n - 1, months - 1)][k];
  };
  return (i: number, local: number) => {
    const seg = segs[i], prev = segs[Math.max(0, i - 1)];
    const roll = i === 0 ? 1 : ease((local - 0.1) / 1.0);
    const age = prev.age + (seg.age - prev.age) * roll;
    const val = (k: "v" | "s") => at(prev.age, k) + (at(seg.age, k) - at(prev.age, k)) * roll;
    return { age, ageFrac: (age - props.startAge) / (props.endAge - props.startAge), val };
  };
}

/** Speech bubble with a symbol only (never words). */
const Bubble: React.FC<{ text: string; x: number; y: number; scale: number; t: number }> = ({ text, x, y, scale, t }) => {
  if (scale <= 0) return null;
  const w = Math.max(130, text.length * 40 + 70);
  return (
    <g transform={`translate(${x}, ${y + Math.sin(t * 2.4) * 6}) scale(${scale})`}>
      <path d={`M ${-w / 2} -70 Q ${-w / 2} -130 0 -130 Q ${w / 2} -130 ${w / 2} -70 Q ${w / 2} -10 0 -10 L -20 25 L -30 -14 Q ${-w / 2} -20 ${-w / 2} -70 Z`}
        fill={C.white} stroke={C.ink} strokeWidth={6} strokeLinejoin="round" />
      <text x={0} y={-46} fontSize={66} fontFamily={display} textAnchor="middle" fill={C.red}>{text}</text>
    </g>
  );
};

/** Falling confetti or banknotes over x0..x1. */
const Rain: React.FC<{ t: number; kind: "confetti" | "money"; x0?: number; x1?: number }> = ({ t, kind, x0 = 0, x1 = W }) => (
  <g>
    {Array.from({ length: kind === "money" ? 14 : 60 }, (_, i) => {
      const x = x0 + rand(i + 1) * (x1 - x0) + Math.sin(t * 2 + i) * 30;
      const y = ((rand(i + 50) * H + t * (kind === "money" ? 330 : 480) * (0.7 + rand(i + 9) * 0.6)) % (H * 0.75)) - 120;
      const r = t * 90 * (rand(i + 3) - 0.5) * 4;
      return kind === "money"
        ? <g key={i} transform={`translate(${x}, ${y}) rotate(${r})`}><Obj kind="bill" size={110} /></g>
        : <rect key={i} x={x} y={y} width={22} height={12} fill={[C.red, C.green, C.mustard, C.blue, C.plum][i % 5]} stroke={C.ink} strokeWidth={2} transform={`rotate(${r}, ${x}, ${y})`} />;
    })}
  </g>
);

/** One scene: place(s), the friends, bubbles, stamps and effects. Drawn inside its own sliding paper sheet. */
const World: React.FC<{ props: TwoPathsProps; i: number; local: number; ageFrac: number }> = ({ props, i, local, ageFrac }) => {
  const seg = props.segments[i];
  const dur = Math.max(0.5, seg.end - seg.start);
  const saverLeft = props.saver === "Max";
  const saverX = saverLeft ? 270 : 810;
  const spenderX = saverLeft ? 810 : 270;
  const split = seg.saverScene !== seg.spenderScene;
  const leftScene = saverLeft ? seg.saverScene : seg.spenderScene;
  const rightScene = saverLeft ? seg.spenderScene : seg.saverScene;
  const push = 1 + 0.045 * clamp(local / dur);
  const enter = pop(local, 0.05, 0.4);
  const cup = props.icon === "party" ? "party" : "coffee";
  const friends = [
    { name: props.saver, x: saverX, action: seg.saverAction, cup: "mug", bubble: "fund", color: C.green },
    { name: props.spender, x: spenderX, action: seg.spenderAction, cup, bubble: props.icon, color: C.red },
  ];
  const reactions = seg.kind === "reveal" || seg.kind === "punchline";
  const reactAt = seg.kind === "reveal" ? CARD + 0.8 : 0.6;
  return (
    <g transform={`translate(540, 900) scale(${push}) translate(-540, -900)`}>
      <defs>
        <clipPath id={`l${i}`}><rect x={0} y={0} width={540} height={H} /></clipPath>
        <clipPath id={`r${i}`}><rect x={540} y={0} width={540} height={H} /></clipPath>
      </defs>
      <g filter="url(#boil)">
        {split ? (
          <>
            <g clipPath={`url(#l${i})`}><g transform="translate(-270, 0)"><Place kind={leftScene} t={local} /></g></g>
            <g clipPath={`url(#r${i})`}><g transform="translate(270, 0)"><Place kind={rightScene} t={local + 7} /></g></g>
            <path d={`M 540 -20 ${Array.from({ length: 40 }, (_, k) => `L ${540 + (k % 2 ? 9 : -9)} ${k * 52}`).join(" ")} L 540 ${H}`}
              fill="none" stroke={C.ink} strokeWidth={22} strokeLinejoin="round" />
            <path d={`M 540 -20 ${Array.from({ length: 40 }, (_, k) => `L ${540 + (k % 2 ? 9 : -9)} ${k * 52}`).join(" ")} L 540 ${H}`}
              fill="none" stroke={C.white} strokeWidth={10} strokeLinejoin="round" />
          </>
        ) : <Place kind={leftScene} t={local} />}
        {seg.kind === "reveal" && local > CARD + 0.4 ? <Rain t={local - CARD} kind="money" x0={saverX - 230} x1={saverX + 230} /> : null}
        {friends.map((f) => {
          const facing = f.x < 540 ? 1 : -1;
          const dx = f.action === "walk" ? Math.sin(local * 1.3 + (f.x < 540 ? 0 : 2)) * 30 : 0;
          return (
            <g key={f.name} transform={`translate(${f.x + dx}, ${FLOOR}) scale(${0.94 + 0.06 * enter})`}>
              <Character name={f.name} action={f.action} age={ageFrac} t={local + (f.x < 540 ? 0 : 1.3)} facing={facing} cup={f.cup} />
            </g>
          );
        })}
        {seg.kind === "choices" ? friends.map((f, k) => {
          const s = pop(local, 0.3 + k * 0.25, 0.4);
          if (s <= 0) return null;
          const bx = f.x + 160, by = 630;
          return (
            <g key={f.name}>
              <circle cx={f.x + 70} cy={FLOOR - 560} r={10 * s} fill={C.white} stroke={C.ink} strokeWidth={5} />
              <circle cx={f.x + 100} cy={FLOOR - 590} r={15 * s} fill={C.white} stroke={C.ink} strokeWidth={5} />
              <g transform={`translate(${bx}, ${by + Math.sin(local * 2 + k) * 6}) scale(${s})`}>
                <path d="M -86 0 Q -96 -70 -30 -80 Q 0 -110 40 -84 Q 100 -84 92 -20 Q 110 40 50 64 Q 10 92 -30 66 Q -100 70 -86 0 Z" fill={C.white} stroke={C.ink} strokeWidth={6} strokeLinejoin="round" />
                <Obj kind={f.bubble} size={120} t={local} color={f.bubble === "fund" ? C.green : undefined} />
              </g>
            </g>
          );
        }) : null}
        {reactions ? friends.map((f, k) => {
          const sym = SYMBOL[f.action];
          return sym ? <Bubble key={f.name} text={sym} x={f.x + (f.x < 540 ? 110 : -110)} y={690} scale={pop(local, reactAt + k * 0.3)} t={local} /> : null;
        }) : null}
        {seg.kind === "crash" && props.fall ? (
          <g transform={`translate(${saverX}, 640) rotate(-8) scale(${local < 0.35 ? 2.2 - 1.2 * ease(local / 0.35) : 1})`} opacity={clamp(local * 4)}>
            <rect x={-props.fall.label.length * 20 - 50} y={-62} width={props.fall.label.length * 40 + 100} height={110} rx={18} fill={C.white} stroke={C.red} strokeWidth={10} />
            <rect x={-props.fall.label.length * 20 - 36} y={-48} width={props.fall.label.length * 40 + 72} height={82} rx={10} fill="none" stroke={C.red} strokeWidth={4} strokeDasharray="16 10" />
            <text x={0} y={20} fontSize={68} fontFamily={display} textAnchor="middle" fill={C.red}>{props.fall.label}</text>
          </g>
        ) : null}
        {seg.kind === "reveal" ? <Rain t={local} kind="confetti" /> : null}
      </g>
      {split ? (
        <g transform={`translate(540, ${FLOOR - 40}) rotate(-4) scale(${pop(local, 0.35)})`}>
          <rect x={-150} y={-38} width={300} height={76} rx={20} fill={C.ink} opacity={0.35} transform="translate(6, 8)" />
          <rect x={-150} y={-38} width={300} height={76} rx={20} fill={C.red} stroke={C.ink} strokeWidth={6} />
          <text x={0} y={16} fontSize={44} fontFamily={display} textAnchor="middle" fill={C.white} letterSpacing={2}>MEANWHILE</text>
        </g>
      ) : null}
    </g>
  );
};

/** The "N years later" card that opens the reveal, then lifts away. */
const YearsCard: React.FC<{ local: number; years: number; age: number }> = ({ local, years, age }) => {
  const out = ease((local - CARD + 0.3) / 0.35);
  if (out >= 1) return null;
  const slam = clamp(local / 0.28);
  const sc = slam < 1 ? 2.4 - 1.4 * ease(slam) : 1;
  const shake = local > 0.28 && local < 0.5 ? Math.sin(local * 90) * 8 : 0;
  return (
    <g transform={`translate(${shake}, ${-H * out})`}>
      <g filter="url(#boil)"><Burst t={local} color={C.green} /></g>
      <g transform={`translate(540, 820) rotate(-5) scale(${sc})`} opacity={Math.min(1, slam * 2)}>
        <rect x={-430} y={-230} width={860} height={460} rx={36} fill={C.paper} stroke={C.ink} strokeWidth={10} />
        <rect x={-400} y={-200} width={800} height={400} rx={24} fill="none" stroke={C.green} strokeWidth={12} strokeDasharray="40 14" />
        <text x={0} y={30} fontSize={230} fontFamily={display} textAnchor="middle" fill={C.green}>{years}</text>
        <text x={0} y={140} fontSize={84} fontFamily={display} textAnchor="middle" fill={C.ink}>YEARS LATER</text>
      </g>
      <g transform={`translate(540, 1210) scale(${pop(local, 0.4)})`}>
        <InkText x={0} y={0} size={90} fill={C.mustard}>{`AGE ${age}`}</InkText>
      </g>
    </g>
  );
};

/** Ledger card under a friend: name, role chip, the big number and a note. */
const Counter: React.FC<{ x: number; name: string; role: "fund" | "habit"; chip: string; amount: string; suffix?: string; note: string; icon: string; scale: number }> = (
  { x, name, role, chip, amount, suffix, note, icon, scale }) => {
  const color = role === "fund" ? C.green : C.red;
  return (
    <div style={{ position: "absolute", left: x - 240, width: 480, top: FLOOR + 36, transform: `scale(${scale})`, transformOrigin: "50% 0" }}>
      <div style={{ position: "absolute", inset: 0, transform: "translate(7px, 9px)", background: C.ink, opacity: 0.35, borderRadius: 26 }} />
      <div style={{ position: "relative", background: C.white, border: `6px solid ${C.ink}`, borderRadius: 26, padding: "10px 22px 14px", minHeight: 150 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 14 }}>
          <span style={{ fontFamily: display, fontSize: 44, color: FRIEND[name] ?? C.blue, WebkitTextStroke: `2px ${C.ink}`, paintOrder: "stroke fill",
            textShadow: `0 3px 0 ${C.ink}`, lineHeight: 1.1 }}>{name}</span>
          <span style={{ fontFamily: body, fontWeight: 800, fontSize: 21, color: C.white, background: color, border: `4px solid ${C.ink}`,
            borderRadius: 999, padding: "2px 14px", letterSpacing: 1, textTransform: "uppercase" }}>{chip}</span>
        </div>
        <div style={{ fontFamily: display, fontSize: 78, lineHeight: 1.0, color, fontVariantNumeric: "tabular-nums", marginTop: 2,
          textShadow: [0, 1, 2, 3, 4, 5, 6, 7].map((k) => `${(Math.cos((k * Math.PI) / 4) * 4).toFixed(1)}px ${(Math.sin((k * Math.PI) / 4) * 4).toFixed(1)}px 0 ${C.ink}`).join(", ") + `, 0 7px 0 ${C.ink}` }}>
          {amount}{suffix ? <span style={{ fontSize: 44 }}>{suffix}</span> : null}
        </div>
        <div style={{ fontFamily: body, fontWeight: 800, fontSize: note.length > 34 ? 23 : 26, lineHeight: 1.15, color: C.inkSoft, marginTop: 6 }}>{note}</div>
      </div>
      <svg width={130} height={130} style={{ position: "absolute", right: -28, top: -54, overflow: "visible" }}>
        <g transform="translate(65, 65) rotate(10)"><circle r={54} fill={C.paper} stroke={C.ink} strokeWidth={5} /><Obj kind={icon} size={92} color={role === "fund" ? C.green : undefined} /></g>
      </svg>
    </div>
  );
};

/** Big word-by-word captions with an ink outline; the spoken word turns money green and tips. */
const Captions: React.FC<{ groups: Caption[]; time: number; top: number }> = ({ groups, time, top }) => {
  const g = groups.find((c) => time >= c.start - 0.05 && time < c.end + 0.25);
  if (!g) return null;
  const inP = ease((time - g.start + 0.05) / 0.16);
  const outline = Array.from({ length: 16 }, (_, i) => {
    const a = (i / 16) * Math.PI * 2;
    return `${(Math.cos(a) * 7).toFixed(1)}px ${(Math.sin(a) * 7).toFixed(1)}px 0 ${C.ink}`;
  }).join(", ") + `, 0 12px 0 ${C.ink}`;
  return (
    <div style={{ position: "absolute", left: 40, width: 1000, top, textAlign: "center", transform: `scale(${0.82 + 0.18 * inP})`, transformOrigin: "50% 50%" }}>
      {g.words.map((w, i) => {
        const on = time >= w.start - 0.03 && time < w.end + 0.08;
        return (
          <span key={i} style={{
            display: "inline-block", margin: "0 18px", fontFamily: display, fontSize: 88, lineHeight: 1.12,
            color: on ? C.green : C.white, textShadow: outline, textTransform: "uppercase",
            transform: on ? "scale(1.12) rotate(-2deg)" : "none",
          }}>{w.text}</span>
        );
      })}
    </div>
  );
};

/** Age ruler from the first to the last scene's age, with a marker at the current age. */
const Timeline: React.FC<{ startAge: number; endAge: number; age: number; t: number; y: number }> = ({ startAge, endAge, age, t, y }) => {
  const X0 = 150, X1 = 930;
  const px = (a: number) => X0 + ((X1 - X0) * (a - startAge)) / (endAge - startAge);
  const span = endAge - startAge;
  return (
    <g>
      <rect x={X0 - 60} y={y - 30} width={X1 - X0 + 120} height={60} rx={30} fill={C.ink} opacity={0.35} transform="translate(6, 8)" />
      <rect x={X0 - 60} y={y - 30} width={X1 - X0 + 120} height={60} rx={30} fill={C.white} stroke={C.ink} strokeWidth={6} />
      <line x1={X0} x2={X1} y1={y} y2={y} stroke={C.paperShade} strokeWidth={14} strokeLinecap="round" />
      <line x1={X0} x2={px(age)} y1={y} y2={y} stroke={C.green} strokeWidth={14} strokeLinecap="round" />
      {Array.from({ length: span + 1 }, (_, k) => (
        <line key={k} x1={px(startAge + k)} x2={px(startAge + k)} y1={y - (k % 5 ? 8 : 16)} y2={y + (k % 5 ? 8 : 16)} stroke={C.ink} strokeWidth={k % 5 ? 3 : 5} />
      ))}
      {Array.from({ length: Math.floor(span / 5) + 1 }, (_, k) => (
        <text key={k} x={px(startAge + k * 5)} y={y + 62} fontSize={26} fontFamily={body} fontWeight={800} textAnchor="middle" fill={C.white}
          stroke={C.ink} strokeWidth={7} paintOrder="stroke">{`age ${startAge + k * 5}`}</text>
      ))}
      <g transform={`translate(${px(age)}, ${y}) rotate(${Math.sin(t * 3) * 6})`}>
        <circle r={26} fill={C.mustard} stroke={C.ink} strokeWidth={5} />
        <circle r={14} fill="none" stroke={C.ink} strokeWidth={3} opacity={0.5} />
      </g>
    </g>
  );
};

/** Both paths as a chart, drawn left to right; every point is a month from props.series. */
const Chart: React.FC<{ props: TwoPathsProps; drawn: number; scale: number }> = ({ props, drawn, scale }) => {
  const n = props.series.length;
  const X0 = 125, X1 = 955, Y0 = 1548, Y1 = 1690;
  const yMax = Math.max(props.final.valueNum, props.final.spentNum) * 1.08;
  const upto = Math.max(1, Math.floor(drawn * (n - 1)));
  const px = (j: number) => X0 + ((X1 - X0) * j) / (n - 1);
  const py = (v: number) => Y1 - ((Y1 - Y0) * v) / yMax;
  const line = (k: "v" | "p" | "s") => {
    let d = "";
    for (let j = 0; j <= upto; j++) d += `${d ? "L" : "M"}${px(j).toFixed(1)},${py(props.series[j][k]).toFixed(1)}`;
    return d;
  };
  const ticks = Array.from({ length: 5 }, (_, k) => Math.min(n - 1, Math.round((k * (n - 1)) / 4)));
  const ink = { fill: "none", stroke: C.ink, strokeLinecap: "round" as const, strokeLinejoin: "round" as const };
  return (
    <g transform={`translate(540, 1500) scale(${scale}) translate(-540, -1500)`}>
      <rect x={68} y={1496} width={944} height={250} rx={26} fill={C.ink} opacity={0.35} transform="translate(7, 9)" />
      <rect x={68} y={1496} width={944} height={250} rx={26} fill={C.white} stroke={C.ink} strokeWidth={6} />
      {[0.25, 0.5, 0.75, 1].map((k) => <line key={k} x1={X0} x2={X1} y1={Y1 - (Y1 - Y0) * k} y2={Y1 - (Y1 - Y0) * k} stroke={C.ink} strokeWidth={2} opacity={0.12} />)}
      <line x1={X0} x2={X1} y1={Y1} y2={Y1} stroke={C.ink} strokeWidth={4} />
      {ticks.map((j) => (
        <g key={j}>
          <line x1={px(j)} x2={px(j)} y1={Y1} y2={Y1 + 10} stroke={C.ink} strokeWidth={4} />
          <text x={px(j)} y={Y1 + 36} fontSize={24} fontFamily={body} fontWeight={800} textAnchor="middle" fill={C.inkSoft}>{props.series[j].d.slice(0, 4)}</text>
        </g>
      ))}
      <path d={line("p")} {...ink} strokeWidth={4} strokeDasharray="10 10" opacity={0.7} />
      <path d={line("s")} {...ink} strokeWidth={16} />
      <path d={line("s")} fill="none" stroke={C.red} strokeWidth={9} strokeLinecap="round" strokeLinejoin="round" />
      <path d={line("v")} {...ink} strokeWidth={16} />
      <path d={line("v")} fill="none" stroke={C.green} strokeWidth={9} strokeLinecap="round" strokeLinejoin="round" />
      {(["v", "s"] as const).map((k) => <circle key={k} cx={px(upto)} cy={py(props.series[upto][k])} r={11} fill={k === "v" ? C.green : C.red} stroke={C.ink} strokeWidth={4} />)}
      <g fontFamily={body} fontWeight={800} fontSize={24}>
        <rect x={100} y={1510} width={22} height={10} rx={5} fill={C.green} stroke={C.ink} strokeWidth={3} />
        <text x={130} y={1522} fill={C.ink}>{props.saver}'s fund</text>
        <rect x={360} y={1510} width={22} height={10} rx={5} fill={C.red} stroke={C.ink} strokeWidth={3} />
        <text x={390} y={1522} fill={C.ink}>{props.spender}'s spending</text>
        <line x1={660} x2={690} y1={1515} y2={1515} stroke={C.ink} strokeWidth={4} strokeDasharray="8 7" />
        <text x={700} y={1522} fill={C.inkSoft}>put in</text>
      </g>
    </g>
  );
};

export const TwoPaths: React.FC<TwoPathsProps> = (raw) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const time = frame / fps;
  // older props may lack places or actions: fall back to the park and standing still
  const props: TwoPathsProps = {
    ...raw,
    segments: raw.segments.map((s) => ({ ...s, saverScene: s.saverScene ?? "park", spenderScene: s.spenderScene ?? "park",
      saverAction: s.saverAction ?? "idle", spenderAction: s.spenderAction ?? "idle", age: s.age ?? raw.startAge })),
  };
  const segs = props.segments;
  const story = useStory(props);
  const si = Math.max(0, segs.findIndex((s, i) => time >= s.start && (i === segs.length - 1 || time < segs[i + 1].start)));
  const seg = segs[si];
  const local = time - seg.start;
  const visible = [si - 1, si].filter((i) => i >= 0 && (i === si || time < segs[si].start + SLIDE));
  const now = story(si, local);
  const year = props.startYear + Math.round(now.age - props.startAge);

  const saverLeft = props.saver === "Max";
  const saverX = saverLeft ? 270 : 810;
  const spenderX = saverLeft ? 810 : 270;
  const isKind = (k: string) => seg.kind === k;
  const revealIdx = segs.findIndex((s) => s.kind === "reveal");
  const inReveal = revealIdx >= 0 && revealIdx <= si;
  const reveal = revealIdx >= 0 ? segs[revealIdx] : undefined;
  const card = isKind("reveal") && local < CARD;
  const showMoney = !["hook", "setup"].includes(seg.kind) && !card;
  const hudPop = pop(local + 0.001, 0, 0.35);
  const drawn = reveal ? clamp((time - reveal.start - CARD - 0.1) / 2.2) : 0;
  const choices = isKind("choices");
  const years = props.endAge - props.startAge;
  const tag = inReveal ? `${years} YEARS LATER · AGE ${props.endAge}` : `${year} · AGE ${Math.round(now.age)}`;

  return (
    <AbsoluteFill style={{ background: C.ink, fontFamily: body, color: C.ink }}>
      {props.audioSrc ? <Audio src={staticFile(props.audioSrc)} /> : null}
      <svg width={W} height={H} style={{ position: "absolute", inset: 0 }}>
        <Defs frame={frame} />
        {visible.map((i) => {
          const t = time - segs[i].start;
          const enter = i === 0 ? 1 : ease(t / SLIDE);
          const dir = i % 3;
          const dx = dir === 0 ? W * (1 - enter) : dir === 1 ? -W * (1 - enter) : 0;
          const dy = dir === 2 ? H * (1 - enter) : 0;
          const rot = (1 - enter) * (dir === 1 ? -4 : 4);
          return (
            <g key={i} transform={`translate(${dx}, ${dy}) rotate(${rot}, ${W / 2}, ${H / 2})`}>
              {enter < 1 ? <rect x={-30} y={-30} width={W + 60} height={H + 60} fill={C.ink} opacity={0.35} /> : null}
              <svg width={W} height={H} overflow="hidden">
                <World props={props} i={i} local={t} ageFrac={story(i, t).ageFrac} />
                {segs[i].kind === "reveal" ? <YearsCard local={t} years={years} age={props.endAge} /> : null}
              </svg>
              {enter < 1 ? <rect width={W} height={H} fill="none" stroke={C.ink} strokeWidth={10} /> : null}
            </g>
          );
        })}
        <Vignette />
        {/* brand and age tag */}
        <InkText x={540} y={104} size={34} fill={C.white} letterSpacing={4} stroke={8}>{props.channelName.toUpperCase()}</InkText>
        {!isKind("hook") ? (
          <g transform={`translate(540, 170) rotate(-2) scale(${0.9 + 0.1 * hudPop})`}>
            <rect x={-tag.length * 13.5 - 70} y={-36} width={tag.length * 27 + 140} height={72} rx={22} fill={C.ink} opacity={0.35} transform="translate(6, 8)" />
            <rect x={-tag.length * 13.5 - 70} y={-36} width={tag.length * 27 + 140} height={72} rx={22} fill={C.white} stroke={C.ink} strokeWidth={6} />
            <g transform={`translate(${-tag.length * 13.5 - 30}, 0)`}><Obj kind="calendar" size={58} color={C.green} /></g>
            <text x={20} y={16} fontSize={46} fontFamily={display} textAnchor="middle" fill={C.ink} style={{ fontVariantNumeric: "tabular-nums" }}>{tag}</text>
          </g>
        ) : null}
        {isKind("hook") ? (
          <g transform={`translate(540, 0) scale(${0.85 + 0.15 * hudPop})`}>
            {wrap(props.hookText, 20).map((l, k, arr) => (
              <InkText key={k} x={0} y={200 + k * 92 - (arr.length > 2 ? 30 : 0)} size={84} fill={k === arr.length - 1 ? C.mustard : C.white} stroke={16}>{l}</InkText>
            ))}
          </g>
        ) : null}
        {inReveal && !card ? <Chart props={props} drawn={drawn} scale={isKind("reveal") ? pop(local, CARD, 0.4) : 1} /> : null}
      </svg>

      <Captions groups={props.captions} time={time} top={isKind("hook") ? 360 : 250} />

      {showMoney ? (
        <>
          <Counter x={saverX} name={props.saver} role="fund" icon="fund" scale={0.96 + 0.04 * hudPop}
            chip="index fund" suffix={choices ? "/mo" : undefined}
            amount={choices ? props.investPerMonth : inReveal ? props.final.value : usd(now.val("v"))}
            note={choices ? props.saveLabel : inReveal ? `in the fund · ${props.final.putIn} put in` : "in the fund"} />
          <Counter x={spenderX} name={props.spender} role="habit" icon={props.icon} scale={0.96 + 0.04 * hudPop}
            chip="habit" suffix={choices ? "/mo" : undefined}
            amount={choices ? props.spendPerMonth : inReveal ? props.final.spent : usd(now.val("s"))}
            note={choices ? props.spendLabel : "spent so far"} />
        </>
      ) : null}

      {!inReveal ? (
        <svg width={W} height={H} style={{ position: "absolute", inset: 0 }}>
          {!showMoney && !card ? [{ x: saverX, name: props.saver }, { x: spenderX, name: props.spender }].map((f) => (
            <Tag key={f.name} x={f.x} y={FLOOR + 90} text={f.name.toUpperCase()} size={64} font={display} color={FRIEND[f.name] ?? C.blue}
              rotate={f.x < 540 ? -3 : 3} scale={pop(time, 0.3 + (f.x < 540 ? 0 : 0.15), 0.4)} />
          )) : null}
          <Timeline startAge={props.startAge} endAge={props.endAge} age={now.age} t={time} y={showMoney ? 1585 : 1520} />
        </svg>
      ) : null}

      <div style={{ position: "absolute", top: 1768, left: 70, right: 70, display: "flex", justifyContent: "center" }}>
        <div style={{ fontFamily: body, fontWeight: 600, fontSize: 20, lineHeight: 1.3, color: C.ink, background: "rgba(252,252,243,0.86)",
          border: `3px solid ${C.ink}`, borderRadius: 14, padding: "6px 16px", textAlign: "center" }}>{props.footer}</div>
      </div>

      {props.isDemo ? (
        <AbsoluteFill style={{ justifyContent: "center", alignItems: "center", pointerEvents: "none" }}>
          <div style={{ rotate: "-30deg", fontFamily: display, fontSize: 150, color: "rgba(236,106,72,0.22)", border: "10px solid rgba(236,106,72,0.22)",
            padding: "10px 40px", borderRadius: 24 }}>DEMO DATA</div>
        </AbsoluteFill>
      ) : null}
    </AbsoluteFill>
  );
};

/** Split text into lines of at most `max` characters, on spaces. */
function wrap(text: string, max: number): string[] {
  const lines: string[] = [];
  for (const w of text.split(/\s+/)) {
    const last = lines[lines.length - 1];
    if (last && (last + " " + w).length <= max) lines[lines.length - 1] = last + " " + w;
    else lines.push(w);
  }
  return lines;
}
