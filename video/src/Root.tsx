import React from "react";
import { CalculateMetadataFunction, Composition, Still } from "remotion";
import type { Action } from "./Character";
import { ChannelAvatar, ChannelBanner } from "./Branding";
import { ThumbBigNumber, ThumbVersus, Thumbnail } from "./Thumbnails";
import { CastSheet, FamilySheet, ObjectsSheet, PlacesSheet } from "./Sheets";
import { CharTest } from "./CharTest";
import { TwoPaths, type TwoPathsProps } from "./TwoPaths";
import { LH, LW, TwinsLong, type TwinsLongProps } from "./TwinsLong";
import { TwinsShort } from "./TwinsShort";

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

const shot = (type: string, start: number, end: number, age: number, extra: Partial<TwinsLongProps["shots"][number]> = {}): TwinsLongProps["shots"][number] => ({
  type, start, end, chapter: 1, chapterKind: "chapter", first: false, transition: "cut", age, fromAge: age, twin: "Sam",
  place: "cafe", action: "idle", react: "cheer", place2: "kitchen", action2: "idle", react2: "cheer", card: "none", sticker: "",
  cueAt: {}, words: [], ...extra,
});

const longDefaults: TwinsLongProps = {
  channelName: "Money Twins", title: "Same twins, one coffee habit, twenty years", thumbText: "Coffee or the fund?",
  isDemo: true, audioSrc: "", sfxDir: "", durationSec: 24,
  shots: [
    shot("fork", 0, 5, 25, { chapterKind: "cold_open", first: true, cueAt: { left: 2, right: 3.5 } }),
    shot("title", 5, 8, 25, { chapter: -1, chapterKind: "title", transition: "iris", cueAt: { stamp: 6 } }),
    shot("jar", 8, 14, 26, { first: true, transition: "paper", cueAt: { first: 8.6, rest: 10 } }),
    shot("money", 14, 19, 35, { fromAge: 25, transition: "whip", cueAt: { hit: 17 } }),
    shot("closeup", 19, 24, 35, { place: "cafe", action: "sip", react: "shock", sticker: "WAIT, WHAT?", cueAt: { hit: 21 } }),
  ],
  chapters: [{ index: 1, kind: "chapter", title: "Same start", start: 8, spent: "$1,386", fund: "$1,312" }],
  captions: [], saver: "Max", spender: "Sam", signs: ["FUND", "TAKEAWAY"], icon: "coffee", habitScene: "cafe",
  spendLabel: "Takeaway coffee every workday", saveLabel: "Coffee at home", spendPerMonth: "$115.50", investPerMonth: "$105",
  startAge: 25, startYear: 2007, endAge: 45,
  series: Array.from({ length: 240 }, (_, j) => ({ d: `${2007 + Math.floor(j / 12)}-${String((j % 12) + 1).padStart(2, "0")}-28`,
    v: 105 * (j + 1) * (1 + j / 160), p: 105 * (j + 1), s: 115.5 * (j + 1) })),
  prices: [], whatIfs: {},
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
  <Composition id="CharTest" component={CharTest} durationInFrames={22 * FPS} fps={FPS} width={1920} height={1080} />
  <Composition id="TwinsShort" component={TwinsShort} durationInFrames={20 * FPS} fps={FPS} width={1080} height={1920}
    defaultProps={{ ...longDefaults, short: true, topText: "Coffee or the fund?" }} calculateMetadata={fromDuration<TwinsLongProps>()} />
  <Composition id="TwinsLong" component={TwinsLong} durationInFrames={24 * FPS} fps={FPS} width={LW} height={LH}
    defaultProps={longDefaults} calculateMetadata={fromDuration<TwinsLongProps>()} />
  <Still id="Thumbnail" component={Thumbnail} width={1280} height={720} defaultProps={longDefaults} />
  <Still id="ThumbBigNumber" component={ThumbBigNumber} width={1280} height={720} defaultProps={longDefaults} />
  <Still id="ThumbVersus" component={ThumbVersus} width={1280} height={720} defaultProps={longDefaults} />
  <Still id="FamilySheet" component={FamilySheet} width={1920} height={1080} defaultProps={{ t: 1 }} />
  <Still id="CastSheet" component={CastSheet} width={1080} height={1920} defaultProps={{ t: 1 }} />
  <Still id="PlacesSheet" component={PlacesSheet} width={1080} height={1920} defaultProps={{ t: 1.5 }} />
  <Still id="ObjectsSheet" component={ObjectsSheet} width={1080} height={1920} defaultProps={{ t: 1 }} />
  <Still id="ChannelAvatar" component={ChannelAvatar} width={800} height={800} />
  <Still id="ChannelBanner" component={ChannelBanner} width={2560} height={1440} defaultProps={{ showSafe: false }} />
  </>
);
