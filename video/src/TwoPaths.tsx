// "Two Paths": Bob and Ib, two cartoon friends drawn in code, start at 25. One spends on a habit every month, the
// other puts the money into an S&P 500 index fund. While the narration runs, the years tick by, the friends age
// (hair greys), the counters under them climb and a small chart draws both paths; the fund's biggest fall shows
// up on the chart, and the reveal gives each friend a reaction. All figures come from data.json.
// Warm paper look: cream background, ink outlines, flat colours.
import { Audio } from "@remotion/media";
import React from "react";
import { loadFont } from "@remotion/fonts";
import { AbsoluteFill, continueRender, delayRender, Easing, interpolate, spring, staticFile, useCurrentFrame, useVideoConfig } from "remotion";

const fontHandle = delayRender("Loading Inter");
Promise.all(
  [
    ["Inter-Medium.otf", "500"],
    ["Inter-Bold.otf", "700"],
    ["Inter-Black.otf", "900"],
  ].map(([file, weight]) => loadFont({ family: "Inter", url: staticFile(`fonts/${file}`), weight })),
).then(() => continueRender(fontHandle));

const c = {
  bg1: "#FFF6E6",
  bg2: "#FDE3C8",
  ink: "#2B2118",
  muted: "#7A6652",
  save: "#1F9D6B",
  spend: "#E8613C",
  card: "#FFFFFF",
  skin: "#F4C9A0",
};
const font = "Inter, sans-serif";
const clamp = { extrapolateLeft: "clamp", extrapolateRight: "clamp" } as const;

type Word = { text: string; start: number; end: number };
type Caption = { text: string; start: number; end: number; words: Word[] };
type Point = { d: string; v: number; p: number; s: number };
type Mood = "smile" | "grin" | "shock" | "meh";

export type TwoPathsProps = {
  channelName: string;
  isDemo: boolean;
  hookText: string;
  audioSrc: string;
  durationSec: number;
  segments: { kind: string; start: number; end: number }[];
  captions: Caption[];
  saver: string;
  spender: string;
  icon: string;
  spendLabel: string;
  saveLabel: string;
  spendPerMonth: string;
  investPerMonth: string;
  startAge: number;
  endAge: number;
  series: Point[];
  final: { value: string; putIn: string; spent: string; valueNum: number; spentNum: number };
  fall: { label: string; date: string } | null;
  footer: string;
};

const LOOKS: Record<string, { shirt: string; hair: string; pants: string; glasses: boolean; beard: boolean }> = {
  Bob: { shirt: "#3D7DD8", hair: "#6B4226", pants: "#33415C", glasses: true, beard: false },
  Ib: { shirt: "#F2B53A", hair: "#2E2A27", pants: "#5B4636", glasses: false, beard: true },
};

const mix = (a: string, b: string, k: number) => {
  const p = (s: string) => [1, 3, 5].map((i) => parseInt(s.slice(i, i + 2), 16));
  const [x, y] = [p(a), p(b)];
  return `rgb(${x.map((v, i) => Math.round(v + (y[i] - v) * k)).join(",")})`;
};

const usd = (v: number) => `$${Math.round(v).toLocaleString("en-US")}`;

// ---------------------------------------------------------------- character

const Character: React.FC<{ name: string; x: number; t: number; mood: Mood; age: number; cheer: number }> = ({ name, x, t, mood, age, cheer }) => {
  const look = LOOKS[name] ?? LOOKS.Bob;
  const phase = name === "Bob" ? 0 : 1.7;
  const bob = Math.sin(t * 2.4 + phase) * 6 - cheer * 18 * Math.abs(Math.sin(t * 7));
  const blink = (t + phase) % 3.4 < 0.12 ? 0.15 : 1;
  const hair = mix(look.hair, "#C9C4BE", Math.min(1, age * 0.75));
  const stroke = { stroke: c.ink, strokeWidth: 6, strokeLinejoin: "round" as const, strokeLinecap: "round" as const };
  const handY = -230 - cheer * 250;
  const handX = 135 + cheer * 25;
  const swing = Math.sin(t * 2.4 + phase) * 8 * (1 - cheer);
  const mouth = {
    smile: <path d="M -34 -448 Q 0 -418 34 -448" fill="none" {...stroke} />,
    grin: <path d="M -40 -452 Q 0 -400 40 -452 Z" fill="#8C2F1B" {...stroke} />,
    shock: <ellipse cx={0} cy={-440} rx={20} ry={28} fill="#8C2F1B" {...stroke} />,
    meh: <path d="M -28 -440 L 28 -444" fill="none" {...stroke} />,
  }[mood];
  const brow = mood === "shock" ? -16 : mood === "meh" ? 4 : 0;
  return (
    <g transform={`translate(${x}, ${1080 + bob})`}>
      <ellipse cx={0} cy={6 - bob} rx={130} ry={18} fill="rgba(43,33,24,0.12)" />
      {/* legs and shoes */}
      <rect x={-62} y={-190} width={48} height={190} rx={20} fill={look.pants} {...stroke} />
      <rect x={14} y={-190} width={48} height={190} rx={20} fill={look.pants} {...stroke} />
      <ellipse cx={-44} cy={-4} rx={42} ry={18} fill={c.ink} />
      <ellipse cx={44} cy={-4} rx={42} ry={18} fill={c.ink} />
      {/* arms behind the body */}
      <path d={`M -80 -360 L ${-handX} ${handY + swing}`} {...stroke} stroke={look.shirt} strokeWidth={40} />
      <path d={`M 80 -360 L ${handX} ${handY - swing}`} {...stroke} stroke={look.shirt} strokeWidth={40} />
      <circle cx={-handX} cy={handY + swing} r={22} fill={c.skin} {...stroke} />
      <circle cx={handX} cy={handY - swing} r={22} fill={c.skin} {...stroke} />
      {/* body */}
      <rect x={-100} y={-400} width={200} height={235} rx={70} fill={look.shirt} {...stroke} />
      {/* head */}
      <circle cx={0} cy={-480} r={98} fill={c.skin} {...stroke} />
      {look.beard ? (
        <path d="M -88 -470 Q -80 -385 0 -378 Q 80 -385 88 -470 Q 60 -430 0 -428 Q -60 -430 -88 -470 Z"
          fill={hair} opacity={Math.min(1, age * 1.2)} />
      ) : null}
      <path d={name === "Bob"
        ? "M -100 -500 Q -105 -590 -20 -585 Q 10 -610 50 -585 Q 108 -580 100 -500 Q 70 -560 0 -548 Q -60 -560 -100 -500 Z"
        : "M -102 -490 Q -110 -600 0 -592 Q 110 -600 102 -490 Q 95 -540 40 -545 Q -10 -520 -60 -548 Q -95 -535 -102 -490 Z"}
        fill={hair} {...stroke} />
      {/* face */}
      <g transform={`translate(0, ${brow / 3})`}>
        <path d={`M -58 ${-530 + brow} L -20 ${-526 + brow}`} {...stroke} />
        <path d={`M 20 ${-526 + brow} L 58 ${-530 + brow}`} {...stroke} />
      </g>
      <ellipse cx={-36} cy={-495} rx={12} ry={14 * blink} fill={c.ink} />
      <ellipse cx={36} cy={-495} rx={12} ry={14 * blink} fill={c.ink} />
      {look.glasses ? (
        <g fill="none" {...stroke} strokeWidth={5}>
          <circle cx={-36} cy={-495} r={28} />
          <circle cx={36} cy={-495} r={28} />
          <path d="M -8 -497 L 8 -497" />
        </g>
      ) : null}
      <circle cx={-62} cy={-458} r={13} fill="#F29C86" opacity={0.6} />
      <circle cx={62} cy={-458} r={13} fill="#F29C86" opacity={0.6} />
      {mouth}
      {mood === "shock" ? <path d="M 92 -560 Q 104 -530 92 -520 Q 80 -530 92 -560 Z" fill="#7CC4F2" {...stroke} strokeWidth={4} /> : null}
    </g>
  );
};

// ---------------------------------------------------------------- icons (drawn around 0,0, about 120 px)

const Icon: React.FC<{ kind: string; color: string }> = ({ kind, color }) => {
  const s = { stroke: c.ink, strokeWidth: 5, strokeLinejoin: "round" as const, strokeLinecap: "round" as const };
  switch (kind) {
    case "coffee":
      return (<g><path d="M -34 -30 L 34 -30 L 26 40 L -26 40 Z" fill={color} {...s} /><path d="M -40 -40 L 40 -40 L 38 -28 L -38 -28 Z" fill="#fff" {...s} />
        <path d="M -10 -52 Q -4 -64 -10 -76 M 10 -52 Q 16 -64 10 -76" fill="none" {...s} /></g>);
    case "party":
      return (<g><path d="M -30 -40 L 30 -40 L 0 10 Z" fill={color} {...s} /><path d="M 0 10 L 0 40 M -20 40 L 20 40" {...s} />
        <circle cx={-40} cy={-60} r={6} fill="#E8613C" /><circle cx={38} cy={-66} r={6} fill="#3D7DD8" /><circle cx={0} cy={-72} r={6} fill="#1F9D6B" /></g>);
    case "phone":
      return (<g><rect x={-28} y={-50} width={56} height={100} rx={12} fill={c.ink} {...s} /><rect x={-20} y={-40} width={40} height={74} rx={4} fill={color} /></g>);
    case "car":
      return (<g><path d="M -60 10 L -50 -18 L -24 -40 L 28 -40 L 50 -18 L 62 10 Z" fill={color} {...s} /><rect x={-64} y={4} width={128} height={22} rx={8} fill={color} {...s} />
        <circle cx={-34} cy={28} r={15} fill={c.ink} /><circle cx={34} cy={28} r={15} fill={c.ink} /></g>);
    case "food":
      return (<g><path d="M -44 -20 L 44 -20 L 34 44 L -34 44 Z" fill="#fff" {...s} /><path d="M -44 -20 L -20 -46 L 20 -46 L 44 -20" fill="none" {...s} />
        <rect x={-14} y={0} width={28} height={20} rx={4} fill={color} /></g>);
    case "tv":
      return (<g><rect x={-56} y={-40} width={112} height={72} rx={10} fill={c.ink} {...s} /><rect x={-46} y={-31} width={92} height={54} rx={4} fill={color} />
        <path d="M -20 44 L 20 44 M 0 32 L 0 44" {...s} /></g>);
    case "ticket":
      return (<g><path d="M -56 -30 L 56 -30 L 56 -10 Q 44 0 56 10 L 56 30 L -56 30 L -56 10 Q -44 0 -56 -10 Z" fill={color} {...s} />
        <path d="M 0 -16 L 5 -4 L 18 -4 L 8 4 L 12 16 L 0 9 L -12 16 L -8 4 L -18 -4 L -5 -4 Z" fill="#fff" /></g>);
    case "bag":
      return (<g><rect x={-40} y={-24} width={80} height={70} rx={8} fill={color} {...s} /><path d="M -18 -24 Q -18 -56 0 -56 Q 18 -56 18 -24" fill="none" {...s} /></g>);
    case "game":
      return (<g><rect x={-58} y={-26} width={116} height={56} rx={28} fill={color} {...s} /><path d="M -36 2 L -16 2 M -26 -8 L -26 12" {...s} stroke="#fff" />
        <circle cx={24} cy={-4} r={6} fill="#fff" /><circle cx={38} cy={8} r={6} fill="#fff" /></g>);
    case "plane":
      return (<g><path d="M -60 6 L 50 -6 Q 66 -6 66 2 Q 66 10 50 10 L -60 14 Z" fill="#fff" {...s} /><path d="M -4 2 L -30 -40 L -14 -40 L 22 0 Z M -4 10 L -30 50 L -14 50 L 22 12 Z" fill={color} {...s} /></g>);
    case "fund":
      return (<g><circle cx={0} cy={0} r={52} fill={color} {...s} /><path d="M -30 22 L -8 0 L 6 12 L 32 -18" fill="none" {...s} stroke="#fff" strokeWidth={8} />
        <path d="M 16 -20 L 34 -20 L 34 -2" fill="none" {...s} stroke="#fff" strokeWidth={8} /></g>);
    default:
      return <circle r={40} fill={color} {...s} />;
  }
};

// ---------------------------------------------------------------- composition

export const TwoPaths: React.FC<TwoPathsProps> = (props) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const t = frame / fps;
  const seg = (k: string) => props.segments.find((s) => s.kind === k) ?? { start: 0, end: 0 };
  const hook = seg("hook");
  const choices = seg("choices");
  const years = seg("years");
  const reveal = seg("reveal");
  const punch = seg("punchline");

  const u = interpolate(t, [years.start, years.end - 0.2], [0, 1], { ...clamp, easing: Easing.inOut(Easing.cubic) });
  const n = props.series.length;
  const pos = u * (n - 1);
  const j0 = Math.floor(pos);
  const j1 = Math.min(j0 + 1, n - 1);
  const f = pos - j0;
  const at = (k: "v" | "p" | "s") => props.series[j0][k] + (props.series[j1][k] - props.series[j0][k]) * f;
  const started = t >= years.start;
  const value = started ? at("v") : 0;
  const spent = started ? at("s") : 0;
  const date = props.series[Math.round(pos)].d;
  const age = props.startAge + (props.endAge - props.startAge) * u;
  const yearLabel = started ? date.slice(0, 4) : props.series[0].d.slice(0, 4);
  const fallIdx = props.fall ? props.series.findIndex((p) => p.d >= props.fall!.date.slice(0, 7)) : -1;
  const worried = fallIdx >= 0 && pos >= fallIdx - 2 && pos < fallIdx + n * 0.06 && t < years.end;

  const inReveal = t >= reveal.start;
  const saverMood: Mood = inReveal ? "grin" : worried ? "meh" : "smile";
  const spenderMood: Mood = t >= punch.start ? "meh" : inReveal ? "shock" : t >= choices.start && t < years.end ? "grin" : "smile";
  const cheer = interpolate(t, [reveal.start, reveal.start + 0.4], [0, 1], clamp);

  const left = { name: props.saver === "Bob" ? props.saver : props.spender };
  const saverX = props.saver === left.name ? 280 : 800;
  const spenderX = props.saver === left.name ? 800 : 280;
  const pop = (start: number) => spring({ frame: frame - Math.round(start * fps), fps, config: { damping: 12 } });
  const choiceP = pop(choices.start);
  const hookP = interpolate(t, [0, 0.25, hook.end - 0.1, hook.end + 0.3], [0, 1, 1, 0], clamp);

  // chart
  const CX0 = 90, CX1 = 990, CY0 = 1430, CY1 = 1640;
  const yMax = Math.max(props.final.valueNum, props.final.spentNum) * 1.08;
  const cx = (j: number) => CX0 + ((CX1 - CX0) * j) / (n - 1);
  const cy = (v: number) => CY1 - ((CY1 - CY0) * v) / yMax;
  const line = (k: "v" | "p" | "s") => {
    if (!started) return "";
    let d = "";
    for (let j = 0; j <= j0; j++) d += `${d ? "L" : "M"}${cx(j).toFixed(1)},${cy(props.series[j][k]).toFixed(1)}`;
    return d + `L${cx(pos).toFixed(1)},${cy(at(k)).toFixed(1)}`;
  };

  const cap = props.captions.find((g) => t >= g.start - 0.05 && t < g.end + 0.25);

  const card = (x: number, color: string, title: string, label: string, amount: string, sub: string, p: number) => (
    <div style={{ position: "absolute", left: x - 235, width: 470, top: 1120, transform: `scale(${0.6 + 0.4 * p})`, opacity: p,
      background: c.card, border: `5px solid ${c.ink}`, borderRadius: 28, padding: "18px 22px", boxShadow: `0 8px 0 ${c.ink}` }}>
      <div style={{ fontSize: 30, fontWeight: 900, color }}>{title}</div>
      <div style={{ fontSize: 26, fontWeight: 700, color: c.muted, lineHeight: 1.2, marginTop: 4, minHeight: 62 }}>{label}</div>
      <div style={{ fontSize: 54, fontWeight: 900, color: c.ink, marginTop: 6, fontVariantNumeric: "tabular-nums" }}>{amount}</div>
      <div style={{ fontSize: 24, fontWeight: 700, color: c.muted }}>{sub}</div>
    </div>
  );

  return (
    <AbsoluteFill style={{ background: `linear-gradient(180deg, ${c.bg1} 0%, ${c.bg2} 100%)`, fontFamily: font, color: c.ink }}>
      {/* brand and clock */}
      <div style={{ position: "absolute", top: 110, left: 0, right: 0, textAlign: "center", fontSize: 30, fontWeight: 900, letterSpacing: 3, color: c.muted }}>
        {props.channelName.toUpperCase()}
      </div>
      <div style={{ position: "absolute", top: 165, left: 0, right: 0, display: "flex", justifyContent: "center", opacity: 1 - hookP }}>
        <div style={{ background: c.ink, color: c.bg1, borderRadius: 999, padding: "10px 34px", fontSize: 48, fontWeight: 900,
          fontVariantNumeric: "tabular-nums" }}>
          {inReveal ? `${props.endAge - props.startAge} years later · age ${props.endAge}` : `${yearLabel} · age ${Math.floor(age)}`}
        </div>
      </div>
      <div style={{ position: "absolute", top: 150, left: 60, right: 60, opacity: hookP, fontSize: 74, fontWeight: 900, lineHeight: 1.05,
        textAlign: "center", transform: `scale(${0.9 + 0.1 * hookP})` }}>{props.hookText}</div>

      {/* captions */}
      <div style={{ position: "absolute", top: 330, left: 60, right: 60, minHeight: 150, display: "flex", justifyContent: "center",
        alignItems: "center", textAlign: "center" }}>
        {cap ? (
          <div style={{ fontSize: 62, fontWeight: 900, lineHeight: 1.1 }}>
            {cap.words.map((w, i) => (
              <span key={i} style={{ color: t >= w.start && t < w.end + 0.08 ? c.spend : c.ink }}>{w.text} </span>
            ))}
          </div>
        ) : null}
      </div>

      <svg width={1080} height={1920} style={{ position: "absolute", inset: 0 }}>
        {/* thought bubbles with the two choices */}
        {[{ x: spenderX, icon: props.icon, color: c.spend }, { x: saverX, icon: "fund", color: c.save }].map((b) => (
          <g key={b.icon + b.x} transform={`translate(${b.x + 150}, 520) scale(${choiceP})`}>
            <circle r={78} fill="#fff" stroke={c.ink} strokeWidth={5} />
            <circle cx={-70} cy={70} r={14} fill="#fff" stroke={c.ink} strokeWidth={5} />
            <Icon kind={b.icon} color={b.color} />
          </g>
        ))}
        <Character name={props.saver} x={saverX} t={t} mood={saverMood} age={u} cheer={cheer} />
        <Character name={props.spender} x={spenderX} t={t} mood={spenderMood} age={u} cheer={0} />
      </svg>

      {card(saverX, c.save, props.saver, `${props.saveLabel} · ${props.investPerMonth}/mo`,
        inReveal ? props.final.value : usd(value), inReveal ? `in the fund · ${props.final.putIn} put in` : "in the fund", choiceP)}
      {card(spenderX, c.spend, props.spender, `${props.spendLabel} · ${props.spendPerMonth}/mo`,
        inReveal ? props.final.spent : usd(spent), "spent so far", choiceP)}

      {/* small chart of both paths */}
      <svg width={1080} height={1920} style={{ position: "absolute", inset: 0, opacity: interpolate(t, [years.start - 0.3, years.start + 0.3], [0, 1], clamp) }}>
        <rect x={60} y={1400} width={960} height={270} rx={24} fill="rgba(255,255,255,0.65)" stroke={c.ink} strokeWidth={4} />
        <path d={line("p")} fill="none" stroke={c.muted} strokeWidth={4} strokeDasharray="10 10" />
        <path d={line("s")} fill="none" stroke={c.spend} strokeWidth={8} strokeLinecap="round" />
        <path d={line("v")} fill="none" stroke={c.save} strokeWidth={8} strokeLinecap="round" />
        {props.fall && fallIdx >= 0 && pos >= fallIdx ? (
          <g transform={`translate(${cx(fallIdx)}, ${cy(props.series[fallIdx].v) - 40})`}>
            <rect x={-80} y={-34} width={160} height={44} rx={10} fill="#C0392B" />
            <text x={0} y={-4} fill="#fff" fontSize={26} fontWeight={900} textAnchor="middle" fontFamily={font}>{props.fall.label}</text>
          </g>
        ) : null}
        <text x={90} y={1700} fill={c.save} fontSize={24} fontWeight={800} fontFamily={font}>— {props.saver}'s fund</text>
        <text x={400} y={1700} fill={c.spend} fontSize={24} fontWeight={800} fontFamily={font}>— {props.spender}'s spending</text>
        <text x={760} y={1700} fill={c.muted} fontSize={24} fontWeight={800} fontFamily={font}>- - put in</text>
      </svg>

      <div style={{ position: "absolute", top: 1730, left: 60, right: 60, fontSize: 21, fontWeight: 600, color: c.muted, textAlign: "center", lineHeight: 1.3 }}>
        {props.footer}
      </div>
      {props.isDemo ? (
        <AbsoluteFill style={{ justifyContent: "center", alignItems: "center", pointerEvents: "none" }}>
          <div style={{ rotate: "-30deg", fontSize: 150, fontWeight: 900, color: "rgba(192,57,43,0.2)", border: "10px solid rgba(192,57,43,0.2)",
            padding: "10px 40px", borderRadius: 24 }}>DEMO DATA</div>
        </AbsoluteFill>
      ) : null}
      <Audio src={staticFile(props.audioSrc)} />
    </AbsoluteFill>
  );
};
