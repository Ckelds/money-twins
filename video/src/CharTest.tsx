// Side by side: the old twins (left) and the new rig (right), going through every action. For checking by eye.
import React from "react";
import { AbsoluteFill, useCurrentFrame } from "remotion";
import "./fonts";
import { ACTIONS, Character } from "./Character";
import { CharacterOld } from "./CharacterOld";
import { C, Defs, InkText, body } from "./theme";

const STEP = 2.6;
export const CharTest: React.FC = () => {
  const frame = useCurrentFrame();
  const time = frame / 30;
  const i = Math.floor(time / STEP) % ACTIONS.length;
  const a = ACTIONS[i], prev = ACTIONS[(i + ACTIONS.length - 1) % ACTIONS.length];
  const t = time - Math.floor(time / STEP) * STEP;
  const age = (Math.floor(time / STEP / ACTIONS.length) % 2) ? 0.8 : 0.1;
  return (
    <AbsoluteFill style={{ backgroundColor: C.paper }}>
      <svg width={1920} height={1080} viewBox="0 0 1920 1080">
        <Defs frame={frame} />
        <rect width={1920} height={1080} fill={C.paper} />
        <line x1={960} x2={960} y1={0} y2={1080} stroke={C.ink} strokeWidth={6} />
        <InkText x={480} y={90} size={56} fill={C.white}>BEFORE</InkText>
        <InkText x={1440} y={90} size={56} fill={C.mustard}>AFTER</InkText>
        <g filter="url(#boil)">
          <g transform="translate(300, 900) scale(0.95)"><CharacterOld name="Max" action={a} age={age} t={time} cup="coffee" /></g>
          <g transform="translate(660, 900) scale(0.95)"><CharacterOld name="Sam" action={a} age={age} t={time} facing={-1} /></g>
          <g transform="translate(1260, 900) scale(0.95)"><Character name="Max" action={a} from={prev} blend={t / 0.3} age={age} t={time} cup="coffee" /></g>
          <g transform="translate(1620, 900) scale(0.95)"><Character name="Sam" action={a} from={prev} blend={t / 0.3} age={age} t={time} facing={-1} /></g>
        </g>
        <text x={960} y={1040} fontSize={44} fontFamily={body} fontWeight={800} textAnchor="middle" fill={C.ink}>{`${a} · age ${age < 0.5 ? 27 : 41}`}</text>
      </svg>
    </AbsoluteFill>
  );
};
