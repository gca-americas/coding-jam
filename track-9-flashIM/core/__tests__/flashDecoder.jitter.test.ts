import { describe, expect, it } from "vitest";
import { encode } from "../flashEncoder";
import { FlashDecoder } from "../flashDecoder";
import type { Pulse } from "../types";
import { generateSamples } from "./syntheticSampleGenerator";

const DIT = 150;
const LEAD_IN_UNITS = 5;

function decode(samples: ReturnType<typeof generateSamples>) {
  let decoded = "";
  let errors = 0;
  const decoder = new FlashDecoder(
    { ditMs: DIT },
    {
      onCharacter: (char) => (decoded += char),
      onSymbolError: () => errors++,
    },
  );
  for (const sample of samples) decoder.ingest(sample);
  decoder.flush();
  return { decoded, errors };
}

describe("FlashDecoder robustness (jitter / dropped / duplicate samples)", () => {
  const message = "HELLO WORLD";
  const pulses: Pulse[] = [{ on: false, durationMs: LEAD_IN_UNITS * DIT }, ...encode(message, DIT)];

  it("tolerates timestamp jitter", () => {
    const samples = generateSamples(pulses, {
      sampleIntervalMs: 15,
      jitterMs: 10,
      seed: 42,
    });
    const { decoded, errors } = decode(samples);
    expect(decoded).toBe(message.replace(" ", ""));
    expect(errors).toBe(0);
  });

  it("tolerates dropped samples", () => {
    const samples = generateSamples(pulses, {
      sampleIntervalMs: 10,
      dropProbability: 0.3,
      seed: 7,
    });
    const { decoded, errors } = decode(samples);
    expect(decoded).toBe(message.replace(" ", ""));
    expect(errors).toBe(0);
  });

  it("tolerates duplicate samples", () => {
    const samples = generateSamples(pulses, {
      sampleIntervalMs: 10,
      duplicateProbability: 0.3,
      seed: 99,
    });
    const { decoded, errors } = decode(samples);
    expect(decoded).toBe(message.replace(" ", ""));
    expect(errors).toBe(0);
  });

  it("tolerates jitter, drops, and duplicates combined", () => {
    const samples = generateSamples(pulses, {
      sampleIntervalMs: 12,
      jitterMs: 6,
      dropProbability: 0.15,
      duplicateProbability: 0.15,
      seed: 1234,
    });
    const { decoded, errors } = decode(samples);
    expect(decoded).toBe(message.replace(" ", ""));
    expect(errors).toBe(0);
  });
});
