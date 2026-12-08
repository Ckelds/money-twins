// YouTube thumbnails, 1280x720, from the same props as the video. Three layouts show the dilemma (the two choices),
// never the final number (owner's rule); the twins' poses come from the outcome, so the saver does not always cheer.
// `Thumbnail` is uploaded with the video; `ThumbB` and `ThumbC` are the other two layouts, for YouTube Studio's
// "Test & compare". Which layout is uploaded rotates per video (`thumbLayout`).
import React from "react";
import { AbsoluteFill } from "remotion";
import "./fonts";
import { Action, Character } from "./Character";
import { Obj } from "./Objects";
import { C, Defs, InkText, body, display, mix } from "./theme";
import { Rays, TWIN, TwinsLongProps, wrap } from "./TwinsLong";

type TP = TwinsLongProps & { outcome?: "saver_up" | "saver_down" | "spender_ahead"; thumbLayout?: number };

const Frame: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <AbsoluteFill style={{ background: C.ink }}><svg width={1280} height={720}><Defs frame={0} />{children}</svg></AbsoluteFill>
);

/** Poses that fit how the story ends. */
const poses = (p: TP): { saver: Action; spender: Action } => {
  switch (p.outcome) {
    case "saver_down": return { saver: "facepalm", spender: "relax" };
    case "spender_ahead": return { saver: "shock", spender: "cheer" };
    default: return { saver: "cheer", spender: "shock" };
  }
};
const pose = (p: TP, name: string) => (name === p.saver ? poses(p).saver : poses(p).spender);

/** A label card for one choice: its icon and words, no amounts of the result. */
const ChoiceCard: React.FC<{ x: number; y: number; w: number; icon: string; text: string; color: string; rot: number; maxBottom?: number }> = (
  { x, y, w, icon, text, color, rot, maxBottom = 700 }) => {
  const lines = wrap(text.toUpperCase(), Math.max(8, Math.floor((w - 150) / 26)));
  const h = 70 + lines.length * 44;
  const cy = Math.min(y, maxBottom - h / 2);
  return (
    <g transform={`translate(${x}, ${cy}) rotate(${rot})`}>
      <rect x={-w / 2 + 8} y={-h / 2 + 10} width={w} height={h} rx={24} fill={C.ink} opacity={0.35} />
      <rect x={-w / 2} y={-h / 2} width={w} height={h} rx={24} fill={C.white} stroke={C.ink} strokeWidth={8} />
      <rect x={-w / 2} y={-h / 2} width={18} height={h} rx={8} fill={color} />
      <g transform={`translate(${-w / 2 + 75}, 0)`} filter="url(#boil)"><Obj kind={icon} size={95} t={0.4} color={icon === "fund" ? C.green : undefined} /></g>
      {lines.map((l, k) => <text key={k} x={-w / 2 + 135} y={-((lines.length - 1) * 44) / 2 + k * 44 + 15} fontSize={40} fontFamily={display} fill={C.ink}>{l}</text>)}
    </g>
  );
};

/** Layout 1: the fork in the road. The question on top, each twin under his choice. */
const ThumbFork: React.FC<TP> = (p) => {
  const lines = wrap(p.thumbText.toUpperCase(), 18);
  const left = p.spender === "Max";
  const at = (name: string) => (name === "Max" ? 320 : 960);
  return (
    <Frame>
      <g transform="scale(0.6667)"><Rays t={1} color={C.navy} cx={960} cy={1000} /></g>
      <path d="M 640 720 L 640 520 M 640 520 L 330 330 M 640 520 L 950 330" stroke={C.ink} strokeWidth={46} strokeLinecap="round" fill="none" />
      <path d="M 640 720 L 640 520 M 640 520 L 330 330 M 640 520 L 950 330" stroke={C.paperDark} strokeWidth={30} strokeLinecap="round" fill="none" />
      <g filter="url(#boil)">
        {(["Max", "Sam"] as const).map((n) => (
          <g key={n} transform={`translate(${at(n)}, 760) scale(0.78)`}><Character name={n} action={pose(p, n)} age={0.45} t={0.4} facing={n === "Max" ? 1 : -1} /></g>
        ))}
      </g>
      <ChoiceCard x={left ? 320 : 960} y={250} w={520} icon={p.icon} text={p.spendLabel} color={C.red} rot={-3} />
      <ChoiceCard x={left ? 960 : 320} y={250} w={520} icon="fund" text={p.saveLabel} color={C.green} rot={3} />
      {lines.map((l, k) => <InkText key={k} x={640} y={92 + k * 84} size={84} fill={k === lines.length - 1 ? C.mustard : C.white} stroke={15}>{l}</InkText>)}
      <rect x={6} y={6} width={1268} height={708} rx={18} fill="none" stroke={C.ink} strokeWidth={12} />
    </Frame>
  );
};

/** Layout 2: two portraits with VS between them, each over the choice he made. */
const ThumbVs: React.FC<TP> = (p) => {
  const lines = wrap(p.thumbText.toUpperCase(), 22);
  const side = (name: string, k: number) => {
    const saver = name === p.saver;
    const cx = k ? 960 : 320;
    return (
      <g key={name}>
        <defs><clipPath id={`vs${k}`}><circle cx={cx} cy={350} r={225} /></clipPath></defs>
        <circle cx={cx} cy={350} r={225} fill={mix(TWIN[name], C.white, 0.35)} />
        <g clipPath={`url(#vs${k})`} filter="url(#boil)">
          <g transform={`translate(${cx}, 1020) scale(1.6)`}><Character name={name} action={pose(p, name)} age={0.45} t={0.4} facing={k ? -1 : 1} /></g>
        </g>
        <circle cx={cx} cy={350} r={225} fill="none" stroke={C.ink} strokeWidth={12} />
        <ChoiceCard x={cx} y={640} w={580} icon={saver ? "fund" : p.icon} text={saver ? p.saveLabel : p.spendLabel} color={saver ? C.green : C.red} rot={k ? 3 : -3} />
      </g>
    );
  };
  return (
    <Frame>
      <g transform="scale(0.6667)"><Rays t={1} color={C.paperDark} /></g>
      {side("Max", 0)}
      {side("Sam", 1)}
      <g transform="translate(640, 350) rotate(-8)">
        <circle r={95} fill={C.red} stroke={C.ink} strokeWidth={10} />
        <text y={36} fontSize={100} fontFamily={display} textAnchor="middle" fill={C.white} stroke={C.ink} strokeWidth={5} paintOrder="stroke">VS</text>
      </g>
      {lines.map((l, k) => <InkText key={k} x={640} y={78 + k * 80} size={76} fill={C.white} stroke={14}>{l}</InkText>)}
    </Frame>
  );
};

/** Layout 3: the two lines over the years, unlabelled, with a big question mark where the answer would be. */
const ThumbLines: React.FC<TP> = (p) => {
  const n = p.series.length;
  const top = Math.max(...p.series.map((s) => Math.max(s.v, s.s))) * 1.05 || 1;
  const X0 = 60, X1 = 900, Y0 = 250, Y1 = 690;
  const path = (k: "v" | "s") => p.series.map((s, j) => `${j ? "L" : "M"}${(X0 + ((X1 - X0) * j) / (n - 1)).toFixed(1)},${(Y1 - ((Y1 - Y0) * s[k]) / top).toFixed(1)}`).join("");
  const lines = wrap(p.thumbText.toUpperCase(), 14);
  const { saver, spender } = poses(p);
  return (
    <Frame>
      <rect width={1280} height={720} fill={C.paperDark} />
      {Array.from({ length: 14 }, (_, i) => <line key={i} x1={0} x2={1280} y1={i * 54} y2={i * 54} stroke={C.paperShade} strokeWidth={2} opacity={0.8} />)}
      <path d={path("s")} fill="none" stroke={C.ink} strokeWidth={30} strokeLinecap="round" strokeLinejoin="round" />
      <path d={path("s")} fill="none" stroke={C.red} strokeWidth={18} strokeLinecap="round" strokeLinejoin="round" />
      <path d={path("v")} fill="none" stroke={C.ink} strokeWidth={30} strokeLinecap="round" strokeLinejoin="round" />
      <path d={path("v")} fill="none" stroke={C.green} strokeWidth={18} strokeLinecap="round" strokeLinejoin="round" />
      <g filter="url(#boil)">
        <g transform="translate(1010, 720) scale(0.58)"><Character name={p.saver} action={saver} age={0.45} t={0.4} facing={-1} /></g>
        <g transform="translate(1190, 720) scale(0.5)"><Character name={p.spender} action={spender} age={0.45} t={0.4} facing={-1} /></g>
        <g transform="translate(1120, 250) rotate(10)"><Obj kind={p.icon} size={150} t={0.4} /></g>
      </g>
      <g transform="translate(960, 230) rotate(8)">
        <circle r={78} fill={C.mustard} stroke={C.ink} strokeWidth={9} />
        <text y={40} fontSize={120} fontFamily={display} textAnchor="middle" fill={C.ink}>?</text>
      </g>
      {lines.map((l, k) => <InkText key={k} x={60} y={110 + k * 96} size={96} anchor="start" fill={k === lines.length - 1 ? C.mustard : C.white} stroke={16}>{l}</InkText>)}
      <rect x={6} y={6} width={1268} height={708} rx={18} fill="none" stroke={C.ink} strokeWidth={12} />
    </Frame>
  );
};

const LAYOUTS = [ThumbFork, ThumbVs, ThumbLines];
const pick = (p: TP, k: number) => LAYOUTS[((p.thumbLayout ?? 0) + k) % LAYOUTS.length];

export const Thumbnail: React.FC<TP> = (p) => React.createElement(pick(p, 0), p);
export const ThumbB: React.FC<TP> = (p) => React.createElement(pick(p, 1), p);
export const ThumbC: React.FC<TP> = (p) => React.createElement(pick(p, 2), p);
