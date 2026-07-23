import { charToMorse } from "./morse";
import type { Pulse } from "./types";

// Shared protocol timing constants, expressed in units of DIT_MS. Both the
// encoder and decoder import these so they can never drift apart.
export const DIT_UNITS = 1;
export const DASH_UNITS = 3;
export const INTRA_SYMBOL_GAP_UNITS = 1;
export const INTER_CHAR_GAP_UNITS = 3;
export const WORD_GAP_UNITS = 7;

export const DEFAULT_DIT_MS = 150;

function ensureGap(pulses: Pulse[], durationMs: number): void {
  const last = pulses[pulses.length - 1];
  if (last && !last.on) {
    // A larger pending gap always wins; never stack two "off" pulses back
    // to back, which would otherwise create ambiguous zero-length gaps.
    last.durationMs = Math.max(last.durationMs, durationMs);
  } else {
    pulses.push({ on: false, durationMs });
  }
}

export function encode(text: string, ditMs: number = DEFAULT_DIT_MS): Pulse[] {
  const pulses: Pulse[] = [];
  const upper = text.toUpperCase();

  for (let ci = 0; ci < upper.length; ci++) {
    const ch = upper[ci];

    if (ch === " ") {
      ensureGap(pulses, WORD_GAP_UNITS * ditMs);
      continue;
    }

    const pattern = charToMorse(ch);
    if (!pattern) continue; // unsupported character: skip, don't emit pulses

    for (let si = 0; si < pattern.length; si++) {
      if (si > 0) {
        ensureGap(pulses, INTRA_SYMBOL_GAP_UNITS * ditMs);
      }
      const symbol = pattern[si];
      pulses.push({ on: true, durationMs: (symbol === "-" ? DASH_UNITS : DIT_UNITS) * ditMs });
    }

    const next = upper[ci + 1];
    if (next !== undefined && next !== " ") {
      ensureGap(pulses, INTER_CHAR_GAP_UNITS * ditMs);
    }
  }

  return pulses;
}
