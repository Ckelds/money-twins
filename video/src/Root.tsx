import React from "react";
import { CalculateMetadataFunction, Composition } from "remotion";
import { TwoPaths, type TwoPathsProps } from "./TwoPaths";

const FPS = 30;

const fromDuration = <T extends { durationSec: number }>(): CalculateMetadataFunction<T> => async ({ props }) => ({
  durationInFrames: Math.max(1, Math.ceil(props.durationSec * FPS)),
});

const defaults: TwoPathsProps = {
  channelName: "Bob & Ib",
  isDemo: true,
  hookText: "Same salary. Different coffee.",
  audioSrc: "",
  durationSec: 30,
  segments: [
    { kind: "hook", start: 0, end: 3 }, { kind: "setup", start: 3, end: 7 }, { kind: "choices", start: 7, end: 13 },
    { kind: "years", start: 13, end: 22 }, { kind: "reveal", start: 22, end: 27 }, { kind: "punchline", start: 27, end: 30 },
  ],
  captions: [],
  saver: "Bob",
  spender: "Ib",
  icon: "coffee",
  spendLabel: "Takeaway coffee every workday",
  saveLabel: "Coffee at home, invests the difference",
  spendPerMonth: "$115.50",
  investPerMonth: "$105",
  startAge: 25,
  endAge: 45,
  series: [{ d: "2006-12-29", v: 105, p: 105, s: 115.5 }, { d: "2026-11-30", v: 90000, p: 25200, s: 27720 }],
  final: { value: "$90,000", putIn: "$25,200", spent: "$27,720", valueNum: 90000, spentNum: 27720 },
  fall: null,
  footer: "Preview",
};

export const RemotionRoot: React.FC = () => (
  <Composition
    id="TwoPaths"
    component={TwoPaths}
    durationInFrames={30 * FPS}
    fps={FPS}
    width={1080}
    height={1920}
    defaultProps={defaults}
    calculateMetadata={fromDuration<TwoPathsProps>()}
  />
);
