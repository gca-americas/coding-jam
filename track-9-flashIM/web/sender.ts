import { encode, DEFAULT_DIT_MS } from "../core/flashEncoder";
import type { Pulse } from "../core/types";

// Drift-corrected playback: every rAF tick compares performance.now() against
// a fixed playStartMs anchor and re-derives which pulse we should currently
// be in, rather than chaining setTimeout(pulse.durationMs) calls whose
// per-call scheduling slop would compound over a long message.
class PulsePlayer {
  private pulses: Pulse[] = [];
  private cumulativeStartMs: number[] = [];
  private totalDurationMs = 0;
  private playStartMs: number | null = null;
  private rafId: number | null = null;

  constructor(
    private readonly onStateChange: (on: boolean) => void,
    private readonly onDone: () => void,
  ) {}

  play(pulses: Pulse[]): void {
    this.stop();
    this.pulses = pulses;
    this.cumulativeStartMs = [];
    let acc = 0;
    for (const pulse of pulses) {
      this.cumulativeStartMs.push(acc);
      acc += pulse.durationMs;
    }
    this.totalDurationMs = acc;

    if (pulses.length === 0) {
      this.onDone();
      return;
    }

    this.playStartMs = performance.now();
    this.rafId = requestAnimationFrame(this.tick);
  }

  stop(): void {
    if (this.rafId !== null) cancelAnimationFrame(this.rafId);
    this.rafId = null;
    this.playStartMs = null;
    this.onStateChange(false);
  }

  private tick = (): void => {
    if (this.playStartMs === null) return;
    const elapsedMs = performance.now() - this.playStartMs;

    if (elapsedMs >= this.totalDurationMs) {
      this.playStartMs = null;
      this.rafId = null;
      this.onStateChange(false);
      this.onDone();
      return;
    }

    const index = this.findPulseIndex(elapsedMs);
    this.onStateChange(this.pulses[index].on);
    this.rafId = requestAnimationFrame(this.tick);
  };

  private findPulseIndex(elapsedMs: number): number {
    for (let i = this.cumulativeStartMs.length - 1; i >= 0; i--) {
      if (elapsedMs >= this.cumulativeStartMs[i]) return i;
    }
    return 0;
  }
}

const messageInput = document.querySelector<HTMLInputElement>("#message")!;
const ditMsInput = document.querySelector<HTMLInputElement>("#dit-ms")!;
const sendButton = document.querySelector<HTMLButtonElement>("#send")!;
const flashRegion = document.querySelector<HTMLDivElement>("#flash-region")!;
const statusEl = document.querySelector<HTMLParagraphElement>("#status")!;

const player = new PulsePlayer(
  (on) => flashRegion.classList.toggle("lit", on),
  () => {
    sendButton.disabled = false;
    statusEl.textContent = "Done.";
  },
);

sendButton.addEventListener("click", () => {
  const text = messageInput.value.trim();
  if (!text) {
    statusEl.textContent = "Type a message first.";
    return;
  }

  const ditMs = Number(ditMsInput.value) || DEFAULT_DIT_MS;
  const pulses = encode(text, ditMs);
  if (pulses.length === 0) {
    statusEl.textContent = "Nothing to send (no supported characters).";
    return;
  }

  sendButton.disabled = true;
  statusEl.textContent = `Sending "${text}"...`;
  player.play(pulses);
});
