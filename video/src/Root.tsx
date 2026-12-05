import React from "react";
import { CalculateMetadataFunction, Composition, Still } from "remotion";
import type { Action } from "./Character";
import { ChannelAvatar, ChannelBanner } from "./Branding";
import { ScenePanels, SceneTogether, ThumbBigNumber, ThumbChart, ThumbVersus } from "./StyleOptions";
import { CastSheet, ObjectsSheet, PlacesSheet } from "./Sheets";
import { TwoPaths, type TwoPathsProps } from "./TwoPaths";
import { LH, LW, Thumbnail, TwinsLong, type TwinsLongProps } from "./TwinsLong";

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

const longDefaults: TwinsLongProps = {
  channelName: "Money Twins", title: "Same twins, one coffee habit, twenty years", thumbText: "Coffee or the fund?",
  isDemo: true, audioSrc: "", durationSec: 24,
  segments: [
    { kind: "cold_open", start: 0, end: 5, chapter: 0, chapterTitle: "", first: true, visual: "scene", age: 25, card: "none",
      maxPlace: "cafe", samPlace: "kitchen", maxAction: "sip", samAction: "cook" },
    { kind: "title", start: 5, end: 8, chapter: -1, chapterTitle: "", first: false, visual: "title", age: 25, card: "none",
      maxPlace: "park", samPlace: "park", maxAction: "idle", samAction: "idle" },
    { kind: "chapter", start: 8, end: 13, chapter: 1, chapterTitle: "Same start", first: true, visual: "scene", age: 26, card: "none",
      maxPlace: "office", samPlace: "office", maxAction: "work", samAction: "phone" },
    { kind: "chapter", start: 13, end: 18, chapter: 1, chapterTitle: "Same start", first: false, visual: "chart", age: 35, card: "none",
      maxPlace: "park", samPlace: "park", maxAction: "idle", samAction: "idle" },
    { kind: "chapter", start: 18, end: 21, chapter: 1, chapterTitle: "Same start", first: false, visual: "ledger", age: 35, card: "none",
      maxPlace: "park", samPlace: "park", maxAction: "idle", samAction: "idle" },
    { kind: "ending", start: 21, end: 24, chapter: 2, chapterTitle: "Twenty years later", first: true, visual: "card", age: 45, card: "fund_value",
      maxPlace: "stage", samPlace: "stage", maxAction: "cheer", samAction: "shock" },
  ],
  chapterCount: 1, captions: [], saver: "Max", spender: "Sam", icon: "coffee", habitScene: "cafe",
  spendLabel: "Takeaway coffee every workday", saveLabel: "Coffee at home", spendPerMonth: "$115.50", investPerMonth: "$105",
  startAge: 25, startYear: 2007, endAge: 45,
  series: Array.from({ length: 240 }, (_, j) => ({ d: `${2007 + Math.floor(j / 12)}-${String((j % 12) + 1).padStart(2, "0")}-28`,
    v: 105 * (j + 1) * (1 + j / 160), p: 105 * (j + 1), s: 115.5 * (j + 1) })),
  cards: { fund_value: { label: "Max's fund at 45", value: "$88,439", tone: "fund", icon: "fund" } },
  final: { value: "$88,439", putIn: "$25,200", spent: "$27,720", valueNum: 88439, spentNum: 27720 },
  fall: null, footer: "Preview",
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
  <Composition id="TwinsLong" component={TwinsLong} durationInFrames={24 * FPS} fps={FPS} width={LW} height={LH}
    defaultProps={longDefaults} calculateMetadata={fromDuration<TwinsLongProps>()} />
  <Still id="Thumbnail" component={Thumbnail} width={1280} height={720} defaultProps={longDefaults} />
  <Still id="ScenePanels" component={ScenePanels} width={LW} height={LH} defaultProps={longDefaults} />
  <Still id="SceneTogether" component={SceneTogether} width={LW} height={LH} defaultProps={longDefaults} />
  <Still id="ThumbBigNumber" component={ThumbBigNumber} width={1280} height={720} defaultProps={longDefaults} />
  <Still id="ThumbVersus" component={ThumbVersus} width={1280} height={720} defaultProps={longDefaults} />
  <Still id="ThumbChart" component={ThumbChart} width={1280} height={720} defaultProps={longDefaults} />
  <Still id="CastSheet" component={CastSheet} width={1080} height={1920} defaultProps={{ t: 1 }} />
  <Still id="PlacesSheet" component={PlacesSheet} width={1080} height={1920} defaultProps={{ t: 1.5 }} />
  <Still id="ObjectsSheet" component={ObjectsSheet} width={1080} height={1920} defaultProps={{ t: 1 }} />
  <Still id="ChannelAvatar" component={ChannelAvatar} width={800} height={800} />
  <Still id="ChannelBanner" component={ChannelBanner} width={2560} height={1440} defaultProps={{ showSafe: false }} />
  </>
);
