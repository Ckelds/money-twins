// "Two Paths": Bob and Ib, two cartoon friends drawn in code, followed from 25 to 45. One spends on a habit every
// month, the other puts the money into an S&P 500 index fund. The story is a run of quick scenes chosen by the
// script: each segment has a place and an action for each friend; when the places differ the screen splits
// ("Meanwhile ..."). A wipe moves between scenes, the camera pushes in slowly, the age pill and the counters jump
// to each scene's age, the crash scene stamps the fund's biggest fall, and the reveal draws both paths as a chart.
// All figures come from data.json. Warm paper look: cream panels, ink outlines, flat colours.
import { loadFont } from "@remotion/fonts";
import { Audio } from "@remotion/media";
import React from "react";
import { AbsoluteFill, continueRender, delayRender, Easing, interpolate, spring, staticFile, useCurrentFrame, useVideoConfig } from "remotion";
import { Action, Character } from "./Character";
import { c, font, Icon } from "./Icons";
import { FLOOR, Scene } from "./Scenes";

const fontHandle = delayRender("Loading Inter");
Promise.all(
  [
    ["Inter-Medium.otf", "500"],
    ["Inter-Bold.otf", "700"],
    ["Inter-Black.otf", "900"],
  ].map(([file, weight]) => loadFont({ family: "Inter", url: staticFile(`fonts/${file}`), weight })),
).then(() => continueRender(fontHandle));

const clamp = { extrapolateLeft: "clamp", extrapolateRight: "clamp" } as const;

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
const WIPE = 0.32; // seconds the wipe takes, centred on the cut

export const TwoPaths: React.FC<TwoPathsProps> = (props) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const t = frame / fps;
  const segs = props.segments;
  const si = Math.max(0, segs.findIndex((s, i) => t >= s.start && (i === segs.length - 1 || t < segs[i + 1].start)));
  const seg = segs[si];
  const prev = segs[Math.max(0, si - 1)];
  const local = t - seg.start;
  const segP = Math.min(1, local / Math.max(0.5, seg.end - seg.start));

  // money and age at the current scene: counters roll from the last scene's age to this one in the first second
  const n = props.series.length;
  const at = (age: number, k: "v" | "p" | "s") => {
    const months = (age - props.startAge) * 12;
    if (months <= 0) return 0;
    const j = Math.min(n - 1, months - 1);
    return props.series[j][k];
  };
  const roll = interpolate(local, [0.1, 1.1], [0, 1], { ...clamp, easing: Easing.out(Easing.cubic) });
  const ageNow = prev.age + (seg.age - prev.age) * (si === 0 ? 1 : roll);
  const val = (k: "v" | "s") => at(prev.age, k) + (at(seg.age, k) - at(prev.age, k)) * (si === 0 ? 1 : roll);
  const ageFrac = (ageNow - props.startAge) / (props.endAge - props.startAge);
  const year = props.startYear + Math.round(ageNow - props.startAge);

  const saverLeft = props.saver === "Bob";
  const saverX = saverLeft ? 270 : 810;
  const spenderX = saverLeft ? 810 : 270;
  const split = seg.saverScene !== seg.spenderScene;
  const leftScene = saverLeft ? seg.saverScene : seg.spenderScene;
  const rightScene = saverLeft ? seg.spenderScene : seg.saverScene;

  // camera: a slow push-in per scene, and a pop when a scene starts
  const zoom = 1 + 0.05 * segP;
  const pop = spring({ frame: frame - Math.round(seg.start * fps), fps, config: { damping: 11, mass: 0.6 } });
  const charScale = 0.86 * (0.94 + 0.06 * pop);

  // wipe between scenes
  const cutT = segs.map((s) => s.start).filter((x) => x > 0);
  const nearCut = cutT.find((x) => Math.abs(t - x) < WIPE / 2);
  const wipeX = nearCut !== undefined ? interpolate(t, [nearCut - WIPE / 2, nearCut + WIPE / 2], [-1300, 1300]) : null;

  const cap = props.captions.find((g) => t >= g.start - 0.05 && t < g.end + 0.25);
  const isKind = (k: string) => seg.kind === k;
  const showMoney = !["hook", "setup"].includes(seg.kind);
  const inReveal = segs.findIndex((s) => s.kind === "reveal") <= si;
  const reveal = segs.find((s) => s.kind === "reveal");

  // reveal chart
  const CX0 = 110, CX1 = 970, CY0 = 1500, CY1 = 1660;
  const yMax = Math.max(props.final.valueNum, props.final.spentNum) * 1.08;
  const drawn = reveal ? interpolate(t, [reveal.start + 0.3, reveal.start + 2.2], [0, 1], clamp) : 0;
  const line = (k: "v" | "p" | "s") => {
    const upto = Math.max(1, Math.floor(drawn * (n - 1)));
    let d = "";
    for (let j = 0; j <= upto; j++) {
      d += `${d ? "L" : "M"}${(CX0 + ((CX1 - CX0) * j) / (n - 1)).toFixed(1)},${(CY1 - ((CY1 - CY0) * props.series[j][k]) / yMax).toFixed(1)}`;
    }
    return d;
  };

  const counter = (x: number, color: string, name: string, label: string, amount: string, sub: string) => (
    <div style={{ position: "absolute", left: x - 245, width: 490, top: FLOOR + 40, background: c.card, border: `5px solid ${c.ink}`,
      borderRadius: 26, padding: "12px 20px", boxShadow: `0 7px 0 ${c.ink}`, transform: `scale(${0.96 + 0.04 * pop})` }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline" }}>
        <div style={{ fontSize: 32, fontWeight: 900, color }}>{name}</div>
        <div style={{ fontSize: 22, fontWeight: 700, color: c.muted }}>{label}</div>
      </div>
      <div style={{ fontSize: 56, fontWeight: 900, color: c.ink, fontVariantNumeric: "tabular-nums", lineHeight: 1.1 }}>{amount}</div>
      <div style={{ fontSize: 22, fontWeight: 700, color: c.muted }}>{sub}</div>
    </div>
  );

  return (
    <AbsoluteFill style={{ background: c.bg1, fontFamily: font, color: c.ink }}>
      <svg width={1080} height={1920} style={{ position: "absolute", inset: 0 }}>
        <defs>
          <clipPath id="left"><rect x={0} y={0} width={540} height={1920} /></clipPath>
          <clipPath id="right"><rect x={540} y={0} width={540} height={1920} /></clipPath>
        </defs>
        <g transform={`translate(540 1000) scale(${zoom}) translate(-540 -1000)`}>
          {split ? (
            <>
              <g clipPath="url(#left)"><Scene kind={leftScene} t={t} /></g>
              <g clipPath="url(#right)"><Scene kind={rightScene} t={t + 7} /></g>
            </>
          ) : <Scene kind={leftScene} t={t} />}
          {/* thought bubbles while the choices are explained */}
          {isKind("choices") ? [{ x: spenderX, icon: props.icon, color: c.spend }, { x: saverX, icon: "fund", color: c.save }].map((b) => (
            <g key={b.icon} transform={`translate(${b.x + 130}, ${FLOOR - 640}) scale(${pop})`}>
              <circle r={78} fill="#fff" stroke={c.ink} strokeWidth={5} />
              <circle cx={-70} cy={70} r={14} fill="#fff" stroke={c.ink} strokeWidth={5} />
              <Icon kind={b.icon} color={b.color} />
            </g>
          )) : null}
          <Character name={props.saver} x={saverX} y={FLOOR} t={t} action={seg.saverAction} age={ageFrac} scale={charScale} />
          <Character name={props.spender} x={spenderX} y={FLOOR} t={t} action={seg.spenderAction} age={ageFrac} scale={charScale} />
          {isKind("crash") && props.fall ? (
            <g transform={`translate(${saverX}, ${FLOOR - 700}) rotate(-8) scale(${pop})`}>
              <rect x={-160} y={-50} width={320} height={84} rx={14} fill="#C0392B" stroke={c.ink} strokeWidth={5} />
              <text x={0} y={10} fill="#fff" fontSize={44} fontWeight={900} textAnchor="middle" fontFamily={font}>{props.fall.label}</text>
            </g>
          ) : null}
        </g>
        {split ? <line x1={540} x2={540} y1={0} y2={FLOOR} stroke={c.ink} strokeWidth={8} /> : null}
      </svg>

      {/* top: brand, age pill, captions */}
      <div style={{ position: "absolute", top: 96, left: 0, right: 0, textAlign: "center", fontSize: 28, fontWeight: 900, letterSpacing: 3,
        color: c.ink, opacity: 0.75 }}>{props.channelName.toUpperCase()}</div>
      {!isKind("hook") ? (
        <div style={{ position: "absolute", top: 140, left: 0, right: 0, display: "flex", justifyContent: "center" }}>
          <div style={{ background: c.ink, color: c.bg1, borderRadius: 999, padding: "8px 30px", fontSize: 44, fontWeight: 900,
            fontVariantNumeric: "tabular-nums", transform: `scale(${0.9 + 0.1 * pop})` }}>
            {inReveal ? `${props.endAge - props.startAge} years later · age ${props.endAge}` : `${year} · age ${Math.round(ageNow)}`}
          </div>
        </div>
      ) : (
        <div style={{ position: "absolute", top: 140, left: 50, right: 50, textAlign: "center", fontSize: 76, fontWeight: 900, lineHeight: 1.04,
          transform: `scale(${0.85 + 0.15 * pop})`, textShadow: "0 4px 0 #fff, 0 -4px 0 #fff, 4px 0 0 #fff, -4px 0 0 #fff" }}>{props.hookText}</div>
      )}
      {cap ? (
        <div style={{ position: "absolute", top: isKind("hook") ? 360 : 250, left: 50, right: 50, display: "flex", justifyContent: "center" }}>
          <div style={{ background: "rgba(255,255,255,0.94)", border: `5px solid ${c.ink}`, borderRadius: 24, padding: "10px 24px",
            fontSize: 54, fontWeight: 900, lineHeight: 1.12, textAlign: "center", boxShadow: `0 6px 0 ${c.ink}` }}>
            {cap.words.map((w, i) => (
              <span key={i} style={{ color: t >= w.start && t < w.end + 0.08 ? c.spend : c.ink }}>{w.text} </span>
            ))}
          </div>
        </div>
      ) : null}
      {split ? (
        <div style={{ position: "absolute", top: FLOOR - 110, left: 0, right: 0, display: "flex", justifyContent: "center" }}>
          <div style={{ background: c.spend, color: "#fff", border: `4px solid ${c.ink}`, borderRadius: 12, padding: "4px 16px",
            fontSize: 28, fontWeight: 900, transform: `rotate(-3deg) scale(${pop})` }}>MEANWHILE</div>
        </div>
      ) : null}

      {/* counters under the friends */}
      {showMoney ? (
        <>
          {counter(saverX, c.save, props.saver, isKind("choices") ? `${props.investPerMonth}/mo` : "index fund",
            isKind("choices") ? props.investPerMonth : inReveal ? props.final.value : usd(val("v")),
            isKind("choices") ? props.saveLabel : inReveal ? `in the fund · ${props.final.putIn} put in` : "in the fund")}
          {counter(spenderX, c.spend, props.spender, isKind("choices") ? `${props.spendPerMonth}/mo` : "habit",
            isKind("choices") ? props.spendPerMonth : inReveal ? props.final.spent : usd(val("s")),
            isKind("choices") ? props.spendLabel : "spent so far")}
        </>
      ) : null}

      {inReveal ? (
        <svg width={1080} height={1920} style={{ position: "absolute", inset: 0 }}>
          <rect x={80} y={1480} width={920} height={250} rx={24} fill="rgba(255,255,255,0.94)" stroke={c.ink} strokeWidth={4} />
          <path d={line("p")} fill="none" stroke={c.muted} strokeWidth={4} strokeDasharray="10 10" />
          <path d={line("s")} fill="none" stroke={c.spend} strokeWidth={8} strokeLinecap="round" />
          <path d={line("v")} fill="none" stroke={c.save} strokeWidth={8} strokeLinecap="round" />
          <text x={110} y={1712} fill={c.save} fontSize={24} fontWeight={800} fontFamily={font}>— {props.saver}'s fund</text>
          <text x={420} y={1712} fill={c.spend} fontSize={24} fontWeight={800} fontFamily={font}>— {props.spender}'s spending</text>
          <text x={790} y={1712} fill={c.muted} fontSize={24} fontWeight={800} fontFamily={font}>- - put in</text>
        </svg>
      ) : null}

      <div style={{ position: "absolute", top: 1760, left: 60, right: 60, fontSize: 21, fontWeight: 600, color: c.muted, textAlign: "center", lineHeight: 1.3 }}>
        {props.footer}
      </div>

      {wipeX !== null ? (
        <div style={{ position: "absolute", top: -200, bottom: -200, left: wipeX, width: 1300, background: c.ink, transform: "skewX(-12deg)" }}>
          <div style={{ position: "absolute", top: 0, bottom: 0, left: 0, width: 60, background: c.spend }} />
          <div style={{ position: "absolute", top: 0, bottom: 0, right: 0, width: 60, background: c.save }} />
        </div>
      ) : null}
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
