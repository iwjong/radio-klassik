/**
 * The sound of a dial between two stations: quiet filtered noise while a stream is tuning in.
 *
 * This is the only file that touches Tone.js. It imports `tone` dynamically, so Tone stays out
 * of the first load. Browsers start an AudioContext only from a tap or a key press: call
 * `unlockTuner()` inside one. Until then `startStatic()` does nothing.
 */

type ToneModule = typeof import("tone");

interface Chain {
  noise: import("tone").Noise;
  gain: import("tone").Gain;
}

let tone: ToneModule | null = null;
let chain: Chain | null = null;
let stopTimer: number | undefined;
/** The level asked for while the AudioContext was still locked; played once it opens. */
let wanted: number | null = null;

const FADE_IN_S = 0.12;
const FADE_OUT_S = 0.35;

export function preloadTuner(): void {
  if (tone) return;
  void import("tone").then(
    (mod) => {
      tone = mod;
    },
    () => undefined, // no static is fine; the radio still plays
  );
}

/** Call from a pointer or key event. */
export function unlockTuner(): void {
  if (!tone || tone.getContext().state === "running") return;
  void tone.start().then(
    () => {
      if (wanted !== null) startStatic(wanted);
    },
    () => undefined,
  );
}

function build(mod: ToneModule): Chain {
  const gain = new mod.Gain(0).toDestination();
  const filter = new mod.Filter({ type: "bandpass", frequency: 1800, Q: 0.7 }).connect(gain);
  // The band drifts slowly, like a dial that is still moving.
  new mod.LFO({ frequency: 0.4, min: 700, max: 3200 }).connect(filter.frequency).start();
  const noise = new mod.Noise({ type: "pink", volume: -24 }).connect(filter);
  return { noise, gain };
}

/** @param level the player volume, 0 to 1 */
export function startStatic(level: number): void {
  wanted = level;
  if (!tone || tone.getContext().state !== "running") return;
  chain ??= build(tone);
  window.clearTimeout(stopTimer);
  if (chain.noise.state !== "started") chain.noise.start();
  chain.gain.gain.rampTo(Math.max(0, Math.min(1, level)), FADE_IN_S);
}

export function stopStatic(): void {
  wanted = null;
  if (!chain) return;
  const { noise, gain } = chain;
  gain.gain.rampTo(0, FADE_OUT_S);
  window.clearTimeout(stopTimer);
  stopTimer = window.setTimeout(() => noise.stop(), FADE_OUT_S * 1000 + 50);
}
