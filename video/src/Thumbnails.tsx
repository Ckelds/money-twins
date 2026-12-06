// YouTube thumbnails, 1280x720, from the same props as the video. `Thumbnail` (the fund line shooting up, the saver
// on top, the spender's spending flat underneath) is uploaded with the video; `ThumbBigNumber` and `ThumbVersus` are
// rendered next to it for YouTube Studio's "Test & compare". Every figure comes from the props (data.json).
import React from "react";
import { AbsoluteFill } from "remotion";
import "./fonts";
import { Character } from "./Character";
import { Obj } from "./Objects";
import { C, Defs, InkText, body, display, mix } from "./theme";
import { Rays, TWIN, TwinsLongProps, wrap } from "./TwinsLong";

const Frame: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <AbsoluteFill style={{ background: C.ink }}><svg width={1280} height={720}><Defs frame={0} />{children}</svg></AbsoluteFill>
);

/** Thumbnail option: one huge number, the saver cheering, the spender's total small. */
export const ThumbBigNumber: React.FC<TwinsLongProps> = (p) => {
  const lines = wrap(p.thumbText.toUpperCase(), 12);
  return (
    <Frame>
      <g filter="url(#boil)"><g transform="scale(0.6667)"><Rays t={1} color={C.green} cx={1300} cy={600} /></g></g>
      <g filter="url(#boil)" transform="translate(250, 860) scale(1.25)">
        <Character name={p.saver} action="cheer" age={1} t={0.4} />
      </g>
      {lines.map((l, k) => <InkText key={k} x={850} y={130 + k * 100} size={100} fill={k === lines.length - 1 ? C.mustard : C.white} stroke={16}>{l}</InkText>)}
      <g transform="translate(850, 470) rotate(-4)">
        <rect x={-380} y={-110} width={760} height={200} rx={30} fill={C.ink} opacity={0.4} transform="translate(10, 12)" />
        <rect x={-380} y={-110} width={760} height={200} rx={30} fill={C.white} stroke={C.ink} strokeWidth={9} />
        <text y={45} fontSize={150} fontFamily={display} textAnchor="middle" fill={C.green} stroke={C.ink} strokeWidth={6} paintOrder="stroke">{p.final.value}</text>
      </g>
      <g transform="translate(470, 640) rotate(8)" filter="url(#boil)"><Obj kind={p.icon} size={150} t={0.4} /></g>
      <g transform="translate(850, 640)">
        <rect x={-260} y={-40} width={520} height={80} rx={20} fill={C.red} stroke={C.ink} strokeWidth={6} />
        <text y={16} fontSize={44} fontFamily={display} textAnchor="middle" fill={C.white}>{`vs. ${p.final.spent} spent`}</text>
      </g>
    </Frame>
  );
};

/** Thumbnail option: two big portraits with VS between them and each twin's result under him. */
export const ThumbVersus: React.FC<TwinsLongProps> = (p) => {
  const lines = wrap(p.thumbText.toUpperCase(), 22);
  const side = (name: string, k: number) => {
    const saver = name === p.saver;
    const cx = k ? 960 : 320;
    return (
      <g key={name}>
        <defs><clipPath id={`vs${k}`}><circle cx={cx} cy={330} r={235} /></clipPath></defs>
        <circle cx={cx} cy={330} r={235} fill={mix(TWIN[name], C.white, 0.35)} />
        <g clipPath={`url(#vs${k})`} filter="url(#boil)">
          <g transform={`translate(${cx}, 1010) scale(1.6)`}><Character name={name} action={saver ? "cheer" : "shock"} age={1} t={0.4} facing={k ? -1 : 1} /></g>
        </g>
        <circle cx={cx} cy={330} r={235} fill="none" stroke={C.ink} strokeWidth={12} />
        <g transform={`translate(${cx}, 625) rotate(${k ? 3 : -3})`}>
          <rect x={-230} y={-62} width={460} height={124} rx={24} fill={C.white} stroke={C.ink} strokeWidth={8} />
          <text y={-24} fontSize={26} fontFamily={body} fontWeight={800} textAnchor="middle" fill={C.inkSoft}>{saver ? `${name}'s fund` : `${name} spent`}</text>
          <text y={44} fontSize={64} fontFamily={display} textAnchor="middle" fill={saver ? C.green : C.red} stroke={C.ink} strokeWidth={4} paintOrder="stroke">
            {saver ? p.final.value : p.final.spent}</text>
        </g>
      </g>
    );
  };
  return (
    <Frame>
      <g transform="scale(0.6667)"><Rays t={1} color={C.paperDark} /></g>
      {side("Max", 0)}
      {side("Sam", 1)}
      <g transform="translate(640, 330) rotate(-8)">
        <circle r={95} fill={C.red} stroke={C.ink} strokeWidth={10} />
        <text y={36} fontSize={100} fontFamily={display} textAnchor="middle" fill={C.white} stroke={C.ink} strokeWidth={5} paintOrder="stroke">VS</text>
      </g>
      {lines.map((l, k) => <InkText key={k} x={640} y={78 + k * 80} size={76} fill={C.white} stroke={14}>{l}</InkText>)}
    </Frame>
  );
};

/** Thumbnail option: the fund line shooting up with the saver on top and the spender at the bottom. */
export const Thumbnail: React.FC<TwinsLongProps> = (p) => {
  const n = p.series.length;
  const top = Math.max(p.final.valueNum, p.final.spentNum) * 1.05;
  const X0 = 60, X1 = 1000, Y0 = 210, Y1 = 690;
  const path = (k: "v" | "s") => p.series.map((s, j) => `${j ? "L" : "M"}${(X0 + ((X1 - X0) * j) / (n - 1)).toFixed(1)},${(Y1 - ((Y1 - Y0) * s[k]) / top).toFixed(1)}`).join("");
  const lines = wrap(p.thumbText.toUpperCase(), 14);
  return (
    <Frame>
      <rect width={1280} height={720} fill={C.paperDark} />
      {Array.from({ length: 14 }, (_, i) => <line key={i} x1={0} x2={1280} y1={i * 54} y2={i * 54} stroke={C.paperShade} strokeWidth={2} opacity={0.8} />)}
      <path d={path("s")} fill="none" stroke={C.ink} strokeWidth={30} strokeLinecap="round" strokeLinejoin="round" />
      <path d={path("s")} fill="none" stroke={C.red} strokeWidth={18} strokeLinecap="round" strokeLinejoin="round" />
      <path d={path("v")} fill="none" stroke={C.ink} strokeWidth={30} strokeLinecap="round" strokeLinejoin="round" />
      <path d={path("v")} fill="none" stroke={C.green} strokeWidth={18} strokeLinecap="round" strokeLinejoin="round" />
      <g filter="url(#boil)">
        <g transform={`translate(1110, ${Y0 + 150}) scale(0.62)`}><Character name={p.saver} action="cheer" age={1} t={0.4} facing={-1} /></g>
        <g transform={`translate(1110, 720) scale(0.5)`}><Character name={p.spender} action="shrug" age={1} t={0.4} facing={-1} /></g>
        <g transform="translate(960, 600) rotate(-8)"><Obj kind={p.icon} size={190} t={0.4} /></g>
      </g>
      <g transform={`translate(830, ${Y0 - 20}) rotate(-4)`}>
        <rect x={-190} y={-50} width={380} height={100} rx={22} fill={C.white} stroke={C.ink} strokeWidth={7} />
        <text y={26} fontSize={74} fontFamily={display} textAnchor="middle" fill={C.green} stroke={C.ink} strokeWidth={4} paintOrder="stroke">{p.final.value}</text>
      </g>
      <g transform={`translate(700, ${Y1 - ((Y1 - Y0) * p.final.spentNum) / top + 40}) rotate(-3)`}>
        <rect x={-170} y={-34} width={340} height={68} rx={18} fill={C.red} stroke={C.ink} strokeWidth={6} />
        <text y={14} fontSize={40} fontFamily={display} textAnchor="middle" fill={C.white}>{`${p.final.spent} spent`}</text>
      </g>
      {lines.map((l, k) => <InkText key={k} x={60} y={110 + k * 96} size={96} anchor="start" fill={k === lines.length - 1 ? C.mustard : C.white} stroke={16}>{l}</InkText>)}
      <rect x={6} y={6} width={1268} height={708} rx={18} fill="none" stroke={C.ink} strokeWidth={12} />
    </Frame>
  );
};
