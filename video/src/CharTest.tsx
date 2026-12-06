// A short acted scene for checking the twins' motion by eye: entrances, a conversation (mouth and nods), takes,
// gestures that happen once and hold, a mirror moment, an exit. Old rig on nothing; this is the rig in use.
import React from "react";
import { AbsoluteFill, useCurrentFrame } from "remotion";
import "./fonts";
import { Character, type TwinKey, type Travel } from "./Character";
import { entryPath, rampDistance, type LookKey } from "./motion";
import { C, Defs, body } from "./theme";

const MAX_KEYS: TwinKey[] = [
  { at: 0, action: "idle" }, { at: 2.0, action: "talk" }, { at: 4.4, action: "idle" }, { at: 7.0, action: "facepalm" },
  { at: 8.6, action: "idle" }, { at: 10.0, action: "think" }, { at: 11.5, action: "cheer" }, { at: 13.5, action: "point" },
  { at: 15.5, action: "count" }, { at: 17.5, action: "worry" }, { at: 19.5, action: "idle" },
];
const SAM_KEYS: TwinKey[] = [
  { at: 0, action: "idle" }, { at: 4.2, action: "shock" }, { at: 5.6, action: "shrug" }, { at: 8.5, action: "laugh" },
  { at: 11.0, action: "idle" }, { at: 11.5, action: "cheer" }, { at: 13.5, action: "wave" }, { at: 15.5, action: "sip" },
  { at: 17.5, action: "relax" },
];
const LABELS: [number, string][] = [[0, "Sam walks in"], [2, "Max talks: mouth + nods, Sam listens"], [4.2, "Sam: a take"],
  [5.6, "Sam shrugs once"], [7, "Max facepalm"], [8.5, "Sam laughs"], [10, "Max thinks"], [11.5, "mirror moment: one hop each"],
  [13.5, "point / wave"], [15.5, "count / sip"], [17.5, "worry / relax"], [19.5, "Max walks out"]];

export const CharTest: React.FC = () => {
  const frame = useCurrentFrame();
  const t = frame / 30;
  const samIn = entryPath(t, 0.4, 2300, 1220);
  const samTravel = (tt: number): Travel | null => {
    const e = entryPath(tt, 0.4, 2300, 1220);
    return { dist: e.dist, run: false, moving: tt < 0.4 || e.moving };
  };
  const OUT = 19.6;
  const maxX = 700 - rampDistance(t - OUT, 600);
  const maxTravel = (tt: number): Travel | null => (tt >= OUT ? { dist: rampDistance(tt - OUT, 600), run: false, moving: true } : null);
  const maxLooks: LookKey[] = [{ at: 0, x: 0.6, y: 0 }, { at: 10.0, x: -0.2, y: -0.6 }, { at: 11.5, x: 0, y: 0 }, { at: 13.6, x: 0.9, y: 0 }, { at: 15.5, x: 0, y: 0.5 }];
  const samLooks: LookKey[] = [{ at: 0, x: 0.2, y: 0 }, { at: 1.6, x: 0.8, y: 0 }, { at: 5.6, x: 0, y: 0 }, { at: 7.1, x: 0.8, y: 0 }, { at: 15.5, x: 0.3, y: 0 }];
  const accents = [2.35, 2.95, 3.6, 4.1];
  const label = [...LABELS].reverse().find(([at]) => t >= at)?.[1] ?? "";
  const talkingMax = t >= 2.0 && t < 4.4;
  return (
    <AbsoluteFill style={{ backgroundColor: C.paper }}>
      <svg width={1920} height={1080} viewBox="0 0 1920 1080">
        <Defs frame={frame} />
        <rect width={1920} height={1080} fill={C.sky} />
        <rect y={860} width={1920} height={220} fill={C.paperDark} />
        <line x1={0} x2={1920} y1={860} y2={860} stroke={C.ink} strokeWidth={6} />
        <g filter="url(#boil)">
          <g transform={`translate(${maxX}, 940) scale(1.05)`}>
            <Character name="Max" t={t} age={0.15} facing={t >= OUT ? -1 : 1} keys={MAX_KEYS} looks={maxLooks} travel={maxTravel}
              accents={talkingMax ? accents : []} talking={talkingMax} />
          </g>
          <g transform={`translate(${samIn.x}, 940) scale(1.05)`}>
            <Character name="Sam" t={t} age={0.15} facing={-1} keys={SAM_KEYS} looks={samLooks} travel={samTravel} land={samIn.land} cup="coffee" />
          </g>
        </g>
        <rect x={560} y={980} width={800} height={70} rx={16} fill={C.ink} opacity={0.8} />
        <text x={960} y={1028} fontSize={38} fontFamily={body} fontWeight={800} textAnchor="middle" fill={C.white}>{label}</text>
      </svg>
    </AbsoluteFill>
  );
};
