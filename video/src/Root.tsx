import React from "react";
import { CalculateMetadataFunction, Composition, Still } from "remotion";
import type { Action } from "./Character";
import { ChannelAvatar, ChannelBanner } from "./Branding";
import { CastSheet, ObjectsSheet, PlacesSheet } from "./Sheets";
import { TwoPaths, type TwoPathsProps } from "./TwoPaths";

const FPS = 30;

const fromDuration = <T extends { durationSec: number }>(): CalculateMetadataFunction<T> => async ({ props }) => ({
  durationInFrames: Math.max(1, Math.ceil(props.durationSec * FPS)),
});

const defaults: TwoPathsProps = {
  channelName: "Money Twins",
  isDemo: true,
  hookText: "Same salary. Different coffee.",
  audioSrc: "",
  durationSec: 30,
  segments: [
    ["hook", 0, 3, 25, "street", "street", "walk", "walk"],
    ["setup", 3, 7, 25, "office", "office", "work", "work"],
    ["choices", 7, 12, 25, "kitchen", "cafe", "cook", "sip"],
    ["life", 12, 16, 28, "apartment", "bar", "relax", "dance"],
    ["crash", 16, 20, 31, "storm", "shop", "worry", "shop"],
    ["life", 20, 24, 38, "park", "park", "walk", "phone"],
    ["reveal", 24, 28, 45, "stage", "stage", "cheer", "shock"],
    ["punchline", 28, 30, 45, "beach", "apartment", "relax", "facepalm"],
  ].map(([kind, start, end, age, saverScene, spenderScene, saverAction, spenderAction]) => ({
    kind: kind as string, start: start as number, end: end as number, age: age as number,
    saverScene: saverScene as string, spenderScene: spenderScene as string,
    saverAction: saverAction as Action, spenderAction: spenderAction as Action,
  })),
  captions: [],
  saver: "Max",
  spender: "Sam",
  icon: "coffee",
  spendLabel: "Takeaway coffee every workday",
  saveLabel: "Coffee at home, invests the difference",
  spendPerMonth: "$115.50",
  investPerMonth: "$105",
  startAge: 25,
  startYear: 2007,
  endAge: 45,
  series: [{ d: "2006-12-29", v: 105, p: 105, s: 115.5 }, { d: "2026-11-30", v: 90000, p: 25200, s: 27720 }],
  final: { value: "$90,000", putIn: "$25,200", spent: "$27,720", valueNum: 90000, spentNum: 27720 },
  fall: { label: "Fund −55%", date: "2009-03-01" },
  footer: "Preview",
};

export const RemotionRoot: React.FC = () => (
  <>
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
  <Still id="CastSheet" component={CastSheet} width={1080} height={1920} defaultProps={{ t: 1 }} />
  <Still id="PlacesSheet" component={PlacesSheet} width={1080} height={1920} defaultProps={{ t: 1.5 }} />
  <Still id="ObjectsSheet" component={ObjectsSheet} width={1080} height={1920} defaultProps={{ t: 1 }} />
  <Still id="ChannelAvatar" component={ChannelAvatar} width={800} height={800} />
  <Still id="ChannelBanner" component={ChannelBanner} width={2560} height={1440} defaultProps={{ showSafe: false }} />
  </>
);
