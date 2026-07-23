import type { FlashSample, Pulse } from "../types";

export interface SyntheticSampleOptions {
  /** Nominal sampling interval, e.g. ~33ms for a 30fps webcam feed. */
  sampleIntervalMs?: number;
  onLuminance?: number;
  offLuminance?: number;
  /** Max random +/- jitter applied to each sample timestamp, in ms. */
  jitterMs?: number;
  /** Probability in [0, 1) that any given sample is dropped entirely. */
  dropProbability?: number;
  /** Probability in [0, 1) that any given sample is emitted twice. */
  duplicateProbability?: number;
  /** Max random +/- noise added to luminance. */
  noiseAmplitude?: number;
  /** Seed for the deterministic PRNG, so tests are reproducible. */
  seed?: number;
}

// Small deterministic PRNG (mulberry32) so noisy test fixtures are
// reproducible across runs without pulling in a dependency.
function mulberry32(seed: number): () => number {
  let a = seed;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function generateSamples(pulses: Pulse[], options: SyntheticSampleOptions = {}): FlashSample[] {
  const sampleIntervalMs = options.sampleIntervalMs ?? 20;
  const onLuminance = options.onLuminance ?? 220;
  const offLuminance = options.offLuminance ?? 20;
  const jitterMs = options.jitterMs ?? 0;
  const dropProbability = options.dropProbability ?? 0;
  const duplicateProbability = options.duplicateProbability ?? 0;
  const noiseAmplitude = options.noiseAmplitude ?? 0;
  const rand = mulberry32(options.seed ?? 1);

  const samples: FlashSample[] = [];
  let cursorMs = 0;

  for (const pulse of pulses) {
    const baseLuminance = pulse.on ? onLuminance : offLuminance;
    const pulseEndMs = cursorMs + pulse.durationMs;

    for (let t = cursorMs; t < pulseEndMs; t += sampleIntervalMs) {
      if (rand() < dropProbability) continue;

      const jitter = jitterMs > 0 ? (rand() * 2 - 1) * jitterMs : 0;
      const noise = noiseAmplitude > 0 ? (rand() * 2 - 1) * noiseAmplitude : 0;
      const sample: FlashSample = {
        timestampMs: t + jitter,
        luminance: baseLuminance + noise,
      };
      samples.push(sample);

      if (rand() < duplicateProbability) {
        samples.push({ ...sample });
      }
    }

    cursorMs = pulseEndMs;
  }

  samples.sort((a, b) => a.timestampMs - b.timestampMs);
  return samples;
}
