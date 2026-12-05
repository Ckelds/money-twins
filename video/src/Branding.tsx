// Channel art for YouTube (not used in videos): profile picture 800x800 and banner 2560x1440.
// Banner safe area (visible on every device) is the centre 1546x423; everything important stays inside it.
import React from "react";
import { AbsoluteFill } from "remotion";
import { C, Defs, InkText, body, display } from "./theme";
import { Character } from "./Character";
import { Obj } from "./Objects";

const Grain: React.FC<{ w: number; h: number; color: string }> = ({ w, h, color }) => (
  <>
    <rect width={w} height={h} fill={color} />
    <rect width={w} height={h} filter="url(#grain)" />
  </>
);

const Rays: React.FC<{ cx: number; cy: number; n?: number; len?: number; opacity?: number }> = ({ cx, cy, n = 20, len = 2200, opacity = 0.13 }) => (
  <g transform={`translate(${cx}, ${cy})`}>
    {Array.from({ length: n }, (_, i) => (
      <path key={i} d={`M 0 0 L ${-len * 0.09} ${-len} L ${len * 0.09} ${-len} Z`} transform={`rotate(${(i * 360) / n})`} fill="#fff" opacity={opacity} />
    ))}
  </g>
);

/** Profile picture: the twins side by side on money green. YouTube shows it as a circle, down to 98 px. */
export const ChannelAvatar: React.FC = () => (
  <AbsoluteFill>
    <svg width={800} height={800}>
      <Defs frame={0} />
      <Grain w={800} h={800} color={C.green} />
      <Rays cx={400} cy={430} n={16} len={900} opacity={0.16} />
      <circle cx={400} cy={400} r={392} fill="none" stroke={C.ink} strokeWidth={16} />
      <g filter="url(#boil)">
        <g transform="translate(272, 905) scale(1.32)"><Character name="Max" action="cheer" t={0.35} /></g>
        <g transform="translate(528, 905) scale(1.32)"><Character name="Sam" action="cheer" t={0.35} facing={-1} /></g>
        <g transform="translate(400, 640)"><Obj kind="coin" size={190} t={0} /></g>
      </g>
    </svg>
  </AbsoluteFill>
);

const BW = 2560, BH = 1440;
const SAFE = { x: (BW - 1546) / 2, y: (BH - 423) / 2, w: 1546, h: 423 };

/** Banner: title and tagline in the safe area, the twins at its edges, money doodles outside it. */
export const ChannelBanner: React.FC<{ showSafe?: boolean }> = ({ showSafe = false }) => {
  const floor = SAFE.y + SAFE.h - 8;
  const doodles: [string, number, number, number, number][] = [
    ["coffee", 210, 330, 210, -10], ["fund", 2330, 330, 230, 8], ["bill", 380, 1130, 200, 14], ["coin", 2200, 1120, 170, 0],
    ["phone", 140, 760, 170, -12], ["piggy", 2420, 760, 200, 6], ["plane", 820, 250, 190, -8], ["calendar", 1760, 240, 170, 6],
    ["car", 950, 1210, 200, 0], ["money_bag", 1640, 1200, 190, -6], ["party", 2440, 1250, 170, 10], ["food", 120, 1300, 170, -6],
  ];
  return (
    <AbsoluteFill>
      <svg width={BW} height={BH}>
        <Defs frame={0} />
        <Grain w={BW} h={BH} color={C.paper} />
        <Rays cx={BW / 2} cy={BH / 2 + 60} n={28} len={2000} opacity={0.5} />
        {/* ledger lines */}
        {Array.from({ length: 24 }, (_, i) => (
          <line key={i} x1={0} x2={BW} y1={i * 64} y2={i * 64} stroke={C.paperShade} strokeWidth={2} opacity={0.5} />
        ))}
        <g filter="url(#boil)">
          {doodles.map(([k, x, y, s, r]) => (
            <g key={k} transform={`translate(${x}, ${y}) rotate(${r})`} opacity={0.9}><Obj kind={k} size={s} t={0} /></g>
          ))}
          <g transform={`translate(${SAFE.x + 105}, ${floor}) scale(0.74)`}><Character name="Max" action="cheer" t={0.35} /></g>
          <g transform={`translate(${SAFE.x + SAFE.w - 105}, ${floor}) scale(0.74)`}><Character name="Sam" action="cheer" t={0.35} facing={-1} /></g>
        </g>
        <InkText x={BW / 2} y={SAFE.y + 165} size={150} fill={C.white} stroke={16} letterSpacing={4}>
          MONEY <tspan fill={C.green}>TWINS</tspan>
        </InkText>
        <text x={BW / 2} y={SAFE.y + 250} fontSize={48} fontFamily={body} fontWeight={800} textAnchor="middle" fill={C.ink}>
          Same start. Two choices. Twenty years later.
        </text>
        <g transform={`translate(${BW / 2}, ${SAFE.y + 340})`}>
          <rect x={-430} y={-34} width={860} height={68} rx={20} fill={C.ink} />
          <text y={14} fontSize={38} fontFamily={body} fontWeight={800} textAnchor="middle" fill={C.mustard} letterSpacing={2}>REAL FUND HISTORY · MADE-UP TWINS</text>
        </g>
        {showSafe ? <rect x={SAFE.x} y={SAFE.y} width={SAFE.w} height={SAFE.h} fill="none" stroke="#f0f" strokeWidth={4} strokeDasharray="20 12" /> : null}
      </svg>
    </AbsoluteFill>
  );
};
