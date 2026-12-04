// Backgrounds for the story scenes, drawn in code over the full 1080x1920 frame (the floor line is FLOOR).
// In a "Meanwhile" split each half shows its own scene, so every scene keeps something to see on both halves.
import React from "react";
import { c } from "./Icons";

export const FLOOR = 1270;
const s = { stroke: c.ink, strokeWidth: 5, strokeLinejoin: "round" as const, strokeLinecap: "round" as const };

const Wall: React.FC<{ wall: string; floor: string }> = ({ wall, floor }) => (
  <>
    <rect x={0} y={0} width={1080} height={FLOOR} fill={wall} />
    <rect x={0} y={FLOOR} width={1080} height={1920 - FLOOR} fill={floor} />
    <line x1={0} x2={1080} y1={FLOOR} y2={FLOOR} {...s} />
  </>
);

const Window: React.FC<{ x: number; y: number; w: number; h: number; sky: string; t: number }> = ({ x, y, w, h, sky, t }) => (
  <g>
    <rect x={x} y={y} width={w} height={h} rx={10} fill={sky} {...s} />
    <ellipse cx={x + ((t * 18) % (w + 120)) - 60} cy={y + h * 0.35} rx={50} ry={18} fill="#fff" opacity={0.9} />
    <line x1={x + w / 2} x2={x + w / 2} y1={y} y2={y + h} {...s} />
    <line x1={x} x2={x + w} y1={y + h / 2} y2={y + h / 2} {...s} />
  </g>
);

const Sky: React.FC<{ top: string; bottom: string }> = ({ top, bottom }) => (
  <>
    <defs>
      <linearGradient id={`sky${top.slice(1)}`} x1="0" x2="0" y1="0" y2="1">
        <stop offset="0" stopColor={top} /><stop offset="1" stopColor={bottom} />
      </linearGradient>
    </defs>
    <rect x={0} y={0} width={1080} height={FLOOR} fill={`url(#sky${top.slice(1)})`} />
  </>
);

const Cloud: React.FC<{ x: number; y: number; k?: number; fill?: string }> = ({ x, y, k = 1, fill = "#fff" }) => (
  <g transform={`translate(${x}, ${y}) scale(${k})`} fill={fill}>
    <ellipse cx={0} cy={0} rx={80} ry={34} /><ellipse cx={-50} cy={8} rx={50} ry={26} /><ellipse cx={55} cy={10} rx={55} ry={26} />
  </g>
);

const Tree: React.FC<{ x: number; k?: number }> = ({ x, k = 1 }) => (
  <g transform={`translate(${x}, ${FLOOR}) scale(${k})`}>
    <rect x={-18} y={-220} width={36} height={220} fill="#8A5A36" {...s} />
    <circle cx={0} cy={-280} r={110} fill="#4FA368" {...s} />
    <circle cx={-70} cy={-230} r={70} fill="#5DB676" {...s} />
    <circle cx={70} cy={-235} r={70} fill="#5DB676" {...s} />
  </g>
);

export const Scene: React.FC<{ kind: string; t: number }> = ({ kind, t }) => {
  switch (kind) {
    case "apartment":
      return (
        <g>
          <Wall wall="#F6D6B8" floor="#C98B5B" />
          <Window x={90} y={520} w={300} h={330} sky="#9FD3F5" t={t} />
          <rect x={620} y={560} width={170} height={130} rx={8} fill="#F2B53A" {...s} />
          <circle cx={705} cy={625} r={34} fill="#E8613C" />
          <rect x={560} y={1060} width={460} height={140} rx={40} fill="#7E9CD8" {...s} />
          <rect x={540} y={1000} width={70} height={210} rx={30} fill="#6B88C6" {...s} />
          <rect x={970} y={1000} width={70} height={210} rx={30} fill="#6B88C6" {...s} />
          <path d="M 470 1270 L 470 900 M 430 900 L 510 900 L 490 840 L 450 840 Z" fill="#FFE08A" {...s} />
        </g>
      );
    case "office":
      return (
        <g>
          <Wall wall="#DCE6EF" floor="#A9B4BF" />
          {[0, 1, 2, 3, 4, 5].map((i) => <line key={i} x1={80} x2={460} y1={540 + i * 50} y2={540 + i * 50} stroke="#B7C6D4" strokeWidth={14} />)}
          <rect x={80} y={520} width={380} height={300} fill="none" {...s} />
          <circle cx={850} cy={620} r={80} fill="#fff" {...s} />
          <path d={`M 850 620 L 850 565 M 850 620 L ${850 + Math.cos(t) * 45} ${620 + Math.sin(t) * 45}`} {...s} />
          <rect x={560} y={1010} width={460} height={30} fill="#8A6A50" {...s} />
          <rect x={700} y={900} width={180} height={110} rx={8} fill="#2E3440" {...s} />
          <rect x={0} y={1040} width={80} height={230} fill="#8A6A50" {...s} />
          <path d="M 120 1270 L 120 1150 Q 120 1080 170 1080 L 200 1080" fill="none" {...s} stroke="#4FA368" strokeWidth={22} />
        </g>
      );
    case "cafe":
      return (
        <g>
          <Wall wall="#F2D2A9" floor="#9C6B4A" />
          <rect x={70} y={480} width={420} height={280} rx={14} fill="#2F4A3A" {...s} />
          {[0, 1, 2, 3].map((i) => <line key={i} x1={110} x2={110 + 220 + (i % 2) * 90} y1={540 + i * 55} y2={540 + i * 55} stroke="#EDE6D6" strokeWidth={8} strokeLinecap="round" />)}
          {[620, 820].map((x) => <g key={x}><line x1={x} x2={x} y1={0} y2={520} {...s} /><path d={`M ${x - 50} 560 L ${x + 50} 560 L ${x + 30} 520 L ${x - 30} 520 Z`} fill="#F2B53A" {...s} /></g>)}
          <rect x={560} y={980} width={520} height={290} fill="#7A4E33" {...s} />
          <rect x={640} y={860} width={150} height={120} rx={12} fill="#B0B7BF" {...s} />
          <path d={`M 690 840 Q ${700 + Math.sin(t * 3) * 10} 810 690 780`} fill="none" {...s} stroke="#fff" />
        </g>
      );
    case "bar":
      return (
        <g>
          <Wall wall="#2B1B3D" floor="#1C1129" />
          <path d="M 0 480 Q 540 600 1080 480" fill="none" stroke="#5A4A70" strokeWidth={4} />
          {Array.from({ length: 13 }, (_, i) => {
            const x = 40 + i * 83;
            const y = 480 + 120 * (1 - ((x - 540) / 540) ** 2) * 0.95;
            const on = Math.sin(t * 5 + i * 1.3) > -0.3;
            return <circle key={i} cx={x} cy={y} r={14} fill={["#FFD166", "#EF476F", "#06D6A0", "#4CC9F0"][i % 4]} opacity={on ? 1 : 0.35} />;
          })}
          <circle cx={540} cy={700} r={70} fill="#C9D3DD" {...s} />
          {[0, 1, 2, 3].map((i) => <rect key={i} x={500 + ((i * 37 + t * 60) % 80)} y={650 + i * 25} width={14} height={14} fill="#fff" opacity={0.8} />)}
          <rect x={90} y={820} width={300} height={110} rx={55} fill="none" stroke="#FF5FA2" strokeWidth={12} />
          <rect x={0} y={1050} width={1080} height={220} fill="#4A2F5E" {...s} />
          {Array.from({ length: 6 }, (_, i) => (
            <path key={i} d={`M ${(i * 211 + t * 120) % 1080} 0 L ${(i * 211 + t * 120) % 1080 - 120} 1270`} stroke="#FFD166" strokeWidth={30} opacity={0.06} />
          ))}
        </g>
      );
    case "shop":
      return (
        <g>
          <Wall wall="#F7F1EA" floor="#D9C7B4" />
          {[560, 760, 960].map((y, r) => (
            <g key={y}>
              <rect x={40} y={y} width={440} height={16} fill="#9C6B4A" {...s} />
              {[0, 1, 2, 3, 4].map((i) => <rect key={i} x={60 + i * 84} y={y - 80 + (i % 2) * 14} width={62} height={80 - (i % 2) * 14} rx={6}
                fill={["#E8613C", "#3D7DD8", "#F2B53A", "#1F9D6B", "#B388FF"][(i + r) % 5]} {...s} />)}
            </g>
          ))}
          <line x1={600} x2={1040} y1={760} y2={760} {...s} strokeWidth={10} />
          {[0, 1, 2, 3, 4].map((i) => (
            <g key={i} transform={`translate(${640 + i * 85}, 760) rotate(${Math.sin(t * 2 + i) * 4})`}>
              <path d="M 0 0 L -40 40 L -40 200 L 40 200 L 40 40 Z" fill={["#EF476F", "#06D6A0", "#FFD166", "#4CC9F0", "#B388FF"][i]} {...s} />
            </g>
          ))}
          <rect x={640} y={520} width={320} height={120} rx={14} fill="#E8613C" {...s} />
          <text x={800} y={600} textAnchor="middle" fontSize={64} fontWeight={900} fill="#fff" fontFamily="Inter, sans-serif">SALE</text>
        </g>
      );
    case "street":
      return (
        <g>
          <Sky top="#8FD0F7" bottom="#DDF1FB" />
          <circle cx={880} cy={560} r={70} fill="#FFD166" />
          <Cloud x={200 + ((t * 20) % 900)} y={560} />
          {[[0, 700, "#E9A07A"], [200, 820, "#C77DFF"], [380, 640, "#7DB6E8"], [600, 760, "#F2B53A"], [820, 690, "#8AC926"]].map(([x, y, f]) => (
            <g key={String(x)}>
              <rect x={Number(x)} y={Number(y)} width={200} height={FLOOR - Number(y)} fill={String(f)} {...s} />
              {[0, 1, 2, 3].map((r) => [0, 1].map((col) => (
                <rect key={`${r}${col}`} x={Number(x) + 35 + col * 80} y={Number(y) + 40 + r * 90} width={45} height={55} fill="#FFF6C9" {...s} strokeWidth={3} />
              )))}
            </g>
          ))}
          <rect x={0} y={FLOOR} width={1080} height={650} fill="#9AA0A6" />
          <line x1={0} x2={1080} y1={FLOOR} y2={FLOOR} {...s} />
          <path d="M 1000 1270 L 1000 960 Q 1000 920 960 920" fill="none" {...s} strokeWidth={12} />
          <circle cx={950} cy={935} r={22} fill="#FFE08A" {...s} />
        </g>
      );
    case "kitchen":
      return (
        <g>
          <Wall wall="#EAF4F1" floor="#C9B79C" />
          {Array.from({ length: 7 }, (_, i) => Array.from({ length: 4 }, (_, j) => (
            <rect key={`${i}${j}`} x={40 + i * 140} y={760 + j * 60} width={130} height={52} fill="#D2E9E3" />
          )))}
          <rect x={0} y={1000} width={720} height={270} fill="#7FA7C9" {...s} />
          <rect x={0} y={980} width={720} height={30} fill="#E9E2D6" {...s} />
          <rect x={760} y={560} width={260} height={710} rx={20} fill="#F7F7F7" {...s} />
          <line x1={760} x2={1020} y1={820} y2={820} {...s} />
          <rect x={200} y={480} width={320} height={200} rx={10} fill="#F2B53A" {...s} />
          <circle cx={360} cy={580} r={60} fill="#fff" {...s} />
        </g>
      );
    case "beach":
      return (
        <g>
          <Sky top="#5EC8F2" bottom="#BDEBFA" />
          <circle cx={180} cy={600} r={90} fill="#FFD166" />
          <Cloud x={700 + Math.sin(t * 0.5) * 40} y={560} k={0.9} />
          <rect x={0} y={1040} width={1080} height={230} fill="#2E9CCA" />
          {[0, 1, 2].map((i) => <path key={i} d={`M ${-100 + ((t * 40 + i * 400) % 1300)} ${1080 + i * 50} q 40 -20 80 0`} fill="none" stroke="#fff" strokeWidth={6} />)}
          <rect x={0} y={FLOOR} width={1080} height={650} fill="#F3D9A4" />
          <line x1={0} x2={1080} y1={FLOOR} y2={FLOOR} {...s} />
          <path d="M 900 1270 L 940 860" {...s} strokeWidth={10} />
          <path d="M 800 880 Q 940 760 1080 880 Z" fill="#E8613C" {...s} />
        </g>
      );
    case "storm":
      return (
        <g>
          <Sky top="#3A4250" bottom="#6B7480" />
          {(t * 1.3) % 3 < 0.12 ? <rect x={0} y={0} width={1080} height={FLOOR} fill="#fff" opacity={0.35} /> : null}
          <Cloud x={250} y={540} k={1.6} fill="#2B313B" />
          <Cloud x={800} y={600} k={1.4} fill="#262B33" />
          <path d="M 120 700 L 300 760 L 420 740 L 560 900 L 700 880 L 860 1080 L 1000 1120" fill="none" stroke="#FF5C5C" strokeWidth={14} opacity={0.7} />
          <path d="M 1000 1120 l -60 -10 m 60 10 l -20 -55" stroke="#FF5C5C" strokeWidth={14} strokeLinecap="round" opacity={0.7} />
          {Array.from({ length: 40 }, (_, i) => {
            const x = (i * 97) % 1080;
            const y = ((i * 211 + t * 900) % 1300) - 50;
            return <line key={i} x1={x} x2={x - 14} y1={y} y2={y + 46} stroke="#C9D3DD" strokeWidth={4} opacity={0.7} />;
          })}
          <rect x={0} y={FLOOR} width={1080} height={650} fill="#4B5563" />
          <line x1={0} x2={1080} y1={FLOOR} y2={FLOOR} {...s} />
        </g>
      );
    case "stage":
      return (
        <g>
          <Wall wall="#2A1B1B" floor="#6B3F2A" />
          {[270, 810].map((x) => <path key={x} d={`M ${x - 40} 0 L ${x + 40} 0 L ${x + 240} ${FLOOR} L ${x - 240} ${FLOOR} Z`} fill="#FFF3C4" opacity={0.18} />)}
          <path d="M 0 0 L 170 0 Q 120 600 160 1270 L 0 1270 Z" fill="#B3261E" {...s} />
          <path d="M 1080 0 L 910 0 Q 960 600 920 1270 L 1080 1270 Z" fill="#B3261E" {...s} />
          <path d="M 0 0 L 1080 0 L 1080 120 Q 810 180 540 120 Q 270 180 0 120 Z" fill="#8E1C16" {...s} />
          {Array.from({ length: 26 }, (_, i) => (
            <rect key={i} x={(i * 151) % 1080} y={((i * 97 + t * 160) % 1300) - 40} width={16} height={26}
              fill={["#FFD166", "#EF476F", "#06D6A0", "#4CC9F0"][i % 4]} transform={`rotate(${(i * 40 + t * 120) % 360}, ${(i * 151) % 1080}, ${((i * 97 + t * 160) % 1300) - 40})`} />
          ))}
        </g>
      );
    case "park":
    default:
      return (
        <g>
          <Sky top="#9FDCF7" bottom="#E3F6FD" />
          <Cloud x={((t * 25) % 1300) - 100} y={540} />
          <Cloud x={((t * 15 + 600) % 1300) - 100} y={680} k={0.7} />
          <rect x={0} y={1000} width={1080} height={270} fill="#A7D98B" />
          <Tree x={140} k={1.1} />
          <Tree x={950} k={0.9} />
          <rect x={0} y={FLOOR} width={1080} height={650} fill="#7CC36E" />
          <line x1={0} x2={1080} y1={FLOOR} y2={FLOOR} {...s} />
          <rect x={420} y={1120} width={240} height={24} fill="#9C6B4A" {...s} />
          <path d="M 440 1144 L 440 1270 M 640 1144 L 640 1270" {...s} />
        </g>
      );
  }
};
