# track-9-flashIM — Webcam Prototype Plan (Option B: Browser/JS)

## Decision log
- Android dropped (no device, no toolchain installed) -> pivoted to webcam-based prototype.
- Stack: **Option B, browser-only (HTML/JS/TS, `getUserMedia` + `<canvas>`)**, chosen over
  Python+OpenCV for zero-install friction (every machine already has a browser).
- Self-test setup: **two browser windows on one monitor**, physically positioned so the
  receiver window's webcam feed points at the sender window's blinking region. No second
  physical monitor or device required. This resolves the "how do we test on one machine"
  question raised earlier without needing extra hardware.
- Scope: still open whether this is the final deliverable or a stepping stone back to a real
  Android app later — `core` logic is written as plain, dependency-free TS/JS functions/classes
  specifically so porting the *design* back to Kotlin later stays easy (no browser-API leakage
  into the algorithm layer).

## What carries over unchanged from the original Android design
The algorithm layer is transport-agnostic and unchanged in spirit, just implemented in TS:
- Morse lookup table (A–Z, 0–9, `. , ? / -`, space = word gap)
- Encoder: text -> `Pulse[]` (`{on: boolean, durationMs: number}`), single shared `DIT_MS`
  constant (dash = 3 units, intra-symbol gap = 1, inter-char gap = 3, inter-word gap = 7)
- Decoder: stateful hysteresis dual-threshold state machine over a rolling noise-floor estimate,
  nearest-neighbor bucket classification of observed durations, streaming event callbacks
  (`onCharacter`, `onWordBoundary`, `onSymbolError`)
- Test matrix: encode/decode round-trip, decoder-vs-encoder with no noise, jitter/dropped/
  duplicate-sample robustness, sub-threshold noise must not trigger false pulses, dark-baseline

## Two-window self-test design
- `sender.html` — full-viewport `<div>` that toggles between a bright color (e.g. white) and a
  dark color (background) driven by a monotonic-clock loop walking the encoder's `Pulse[]`
  timeline (same drift-correction concern as the original Android `TorchController` — use
  `performance.now()` deltas, not compounding `setTimeout` delays). A text input + "Send" button
  triggers a fresh encode+playback.
- `receiver.html` — requests `getUserMedia({video: true})`, draws frames to an offscreen
  `<canvas>`, reads a small centered pixel ROI each `requestAnimationFrame` tick, averages
  luminance (`0.299R + 0.587G + 0.114B` or simple average — ROI is small so exact weighting
  doesn't matter much), feeds `{timestampMs, luminance}` into the decoder, renders decoded text
  live plus a live luminance sparkline/graph (useful for tuning thresholds visually — nice fit
  for local canvas debugging without needing devtools).
- Both pages import the *same* `core` TS module (no server needed — can run as static files
  opened directly, or via a trivial static server for `getUserMedia` permission reasons: some
  browsers require a secure context, so `file://` may not grant camera permission — plan to serve
  via a minimal local dev server, e.g. `npx serve` or `python -m http.server`, over
  `http://localhost`, which counts as a secure context).

## Proposed file layout

```
track-9-flashIM/
  core/
    morse.ts              # char <-> pattern lookup
    flashEncoder.ts        # text -> Pulse[]
    noiseFloor.ts          # rolling noise-floor / baseline estimator
    flashDecoder.ts        # stateful hysteresis decoder, ingest(sample) -> events
    types.ts               # Pulse, FlashSample, DecoderEvent shared types
  core/__tests__/
    morse.test.ts
    flashEncoder.test.ts
    flashDecoder.roundtrip.test.ts
    flashDecoder.jitter.test.ts
    flashDecoder.noise.test.ts
    syntheticSampleGenerator.ts   # Pulse[] -> sampled FlashSample[] w/ jitter/drop/dup/noise
  web/
    sender.html / sender.ts       # blinking-div sender, drift-corrected playback loop
    receiver.html / receiver.ts   # getUserMedia + canvas ROI luminance -> decoder -> live text
    shared.css                    # minimal styling for both pages
  package.json                   # vitest (or jest) for core tests, esbuild/vite for bundling
  tsconfig.json
  PLAN.md                        # already written at repo root, will be updated to match this
```

## Build/test tooling (needs Node — check availability before committing to versions)
- Test runner: `vitest` (fast, zero-config-ish, works well with plain TS, no need for ts-jest
  config friction) for `core/__tests__/*`.
- Bundling/dev server for `web/`: `vite` — gives a `localhost` dev server for free (solves the
  secure-context requirement for `getUserMedia`) plus fast reload while tuning thresholds.
- No backend/server logic needed at all; this is 100% client-side static pages.

## Implementation order
1. Port `core/` algorithm from the Android design docs into TS, with the full test matrix
   passing under `vitest` — zero browser/camera involvement, fastest feedback loop.
2. Build `sender.html`/`sender.ts` — verify visually (by eye) that it blinks in a plausible
   Morse-like pattern for a test string.
3. Build `receiver.html`/`receiver.ts` — verify `getUserMedia` permission flow, canvas ROI
   readback, and live luminance graph render correctly (even before wiring the decoder).
4. Wire `receiver.ts`'s per-frame luminance samples into the `core` decoder; run the two-window
   physical self-test (sender window blinking, receiver window's webcam aimed at it).
5. Tune thresholds/`DIT_MS`/ROI size against real capture noise (webcam auto-exposure will react
   to the flash somewhat, similar to the AE-reaction concern flagged in the original Android
   plan — may need to pick a `DIT_MS` large enough, and/or a brief settle time, to tolerate
   webcam AE lag, since browsers offer no manual exposure control comparable to Camera2Interop).

## Known constraints carried over / new for the browser transport
- Browsers give **no manual exposure/AE-lock control** (unlike Camera2Interop) — webcam
  auto-exposure will react to the flash and may need a more generous `DIT_MS` or tolerance
  window than the Android version assumed. This is the main new risk introduced by the browser
  transport and should be validated early in step 5.
- `getUserMedia` requires a secure context (`https://` or `localhost`) — plain `file://` won't
  reliably grant camera access, hence the small dev server in the tooling above.
- Rolling shutter / frame-rate throttling concerns from the original plan still apply in
  principle but are less controllable from a browser than from CameraX; treat as a documented
  limitation rather than something to fix.

## Still-open item carried from before
- Q3 (scope: webcam-only vs. future Android port) — still unanswered, but the file layout above
  keeps `core` free of any DOM/browser API so porting the *design* back to Kotlin later stays
  low-cost regardless of the answer.

## Status
Steps 1–3 of the implementation order are built:
- `core/` ported to TS with the full test matrix passing under `vitest` (24 tests: morse lookup,
  encoder pulse-train shape, decoder round-trip, jitter/drop/duplicate-sample robustness,
  sub-threshold-noise/dark-baseline false-positive checks). `npx tsc --noEmit` is clean.
- `web/sender.html`/`sender.ts` built: drift-corrected `performance.now()`-anchored playback loop
  (re-derives the current pulse index from elapsed time each `requestAnimationFrame` tick instead
  of chaining `setTimeout`s), text input + Send button.
- `web/receiver.html`/`receiver.ts` built: `getUserMedia` request, offscreen capture canvas, ROI
  luminance sampling wired straight into `FlashDecoder`, live decoded-text output, live luminance
  sparkline.
- Verified: `npm run build` (multi-page Vite build, `web/vite.config.ts`) and `npm run dev`
  (`vite web`) both work; confirmed the dev server resolves the `core/` import across the `web/`
  root boundary via `/@fs/...` without extra `server.fs.allow` config, addressing the plan's
  secure-context/module-resolution concern.

Not yet done (needs a real browser + webcam, which this environment doesn't have): step 2's
by-eye blink check, step 3's live permission-prompt/ROI/sparkline check, step 4's physical
two-window self-test, and step 5's threshold/`DIT_MS` tuning against real capture noise. Next
action for a human: `npm run dev`, open `sender.html` and `receiver.html` in two windows, aim the
receiver's webcam at the sender's blinking region, and iterate on thresholds from there.
