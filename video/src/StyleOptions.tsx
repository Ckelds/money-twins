// Style options for the owner to choose from (stills only, not used in videos yet).
// Scenes: "Panels" (two comic panels on ledger paper, money under each, an age ruler) and "Together" (one shared
// place across the whole frame, a thought bubble with each twin's money). The current split screen is option A.
// Thumbnails: "Big number", "Versus" and "Chart" next to the current split thumbnail.
// Every figure comes from the props (data.json); nothing here invents one.
import React from "react";
import { AbsoluteFill } from "remotion";
import "./fonts";
import { Action, Character } from "./Character";
import { Obj } from "./Objects";
import { FLOOR, Place } from "./Places";
import { C, Defs, InkText, body, display, mix } from "./theme";
import { AgeTag, Chip, LH, LW, Ledger, NameTag, Rays, TWIN, TwinsLongProps, atAge, usd, wrap, yearAt } from "./TwinsLong";

type OptionProps = TwinsLongProps & { at?: number };

/** The beat at index `at` (default: the first scene beat with money on it). */
const pick = (p: OptionProps) => {
  const i = p.at ?? p.segments.findIndex((s) => s.visual === "scene" && s.age > p.startAge + 2);
  return p.segments[Math.max(0, i)];
};
const frac = (p: TwinsLongProps, age: number) => Math.min(1, Math.max(0, (age - p.startAge) / (p.endAge - p.startAge)));

const Subtitle: React.FC<{ text: string }> = ({ text }) => (
  <div style={{ position: "absolute", left: 200, right: 200, bottom: 34, display: "flex", justifyContent: "center" }}>
    <div style={{ fontFamily: body, fontWeight: 800, fontSize: 40, color: C.white, background: "rgba(31,43,37,0.78)", borderRadius: 14, padding: "6px 22px" }}>{text}</div>
  </div>
);

/** Option B: two comic panels with a gutter, money under each panel and an age ruler. */
export const ScenePanels: React.FC<OptionProps> = (p) => {
  const b = pick(p);
  const age = b.age;
  const twins = [{ name: "Max", place: b.maxPlace, action: b.maxAction }, { name: "Sam", place: b.samPlace, action: b.samAction }];
  const PW = 870, PH = 640, PY = 150;
  return (
    <AbsoluteFill>
      <svg width={LW} height={LH}>
        <Defs frame={0} />
        <Ledger />
        {twins.map((tw, k) => {
          const x = 60 + k * (PW + 60);
          const saver = tw.name === p.saver;
          return (
            <g key={tw.name}>
              <rect x={x + 10} y={PY + 12} width={PW} height={PH} rx={28} fill={C.ink} opacity={0.3} />
              <defs><clipPath id={`pp${k}`}><rect x={x} y={PY} width={PW} height={PH} rx={28} /></clipPath></defs>
              <g clipPath={`url(#pp${k})`} filter="url(#boil)">
                <g transform={`translate(${x - 105}, ${PY - 640})`}>
                  <Place kind={tw.place} t={1 + k * 7} />
                  <g transform={`translate(540, ${FLOOR}) scale(0.95)`}>
                    <Character name={tw.name} action={tw.action as Action} age={frac(p, age)} t={1 + k} facing={k ? -1 : 1} />
                  </g>
                </g>
              </g>
              <rect x={x} y={PY} width={PW} height={PH} rx={28} fill="none" stroke={C.ink} strokeWidth={8} />
              <NameTag name={tw.name} x={x + 130} y={PY + 10} s={0.9} rot={-4} />
              <g transform={`translate(${x + PW / 2}, ${PY + PH + 80})`}>
                <rect x={-300} y={-52} width={600} height={104} rx={24} fill={C.white} stroke={C.ink} strokeWidth={6} />
                <g transform="translate(-240, 0)"><Obj kind={saver ? "fund" : p.icon} size={72} color={saver ? C.green : undefined} /></g>
                <text x={-180} y={-8} fontSize={26} fontFamily={body} fontWeight={800} fill={C.inkSoft}>{saver ? "in the fund" : "spent so far"}</text>
                <text x={-180} y={38} fontSize={52} fontFamily={display} fill={saver ? C.green : C.red} stroke={C.ink} strokeWidth={3} paintOrder="stroke">
                  {usd(atAge(p, age, saver ? "v" : "s"))}</text>
              </g>
            </g>
          );
        })}
        <AgeTag age={age} year={yearAt(p, age)} s={1} />
      </svg>
      <Subtitle text="Max's first concert stub goes into a clean," />
    </AbsoluteFill>
  );
};

/** Option C: both twins in one shared place across the whole frame, with a thought bubble of money each. */
export const SceneTogether: React.FC<OptionProps> = (p) => {
  const b = pick(p);
  const age = b.age;
  const place = b.maxPlace === b.samPlace ? b.maxPlace : "park";
  const bubble = (x: number, saver: boolean) => (
    <g transform={`translate(${x}, 210)`}>
      <circle cx={saver ? -70 : 70} cy={150} r={12} fill={C.white} stroke={C.ink} strokeWidth={5} />
      <circle cx={saver ? -40 : 40} cy={118} r={18} fill={C.white} stroke={C.ink} strokeWidth={5} />
      <path d="M -190 0 Q -210 -80 -110 -96 Q -60 -140 10 -110 Q 90 -140 150 -90 Q 230 -60 200 10 Q 220 80 130 92 Q 60 120 -10 96 Q -110 120 -160 70 Q -230 50 -190 0 Z"
        fill={C.white} stroke={C.ink} strokeWidth={7} strokeLinejoin="round" />
      <g transform="translate(-120, -6)"><Obj kind={saver ? "fund" : p.icon} size={100} color={saver ? C.green : undefined} /></g>
      <text x={-50} y={-20} fontSize={26} fontFamily={body} fontWeight={800} fill={C.inkSoft}>{saver ? "in the fund" : "spent so far"}</text>
      <text x={-54} y={32} fontSize={58} fontFamily={display} fill={saver ? C.green : C.red} stroke={C.ink} strokeWidth={3} paintOrder="stroke">
        {usd(atAge(p, age, saver ? "v" : "s"))}</text>
    </g>
  );
  return (
    <AbsoluteFill>
      <svg width={LW} height={LH}>
        <Defs frame={0} />
        <g filter="url(#boil)">
          <g transform="translate(0, -1180) scale(1.7778)"><Place kind={place} t={1} /></g>
          <g transform={`translate(640, 1010) scale(1.05)`}><Character name="Max" action={b.maxAction} age={frac(p, age)} t={1} /></g>
          <g transform={`translate(1280, 1010) scale(1.05)`}><Character name="Sam" action={b.samAction} age={frac(p, age)} t={2} facing={-1} /></g>
        </g>
        {bubble(400, p.saver === "Max")}
        {bubble(1520, p.saver === "Sam")}
        <AgeTag age={age} year={yearAt(p, age)} s={1} />
      </svg>
      <Subtitle text="Max's first concert stub goes into a clean," />
    </AbsoluteFill>
  );
};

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
export const ThumbChart: React.FC<TwinsLongProps> = (p) => {
  const n = p.series.length;
  const top = Math.max(p.final.valueNum, p.final.spentNum) * 1.05;
  const X0 = 60, X1 = 1000, Y0 = 210, Y1 = 690;
  const path = (k: "v" | "s") => p.series.map((s, j) => `${j ? "L" : "M"}${(X0 + ((X1 - X0) * j) / (n - 1)).toFixed(1)},${(Y1 - ((Y1 - Y0) * s[k]) / top).toFixed(1)}`).join("");
  const lines = wrap(p.thumbText.toUpperCase(), 14);
  return (
    <Frame>
      <rect width={1280} height={720} fill={C.paper} />
      {Array.from({ length: 14 }, (_, i) => <line key={i} x1={0} x2={1280} y1={i * 54} y2={i * 54} stroke={C.paperShade} strokeWidth={2} opacity={0.6} />)}
      <path d={path("s")} fill="none" stroke={C.ink} strokeWidth={30} strokeLinecap="round" strokeLinejoin="round" />
      <path d={path("s")} fill="none" stroke={C.red} strokeWidth={18} strokeLinecap="round" strokeLinejoin="round" />
      <path d={path("v")} fill="none" stroke={C.ink} strokeWidth={30} strokeLinecap="round" strokeLinejoin="round" />
      <path d={path("v")} fill="none" stroke={C.green} strokeWidth={18} strokeLinecap="round" strokeLinejoin="round" />
      <g filter="url(#boil)">
        <g transform={`translate(1110, ${Y0 + 150}) scale(0.62)`}><Character name={p.saver} action="cheer" age={1} t={0.4} facing={-1} /></g>
        <g transform={`translate(1110, 720) scale(0.5)`}><Character name={p.spender} action="shrug" age={1} t={0.4} facing={-1} /></g>
      </g>
      <g transform={`translate(830, ${Y0 - 20}) rotate(-4)`}>
        <rect x={-190} y={-50} width={380} height={100} rx={22} fill={C.white} stroke={C.ink} strokeWidth={7} />
        <text y={26} fontSize={74} fontFamily={display} textAnchor="middle" fill={C.green} stroke={C.ink} strokeWidth={4} paintOrder="stroke">{p.final.value}</text>
      </g>
      {lines.map((l, k) => <InkText key={k} x={60} y={110 + k * 96} size={96} anchor="start" fill={k === lines.length - 1 ? C.mustard : C.white} stroke={16}>{l}</InkText>)}
    </Frame>
  );
};
