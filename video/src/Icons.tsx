// Small props and thought-bubble icons, drawn around (0,0), about 120 px wide.
import React from "react";

export const c = {
  bg1: "#FFF6E6",
  bg2: "#FDE3C8",
  ink: "#2B2118",
  muted: "#7A6652",
  save: "#1F9D6B",
  spend: "#E8613C",
  card: "#FFFFFF",
  skin: "#F4C9A0",
};
export const font = "Inter, sans-serif";

export const Icon: React.FC<{ kind: string; color: string }> = ({ kind, color }) => {
  const s = { stroke: c.ink, strokeWidth: 5, strokeLinejoin: "round" as const, strokeLinecap: "round" as const };
  switch (kind) {
    case "coffee":
      return (<g><path d="M -34 -30 L 34 -30 L 26 40 L -26 40 Z" fill={color} {...s} /><path d="M -40 -40 L 40 -40 L 38 -28 L -38 -28 Z" fill="#fff" {...s} />
        <path d="M -10 -52 Q -4 -64 -10 -76 M 10 -52 Q 16 -64 10 -76" fill="none" {...s} /></g>);
    case "party":
      return (<g><path d="M -30 -40 L 30 -40 L 0 10 Z" fill={color} {...s} /><path d="M 0 10 L 0 40 M -20 40 L 20 40" {...s} />
        <circle cx={-40} cy={-60} r={6} fill="#E8613C" /><circle cx={38} cy={-66} r={6} fill="#3D7DD8" /><circle cx={0} cy={-72} r={6} fill="#1F9D6B" /></g>);
    case "phone":
      return (<g><rect x={-28} y={-50} width={56} height={100} rx={12} fill={c.ink} {...s} /><rect x={-20} y={-40} width={40} height={74} rx={4} fill={color} /></g>);
    case "car":
      return (<g><path d="M -60 10 L -50 -18 L -24 -40 L 28 -40 L 50 -18 L 62 10 Z" fill={color} {...s} /><rect x={-64} y={4} width={128} height={22} rx={8} fill={color} {...s} />
        <circle cx={-34} cy={28} r={15} fill={c.ink} /><circle cx={34} cy={28} r={15} fill={c.ink} /></g>);
    case "food":
      return (<g><path d="M -44 -20 L 44 -20 L 34 44 L -34 44 Z" fill="#fff" {...s} /><path d="M -44 -20 L -20 -46 L 20 -46 L 44 -20" fill="none" {...s} />
        <rect x={-14} y={0} width={28} height={20} rx={4} fill={color} /></g>);
    case "tv":
      return (<g><rect x={-56} y={-40} width={112} height={72} rx={10} fill={c.ink} {...s} /><rect x={-46} y={-31} width={92} height={54} rx={4} fill={color} />
        <path d="M -20 44 L 20 44 M 0 32 L 0 44" {...s} /></g>);
    case "ticket":
      return (<g><path d="M -56 -30 L 56 -30 L 56 -10 Q 44 0 56 10 L 56 30 L -56 30 L -56 10 Q -44 0 -56 -10 Z" fill={color} {...s} />
        <path d="M 0 -16 L 5 -4 L 18 -4 L 8 4 L 12 16 L 0 9 L -12 16 L -8 4 L -18 -4 L -5 -4 Z" fill="#fff" /></g>);
    case "bag":
      return (<g><rect x={-40} y={-24} width={80} height={70} rx={8} fill={color} {...s} /><path d="M -18 -24 Q -18 -56 0 -56 Q 18 -56 18 -24" fill="none" {...s} /></g>);
    case "game":
      return (<g><rect x={-58} y={-26} width={116} height={56} rx={28} fill={color} {...s} /><path d="M -36 2 L -16 2 M -26 -8 L -26 12" {...s} stroke="#fff" />
        <circle cx={24} cy={-4} r={6} fill="#fff" /><circle cx={38} cy={8} r={6} fill="#fff" /></g>);
    case "plane":
      return (<g><path d="M -60 6 L 50 -6 Q 66 -6 66 2 Q 66 10 50 10 L -60 14 Z" fill="#fff" {...s} /><path d="M -4 2 L -30 -40 L -14 -40 L 22 0 Z M -4 10 L -30 50 L -14 50 L 22 12 Z" fill={color} {...s} /></g>);
    case "fund":
      return (<g><circle cx={0} cy={0} r={52} fill={color} {...s} /><path d="M -30 22 L -8 0 L 6 12 L 32 -18" fill="none" {...s} stroke="#fff" strokeWidth={8} />
        <path d="M 16 -20 L 34 -20 L 34 -2" fill="none" {...s} stroke="#fff" strokeWidth={8} /></g>);
    case "bill":
      return (<g><rect x={-46} y={-26} width={92} height={52} rx={6} fill="#8FD19E" {...s} /><circle r={14} fill="none" {...s} /></g>);
    case "pan":
      return (<g><ellipse cx={0} cy={0} rx={50} ry={16} fill="#555" {...s} /><path d="M 48 -2 L 110 -14" {...s} strokeWidth={12} /></g>);
    case "laptop":
      return (<g><rect x={-70} y={-60} width={140} height={86} rx={8} fill="#C9D3DD" {...s} /><path d="M -86 26 L 86 26 L 96 40 L -96 40 Z" fill="#9AA8B5" {...s} /></g>);
    default:
      return <circle r={40} fill={color} {...s} />;
  }
};
