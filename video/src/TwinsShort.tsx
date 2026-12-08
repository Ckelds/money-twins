// The daily Money Twins Short (1080x1920): the long-video picture (TwinsLong.tsx, same shots, twins, camera and
// sound) in the middle of a vertical frame, the topic as a question on top with the year and age, big word-by-word
// captions below, and an age ruler. No end card: the last frame leads straight back into the first, so it loops.
import React from "react";
import { AbsoluteFill, useCurrentFrame, useVideoConfig } from "remotion";
import "./fonts";
import { LH, LW, TwinsLong, wrap, type TwinsLongProps } from "./TwinsLong";
import { C, Defs, InkText, body, clamp, display } from "./theme";

const SW = 1080, SH = 1920;
const SCALE = 0.62; // a little larger than the width allows: ~55 px of each side is cropped
const TOP = 600; // where the picture starts

export const TwinsShort: React.FC<TwinsLongProps> = (p) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const time = frame / fps;
  const shot = [...p.shots].reverse().find((s) => time >= s.start - 0.25) ?? p.shots[0];
  const row = (age: number) => {
    const m = Math.max(0, Math.min(p.series.length, Math.round((age - 25) * 12)));
    return m ? p.series[m - 1] : null;
  };
  const year = row(Math.max(26, shot?.age ?? 25))?.d.slice(0, 4) ?? String(p.startYear);
  const lines = wrap((p.topText || p.title).toUpperCase(), 15);
  const g = p.captions.find((c) => time >= c.start - 0.05 && time < c.end + 0.25);
  const words = (g as unknown as { words?: { text: string; start: number; end: number }[] })?.words ?? [];
  const age = shot?.age ?? 25;
  const span = Math.max(1, (p.endAge ?? 45) - 25);
  return (
    <AbsoluteFill style={{ backgroundColor: C.paper }}>
      <svg width={SW} height={SH} viewBox={`0 0 ${SW} ${SH}`} style={{ position: "absolute", inset: 0 }}>
        <Defs frame={frame} />
        <rect width={SW} height={SH} fill={C.paper} />
        <rect width={SW} height={SH} filter="url(#grain)" />
        <g transform={`translate(${SW / 2}, ${TOP + 300}) rotate(${time * 4})`}>
          {Array.from({ length: 20 }, (_, i) => <path key={i} d="M 0 0 L -120 -1500 L 120 -1500 Z" transform={`rotate(${i * 18})`} fill={C.sage} opacity={0.18} />)}
        </g>
        <InkText x={SW / 2} y={120} size={44} fill={C.green} stroke={8}>MONEY TWINS</InkText>
        {lines.map((l, k) => <InkText key={k} x={SW / 2} y={250 + k * 104 - (lines.length - 2) * 40} size={100}
          fill={k === lines.length - 1 ? C.mustard : C.white} stroke={16}>{l}</InkText>)}
        <g transform={`translate(${SW / 2}, ${TOP - 50}) rotate(-2)`}>
          <rect x={-190} y={-34} width={380} height={68} rx={18} fill={C.white} stroke={C.ink} strokeWidth={6} />
          <text y={16} fontSize={42} fontFamily={display} textAnchor="middle" fill={C.ink}>{`${year} · AGE ${age}`}</text>
        </g>
        {/* the frame around the picture */}
        <rect x={-8} y={TOP - 8} width={SW + 16} height={LH * SCALE + 16} fill={C.ink} />
        {/* captions: three words at a time, the spoken word lit */}
        {g ? (
          <g transform={`translate(${SW / 2}, ${TOP + LH * SCALE + 230})`}>
            <text textAnchor="middle" fontSize={92} fontFamily={display} stroke={C.ink} strokeWidth={16} paintOrder="stroke" strokeLinejoin="round">
              {(words.length ? words : [{ text: g.text, start: g.start, end: g.end }]).map((w, i) => (
                <tspan key={i} fill={time >= w.start - 0.04 ? (time < w.end + 0.05 ? C.mustard : C.white) : C.white}
                  opacity={time >= w.start - 0.04 ? 1 : 0.55}>{(i ? " " : "") + w.text.replace(/^[^\w$"'“‘]+/, "").toUpperCase()}</tspan>
              ))}
            </text>
          </g>
        ) : null}
        {/* the age ruler */}
        <g transform={`translate(0, ${SH - 170})`}>
          <line x1={110} x2={SW - 110} y1={0} y2={0} stroke={C.ink} strokeWidth={16} strokeLinecap="round" opacity={0.5} />
          <line x1={110} x2={110 + (SW - 220) * clamp((age - 25) / span)} y1={0} y2={0} stroke={C.green} strokeWidth={10} strokeLinecap="round" />
          {Array.from({ length: Math.floor(span / 5) + 1 }, (_, k) => 25 + k * 5).map((a) => <g key={a}>
            <circle cx={110 + ((SW - 220) * (a - 25)) / span} cy={0} r={8} fill={C.white} stroke={C.ink} strokeWidth={3} />
            <text x={110 + ((SW - 220) * (a - 25)) / span} y={50} fontSize={30} fontFamily={body} fontWeight={800} textAnchor="middle" fill={C.ink}>{a}</text>
          </g>)}
        </g>
      </svg>
      <div style={{ position: "absolute", left: (SW - LW * SCALE) / 2, top: TOP, width: LW, height: LH, transform: `scale(${SCALE})`, transformOrigin: "top left", overflow: "hidden" }}>
        <TwinsLong {...p} short />
      </div>
      {p.isDemo ? (
        <div style={{ position: "absolute", right: 24, top: 24, fontFamily: display, fontSize: 30, color: C.white, background: "rgba(236,106,72,0.85)",
          padding: "4px 14px", borderRadius: 10 }}>DEMO DATA</div>
      ) : null}
    </AbsoluteFill>
  );
};
