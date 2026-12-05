// Contact sheets for checking the drawings by eye (not used in videos).
import React from "react";
import { AbsoluteFill, useCurrentFrame } from "remotion";
import { C, Defs, FPS, H, W, body } from "./theme";
import { Place, PLACE_KINDS } from "./Places";
import { Obj, OBJECT_KINDS } from "./Objects";
import { Character, ACTIONS } from "./Character";

const Label: React.FC<{ x: number; y: number; text: string; size?: number }> = ({ x, y, text, size = 22 }) => (
  <text x={x} y={y} fontSize={size} fontFamily={body} fontWeight={800} textAnchor="middle" fill={C.ink}>{text}</text>
);

export const PlacesSheet: React.FC<{ t?: number }> = ({ t = 1.5 }) => {
  const frame = useCurrentFrame();
  return (
    <AbsoluteFill style={{ background: C.ink }}>
      <svg width={W} height={H}>
        <Defs frame={frame} />
        {PLACE_KINDS.map((k, i) => (
          <g key={k} transform={`translate(${(i % 4) * 270}, ${Math.floor(i / 4) * 480}) scale(0.25)`}>
            <svg width={W} height={H} overflow="hidden"><g filter="url(#boil)"><Place kind={k} t={t + frame / FPS} /></g></svg>
            <rect width={W} height={H} fill="none" stroke={C.ink} strokeWidth={12} />
            <text x={30} y={110} fontSize={90} fontFamily={body} fontWeight={800} fill="#fff" stroke={C.ink} strokeWidth={10} paintOrder="stroke">{k}</text>
          </g>
        ))}
      </svg>
    </AbsoluteFill>
  );
};

export const ObjectsSheet: React.FC<{ t?: number }> = ({ t = 1 }) => {
  const frame = useCurrentFrame();
  return (
    <AbsoluteFill style={{ background: C.paper }}>
      <svg width={W} height={H}>
        <Defs frame={frame} />
        {OBJECT_KINDS.map((k, i) => (
          <g key={k} transform={`translate(${(i % 4) * 270 + 135}, ${Math.floor(i / 4) * 370 + 190})`}>
            <g filter="url(#boil)"><Obj kind={k} size={230} t={t + frame / FPS} /></g>
            <Label x={0} y={165} text={k} size={30} />
          </g>
        ))}
      </svg>
    </AbsoluteFill>
  );
};

export const CastSheet: React.FC<{ t?: number }> = ({ t = 1 }) => {
  const frame = useCurrentFrame();
  return (
    <AbsoluteFill style={{ background: C.paper }}>
      <svg width={W} height={H}>
        <Defs frame={frame} />
        {ACTIONS.map((a, i) => (
          <g key={a} transform={`translate(${(i % 4) * 270 + 135}, ${Math.floor(i / 4) * 480 + 400})`}>
            <g filter="url(#boil)">
              <g transform="translate(-62, 0) scale(0.4)"><Character name="Max" action={a} age={(i % 4) / 3} t={t + frame / FPS} cup="party" /></g>
              <g transform="translate(66, 0) scale(0.4)"><Character name="Sam" action={a} age={(i % 4) / 3} t={t + frame / FPS} facing={-1} /></g>
            </g>
            <Label x={0} y={40} text={`${a} · age ${25 + Math.round(((i % 4) / 3) * 20)}`} />
          </g>
        ))}
      </svg>
    </AbsoluteFill>
  );
};
