// Character motion layer: springs, pose blending, follow-through, idle noise, eyes, blinks, mouth, nods, walks.
//
// The same reference motion layer as our Odd Footnotes rig (one shared cartoon-rig technique across the owner's
// channels). It only computes numbers; it draws nothing. Character.tsx turns the numbers into SVG, and
// TwinsLong.tsx decides where the twins stand, who looks at whom and when a beat happens.
//
// Ideas, in animation terms:
// - A character has a list of KEYS (beats): {at, action, expression}. A pose is a vector of joint angles. At a key
//   the body blends from the old pose to the new one with a spring (overshoot + settle), after a short ANTICIPATION
//   (a counter-move of ~5 frames in the opposite direction, plus a little crouch).
// - FOLLOW-THROUGH / OVERLAP: child parts read the parent's motion a few frames late (`lag`): torso -> head (3 f)
//   -> hair (6 f); upper arm -> forearm (2 f) -> held item (4 f). They swing past and settle after the body.
// - MOVING HOLDS: small smooth noise per body part, each with its own seed, so nobody is ever a frozen drawing, and
//   nobody loops a big gesture either: a gesture happens once, on its key, then the pose holds.
// - EYES look at a target and move with a fast spring (a saccade); blinks come on a timer AND right after a pose
//   change (the blink hides the swap of the expression drawing).
// - MOUTH opens with the voice loudness envelope (closed in pauses); NODS land 1 frame before a stressed word.
// - WALK: the leg cycle is locked to the distance travelled, so feet do not skate; no walking on the spot.
//
// Everything is a pure function of time (seconds within the shot), so any frame renders the same in any order,
// which Remotion requires. Springs are evaluated on whole frames and capped at 4 s.
import { spring, type SpringConfig } from "remotion";
import { noise2D } from "@remotion/noise";

export const MOTION_FPS = 30;

/** Spring presets. damping/stiffness/mass as in Remotion's spring(); lower damping = more bounce. */
export const SPRINGS = {
  /** cartoon pop: fast with a visible overshoot (scale-ins, bubbles, props appearing) */
  pop: { damping: 10, stiffness: 180, mass: 1 },
  /** body pose blends: a small overshoot, settles in ~0.4 s */
  pose: { damping: 12, stiffness: 170, mass: 1 },
  /** loose child parts (hat, hair, held item): more bounce than the body */
  loose: { damping: 7, stiffness: 150, mass: 1 },
  /** eyes: very fast, barely any bounce (~3 frames) */
  eyes: { damping: 36, stiffness: 420, mass: 1 },
  /**
   * camera: smooth, no overshoot. Critically damped (damping = 2 * sqrt(stiffness * mass)), settles in ~0.7 s.
   * (Remotion's "damping: 200" recipe is heavily OVERdamped: at stiffness 100 it needs ~5 s to arrive.)
   */
  camera: { damping: 23, stiffness: 120, mass: 1 },
} satisfies Record<string, Partial<SpringConfig>>;

export const clamp01 = (x: number) => Math.min(1, Math.max(0, x));
export const lerp = (a: number, b: number, w: number) => a + (b - a) * w;

/** Spring progress (0 -> 1, may overshoot) of an event at `at` s, evaluated at `t` s. 0 before the event. */
export function springAt(t: number, at: number, config: Partial<SpringConfig> = SPRINGS.pose, fps = MOTION_FPS): number {
  const f = Math.round((t - at) * fps);
  if (f <= 0) return 0;
  if (f > fps * 4) return 1; // settled; also keeps Remotion's spring cache small
  return spring({ frame: f, fps, config });
}

/** Smooth bump 0 -> 1 -> 0 over [a, b] seconds (sin^2 shape). */
export function bump(t: number, a: number, b: number): number {
  if (t <= a || t >= b) return 0;
  const s = Math.sin((Math.PI * (t - a)) / (b - a));
  return s * s;
}

/**
 * Anticipation weight for an event at `at`: a dip that starts `lead` s before the event and is gone ~3 frames after
 * it. Used as a NEGATIVE blend weight, so the body first moves a little the other way ("wind-up").
 */
export function anticipation(t: number, at: number, lead = 5 / MOTION_FPS): number {
  return bump(t, at - lead, at + 3 / MOTION_FPS);
}

/** Bounded smooth noise in [-1, 1] for idle motion. `speed` in cycles per second (roughly). */
export function wiggle(seed: string | number, t: number, speed = 0.5): number {
  return noise2D(seed, t * speed, 0.37);
}

// ------------------------------------------------------------------------------------------- poses and blending

/** Joint values of the rig. Angles in degrees; bob in px (negative = up); squash is a vertical scale (1 = none). */
export type Pose = {
  arms: [number, number, number, number]; // back shoulder, back elbow, front shoulder, front elbow
  lean: number; // torso rotation around the hips
  bob: number; // whole body up/down
  legs: number; // leg swing
  shake: number; // jitter amplitude (fear, anger)
  head: number; // head tilt relative to the torso
  squash: number; // vertical scale around the feet (squash < 1, stretch > 1)
};
export type PoseFn = (action: string, t: number, seed: number) => Pose;

/** One beat of a character: from `at` seconds on, do `action` with `expression`. */
export type Key = { at: number; action: string; expression: string };

export function mixPose(p: Pose, q: Pose, w: number): Pose {
  return {
    arms: [lerp(p.arms[0], q.arms[0], w), lerp(p.arms[1], q.arms[1], w), lerp(p.arms[2], q.arms[2], w), lerp(p.arms[3], q.arms[3], w)],
    lean: lerp(p.lean, q.lean, w), bob: lerp(p.bob, q.bob, w), legs: lerp(p.legs, q.legs, w),
    shake: lerp(p.shake, q.shake, clamp01(w)), head: lerp(p.head, q.head, w), squash: lerp(p.squash, q.squash, w),
  };
}

/** How big a pose change is, 0..1 (drives the size of anticipation and squash). */
function poseDistance(p: Pose, q: Pose): number {
  const arms = p.arms.reduce((s, a, i) => s + Math.abs(a - q.arms[i]), 0);
  return clamp01((arms + 4 * Math.abs(p.lean - q.lean) + Math.abs(p.bob - q.bob)) / 260);
}

/** Index of the key in force at time t (the last key with at <= t), or 0. */
export function keyIndex(keys: Key[], t: number): number {
  let k = 0;
  for (let i = 1; i < keys.length; i++) if (t >= keys[i].at) k = i;
  return k;
}

/**
 * The body pose at time t for a list of keys: every key blends in from the pose before it with a spring weight,
 * preceded by an anticipation dip. Blends chain, so a beat that comes before the last one has settled still flows.
 * Also returns `squash` for the crouch before / stretch after a big change.
 */
export function blendPose(poseOf: PoseFn, keys: Key[], t: number, seed: number): Pose {
  let p = poseOf(keys[0].action, t, seed);
  let squash = 1;
  for (let k = 1; k < keys.length; k++) {
    const at = keys[k].at;
    if (t < at - 0.3) break;
    const q = poseOf(keys[k].action, t, seed);
    const size = poseDistance(p, q);
    const antic = anticipation(t, at) * (0.08 + 0.17 * size);
    const w = springAt(t, at, SPRINGS.pose) - antic;
    // crouch while winding up, stretch on the release, then settle
    squash *= 1 - 0.07 * size * anticipation(t, at) + 0.06 * size * bump(t, at + 1 / MOTION_FPS, at + 8 / MOTION_FPS);
    p = mixPose(p, q, w);
  }
  return { ...p, squash: p.squash * squash };
}

/** Value of `f` a few frames ago: the basic tool for follow-through (children lag their parent). */
export const lag = <T,>(f: (t: number) => T, t: number, frames: number, fps = MOTION_FPS): T => f(t - frames / fps);

/** Small always-on "moving hold" offsets, each body part with its own seed and speed. */
export function idle(seed: number, t: number): { lean: number; head: number; arms: [number, number, number, number]; breathe: number } {
  return {
    lean: wiggle(seed + 0.1, t, 0.35) * 1.6,
    head: wiggle(seed + 0.2, t, 0.45) * 2.6,
    arms: [wiggle(seed + 0.3, t, 0.4) * 3, wiggle(seed + 0.4, t, 0.5) * 3, wiggle(seed + 0.5, t, 0.4) * 3, wiggle(seed + 0.6, t, 0.5) * 3],
    breathe: Math.sin(t * Math.PI * 2 * 0.28 + seed) * 0.01, // ~1 % chest scale, one breath every ~3.5 s
  };
}

// ------------------------------------------------------------------------------------------- face

/** Eye target over time: {at, x, y} in [-1, 1] (x is in the character's own facing). */
export type LookKey = { at: number; x: number; y: number };

/** Eye direction at t: each new target is reached with a fast spring (a saccade). */
export function lookAt(keys: LookKey[], t: number): { x: number; y: number } {
  if (!keys.length) return { x: 0, y: 0 };
  let x = keys[0].x, y = keys[0].y;
  for (let i = 1; i < keys.length; i++) {
    if (t < keys[i].at) break;
    const w = springAt(t, keys[i].at, SPRINGS.eyes);
    x = lerp(x, keys[i].x, w);
    y = lerp(y, keys[i].y, w);
  }
  return { x, y };
}

/**
 * Eyelid closure 0..1. Natural blinks every 2.6-4.6 s (per seed) plus a blink right after each event in `events`
 * (pose or expression changes; the closed eyes hide the expression swap). A blink lasts 4 frames.
 */
export function blink(t: number, seed: number, events: number[] = []): number {
  const period = 2.6 + ((seed * 0.6180339) % 1) * 2;
  const phase = (t + ((seed * 0.371) % 1) * period) % period;
  let c = phase < 0.13 ? Math.sin((phase / 0.13) * Math.PI) : 0;
  for (const e of events) c = Math.max(c, bump(t, e - 1 / MOTION_FPS, e + 4 / MOTION_FPS));
  return c;
}

/**
 * Mouth opening 0..1 from the voice loudness envelope (one digit 0-9 per frame of the whole video, see
 * studio/twinslong.py `_envelope`). `time` is the video time in seconds. Closed in pauses by construction.
 */
export function envelopeAt(envelope: string | undefined, time: number, fps = MOTION_FPS): number {
  if (!envelope) return 0;
  const i = Math.floor(time * fps);
  if (i < 0 || i >= envelope.length) return 0;
  // average with the neighbours: a smoother jaw, still on ones
  const v = (j: number) => (j >= 0 && j < envelope.length ? envelope.charCodeAt(j) - 48 : 0);
  return (v(i - 1) + 2 * v(i) + v(i + 1)) / 36;
}

/**
 * Head nod / beat gesture strength 0..1 for stressed words at `accents` (seconds). The apex lands 1 frame BEFORE
 * the word starts (gestures lead speech), rising over ~5 frames and falling over ~7.
 */
export function accent(t: number, accents: number[] = []): number {
  let a = 0;
  for (const s of accents) {
    const apex = s - 1 / MOTION_FPS;
    a = Math.max(a, bump(t, apex - 5 / MOTION_FPS, apex + 7 / MOTION_FPS));
  }
  return a;
}

// ------------------------------------------------------------------------------------------- travel

/** Leg length of the rig in px (hip to sole), used to turn distance into a matching stride. */
export const LEG = 150;

/**
 * Walk / run cycle locked to distance: the legs swing `amp` degrees and one full cycle covers two steps of
 * 2 * LEG * sin(amp). Returns leg angle, body bob and arm swing for `dist` px travelled.
 */
export function gait(dist: number, run: boolean): { legs: number; bob: number; arms: number } {
  const amp = run ? 34 : 24;
  const stride = 4 * LEG * Math.sin((amp * Math.PI) / 180); // px per full cycle (two steps)
  const ph = (dist / stride) * Math.PI * 2;
  return { legs: Math.sin(ph) * amp, bob: -Math.abs(Math.sin(ph)) * (run ? 20 : 10), arms: Math.sin(ph) * (run ? 45 : 22) };
}

/** Distance covered `dt` s after starting to move at `speed` px/s, with a ~0.25 s ramp up (no instant start). */
export function rampDistance(dt: number, speed: number, ramp = 0.25): number {
  if (dt <= 0) return 0;
  return speed * (dt - ramp * (1 - Math.exp(-dt / ramp)));
}

/**
 * Entry walk from `from` to `to` x: ease-out arrival over a duration that matches walking speed, so the legs and the
 * ground agree. Returns x, distance travelled, whether still moving, and a landing squash bump.
 */
export function entryPath(t: number, at: number, from: number, to: number, speed = 760): { x: number; dist: number; moving: boolean; land: number } {
  const total = Math.abs(to - from);
  const dur = Math.max(0.5, (total / speed) * 1.5); // ease-out averages 2/3 of top speed
  const u = clamp01((t - at) / dur);
  const e = 1 - Math.pow(1 - u, 3);
  return { x: lerp(from, to, e), dist: total * e, moving: u > 0 && u < 1, land: bump(t, at + dur - 0.05, at + dur + 0.25) };
}

// ------------------------------------------------------------------------------------------- impacts

/**
 * Camera shake after an impact at `at`: decaying smooth noise (not a sine), so it reads as a jolt, not a wobble.
 * Returns an offset in px and a small rotation in degrees.
 */
export function shake(t: number, at: number, amp = 26, dur = 0.55): { x: number; y: number; rot: number } {
  const dt = t - at;
  if (dt < 0 || dt > dur) return { x: 0, y: 0, rot: 0 };
  const k = Math.pow(1 - dt / dur, 2);
  return { x: noise2D("shake-x", dt * 14, at) * amp * k, y: noise2D("shake-y", dt * 14, at) * amp * 0.7 * k, rot: noise2D("shake-r", dt * 10, at) * 1.2 * k };
}

/** A "take": stretch up when startled, then squash back down (for the `land` prop of Character). */
export const startle = (t: number, at: number) => -bump(t, at, at + 0.22) + 0.7 * bump(t, at + 0.16, at + 0.42);
