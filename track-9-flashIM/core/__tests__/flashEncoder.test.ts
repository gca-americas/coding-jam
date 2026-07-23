import { describe, expect, it } from "vitest";
import { encode } from "../flashEncoder";

const DIT = 100;

describe("flashEncoder.encode", () => {
  it("encodes a single character (S = ...)", () => {
    expect(encode("S", DIT)).toEqual([
      { on: true, durationMs: 100 },
      { on: false, durationMs: 100 },
      { on: true, durationMs: 100 },
      { on: false, durationMs: 100 },
      { on: true, durationMs: 100 },
    ]);
  });

  it("encodes a dash-only character (O = ---)", () => {
    expect(encode("O", DIT)).toEqual([
      { on: true, durationMs: 300 },
      { on: false, durationMs: 100 },
      { on: true, durationMs: 300 },
      { on: false, durationMs: 100 },
      { on: true, durationMs: 300 },
    ]);
  });

  it("inserts an inter-character gap (3 units) between characters", () => {
    const pulses = encode("SO", DIT);
    // S = ... (5 pulses), then inter-char gap, then O = ---
    expect(pulses[5]).toEqual({ on: false, durationMs: 300 });
    expect(pulses[6]).toEqual({ on: true, durationMs: 300 });
  });

  it("inserts a word gap (7 units) for a space, not a stacked double gap", () => {
    const pulses = encode("S O", DIT);
    const gapIndex = pulses.findIndex((p) => !p.on && p.durationMs === 700);
    expect(gapIndex).toBeGreaterThan(-1);
    // The word gap must replace, not follow, the inter-char gap: no two
    // consecutive "off" pulses should ever appear.
    for (let i = 1; i < pulses.length; i++) {
      expect(pulses[i].on === pulses[i - 1].on).toBe(false);
    }
  });

  it("never emits two consecutive pulses of the same on/off value", () => {
    const pulses = encode("HELLO WORLD", DIT);
    for (let i = 1; i < pulses.length; i++) {
      expect(pulses[i].on).not.toBe(pulses[i - 1].on);
    }
  });

  it("does not end with a trailing gap", () => {
    const pulses = encode("HI", DIT);
    expect(pulses[pulses.length - 1].on).toBe(true);
  });

  it("skips unsupported characters without emitting stray pulses", () => {
    const withUnsupported = encode("A@A", DIT);
    const withoutUnsupported = encode("AA", DIT);
    expect(withUnsupported).toEqual(withoutUnsupported);
  });

  it("is case-insensitive", () => {
    expect(encode("sos", DIT)).toEqual(encode("SOS", DIT));
  });
});
