import { describe, expect, it } from "vitest";
import { FlashDecoder } from "../flashDecoder";
import type { Pulse } from "../types";
import { generateSamples } from "./syntheticSampleGenerator";

const DIT = 100;

function decode(samples: ReturnType<typeof generateSamples>) {
  let characters = 0;
  let wordBoundaries = 0;
  let errors = 0;
  const decoder = new FlashDecoder(
    { ditMs: DIT },
    {
      onCharacter: () => characters++,
      onWordBoundary: () => wordBoundaries++,
      onSymbolError: () => errors++,
    },
  );
  for (const sample of samples) decoder.ingest(sample);
  decoder.flush();
  return { characters, wordBoundaries, errors };
}

describe("FlashDecoder dark-baseline / noise floor behavior", () => {
  it("emits nothing for a steady dark baseline with no noise", () => {
    const darkPulses: Pulse[] = [{ on: false, durationMs: 3000 }];
    const samples = generateSamples(darkPulses, { sampleIntervalMs: 20, offLuminance: 20 });
    const { characters, wordBoundaries, errors } = decode(samples);
    expect(characters).toBe(0);
    expect(wordBoundaries).toBe(0);
    expect(errors).toBe(0);
  });

  it("does not register false pulses from sub-threshold noise on a dark baseline", () => {
    const darkPulses: Pulse[] = [{ on: false, durationMs: 5000 }];
    // Default highDelta is 40; keep noise amplitude comfortably below that
    // so it can never cross the "on" threshold above the noise floor.
    const samples = generateSamples(darkPulses, {
      sampleIntervalMs: 15,
      offLuminance: 20,
      noiseAmplitude: 10,
      seed: 55,
    });
    const { characters, wordBoundaries, errors } = decode(samples);
    expect(characters).toBe(0);
    expect(wordBoundaries).toBe(0);
    expect(errors).toBe(0);
  });
});
