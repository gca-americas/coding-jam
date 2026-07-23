import {
  DASH_UNITS,
  DIT_UNITS,
  INTER_CHAR_GAP_UNITS,
  INTRA_SYMBOL_GAP_UNITS,
  WORD_GAP_UNITS,
} from "./flashEncoder";
import { morseToChar } from "./morse";
import { NoiseFloorEstimator } from "./noiseFloor";
import type { DecoderEvents, FlashSample } from "./types";

export interface FlashDecoderOptions {
  /** Same shared protocol constant the encoder used, in ms per unit. */
  ditMs: number;
  /** Luminance units above the noise floor required to register "on". */
  highDelta?: number;
  /** Luminance units above the noise floor below which "on" reverts to "off". Must be < highDelta. */
  lowDelta?: number;
  /** Tolerance for nearest-neighbor duration classification, as a fraction (log-ratio) of a unit. */
  toleranceRatio?: number;
  /** Transitions shorter than this fraction of one unit are treated as glitches and ignored. */
  minGlitchUnitRatio?: number;
}

type State = "on" | "off";

interface Candidate<T extends string> {
  units: number;
  token: T;
}

const ON_CANDIDATES: Candidate<"." | "-">[] = [
  { units: DIT_UNITS, token: "." },
  { units: DASH_UNITS, token: "-" },
];

type GapToken = "intra" | "char" | "word";

const OFF_CANDIDATES: Candidate<GapToken>[] = [
  { units: INTRA_SYMBOL_GAP_UNITS, token: "intra" },
  { units: INTER_CHAR_GAP_UNITS, token: "char" },
  { units: WORD_GAP_UNITS, token: "word" },
];

export class FlashDecoder {
  private readonly ditMs: number;
  private readonly highDelta: number;
  private readonly lowDelta: number;
  private readonly toleranceRatio: number;
  private readonly minGlitchMs: number;
  private readonly noiseFloor = new NoiseFloorEstimator();
  private readonly events: DecoderEvents;

  private state: State = "off";
  private lastTransitionMs: number | null = null;
  private lastSampleMs: number | null = null;
  private symbolBuffer = "";
  // The receiver listens continuously, so the very first "off" period is an
  // arbitrary stretch of pre-message idle silence with no protocol meaning
  // (unlike every later gap, which sits between real symbols/characters).
  private seenFirstOn = false;

  constructor(options: FlashDecoderOptions, events: DecoderEvents = {}) {
    this.ditMs = options.ditMs;
    this.highDelta = options.highDelta ?? 40;
    this.lowDelta = options.lowDelta ?? 20;
    this.toleranceRatio = options.toleranceRatio ?? 0.6;
    this.minGlitchMs = (options.minGlitchUnitRatio ?? 0.3) * this.ditMs;
    this.events = events;
  }

  ingest(sample: FlashSample): void {
    const { timestampMs, luminance } = sample;
    this.lastSampleMs = timestampMs;

    if (this.lastTransitionMs === null) {
      this.lastTransitionMs = timestampMs;
    }

    if (this.state === "off") {
      this.noiseFloor.update(luminance);
    }

    const floor = this.noiseFloor.value;
    const wantsOn = this.state === "off" && luminance >= floor + this.highDelta;
    const wantsOff = this.state === "on" && luminance <= floor + this.lowDelta;

    if (!wantsOn && !wantsOff) return;

    const durationMs = timestampMs - this.lastTransitionMs;
    if (durationMs < this.minGlitchMs) {
      // Too short to be a real symbol/gap: ignore this crossing entirely,
      // stay in the current state as if the glitch never happened.
      return;
    }

    this.completeState(this.state, durationMs);
    this.state = wantsOn ? "on" : "off";
    this.lastTransitionMs = timestampMs;
  }

  /**
   * Call once the sample stream ends. A trailing "on" pulse never gets a
   * closing transition from a later sample, so its duration must be
   * completed here using the last-seen sample time before the buffered
   * character (if any) is finalized.
   */
  flush(): void {
    if (this.state === "on" && this.lastTransitionMs !== null && this.lastSampleMs !== null) {
      const durationMs = this.lastSampleMs - this.lastTransitionMs;
      if (durationMs >= this.minGlitchMs) {
        this.completeState("on", durationMs);
      }
      this.state = "off";
      this.lastTransitionMs = null;
    }
    this.finalizeCharacter();
  }

  private completeState(state: State, durationMs: number): void {
    const units = durationMs / this.ditMs;

    if (state === "on") {
      this.seenFirstOn = true;
      const symbol = this.classify(units, ON_CANDIDATES, durationMs);
      if (symbol) this.symbolBuffer += symbol;
      return;
    }

    if (!this.seenFirstOn) return; // pre-message idle silence: not a real gap

    const gap = this.classify(units, OFF_CANDIDATES, durationMs);
    if (gap === "char" || gap === "word") {
      this.finalizeCharacter();
    }
    if (gap === "word") {
      this.events.onWordBoundary?.();
    }
  }

  private classify<T extends string>(
    units: number,
    candidates: Candidate<T>[],
    durationMs: number,
  ): T | null {
    let best: { token: T; dist: number } | null = null;
    for (const candidate of candidates) {
      const dist = Math.abs(Math.log(units / candidate.units));
      if (!best || dist < best.dist) {
        best = { token: candidate.token, dist };
      }
    }

    const toleranceLog = Math.log(1 + this.toleranceRatio);
    if (best && best.dist <= toleranceLog) return best.token;

    this.events.onSymbolError?.({ reason: "unclassifiable-duration", durationMs });
    return null;
  }

  private finalizeCharacter(): void {
    if (this.symbolBuffer.length === 0) return;
    const char = morseToChar(this.symbolBuffer);
    if (char) {
      this.events.onCharacter?.(char);
    } else {
      this.events.onSymbolError?.({
        reason: `unknown-pattern:${this.symbolBuffer}`,
        durationMs: 0,
      });
    }
    this.symbolBuffer = "";
  }
}
