import { describe, expect, it } from "vitest";
import { encode } from "../flashEncoder";
import { FlashDecoder } from "../flashDecoder";
import type { Pulse } from "../types";
import { generateSamples } from "./syntheticSampleGenerator";

const DIT = 100;
const LEAD_IN_UNITS = 5;

function decodeMessage(text: string): { decoded: string; wordBoundaries: number; errors: number } {
  const pulses: Pulse[] = [{ on: false, durationMs: LEAD_IN_UNITS * DIT }, ...encode(text, DIT)];
  const samples = generateSamples(pulses, { sampleIntervalMs: 10 });

  let decoded = "";
  let wordBoundaries = 0;
  let errors = 0;
  const decoder = new FlashDecoder(
    { ditMs: DIT },
    {
      onCharacter: (char) => (decoded += char),
      onWordBoundary: () => wordBoundaries++,
      onSymbolError: () => errors++,
    },
  );

  for (const sample of samples) decoder.ingest(sample);
  decoder.flush();

  return { decoded, wordBoundaries, errors };
}

describe("FlashDecoder round-trip (no noise)", () => {
  it("decodes a single word back to the original text", () => {
    const { decoded, errors } = decodeMessage("SOS");
    expect(decoded).toBe("SOS");
    expect(errors).toBe(0);
  });

  it("decodes multiple words and reports word boundaries", () => {
    const { decoded, wordBoundaries, errors } = decodeMessage("HELLO WORLD");
    expect(decoded).toBe("HELLOWORLD");
    expect(wordBoundaries).toBe(1);
    expect(errors).toBe(0);
  });

  it("round-trips the full supported alphabet and digits", () => {
    const message = "ABCDEFGHIJKLMNOPQRSTUVWXYZ 0123456789";
    const { decoded, errors } = decodeMessage(message);
    expect(decoded).toBe(message.replace(" ", ""));
    expect(errors).toBe(0);
  });

  it("round-trips supported punctuation", () => {
    const message = "A.B,C?D/E-F";
    const { decoded, errors } = decodeMessage(message);
    expect(decoded).toBe(message);
    expect(errors).toBe(0);
  });
});
