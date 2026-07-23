# track-9-flashIM — Webcam Prototype Plan (Android dropped)

## Why the pivot

The original plan was an Android app using CameraX (torch to send, camera to receive Morse-coded
light pulses). That's been dropped per direction change: no physical Android device is available
to test on, and none of the Android toolchain (Gradle/AGP/SDK) is installed on this machine yet.
Pivoting to a webcam-based prototype removes that whole setup/testing risk and replaces it with
something runnable immediately on the laptop.

## What carries over unchanged

The core algorithm design is language-agnostic and was always deliberately decoupled from the
camera transport, so it survives the pivot as-is conceptually:

- **Morse lookup table** — A–Z, 0–9, `. , ? / -`, space = word gap
- **Encoder** — text -> timeline of on/off pulse durations, built from one shared `DIT_MS`
  protocol constant (dash = 3 units, intra-symbol gap = 1, inter-char gap = 3, inter-word gap = 7)
- **Decoder** — stateful hysteresis dual-threshold state machine driven off a rolling noise-floor
  estimate, nearest-neighbor bucket classification of observed pulse/gap durations, streaming
  callback emission (`onCharacter`, `onWordBoundary`, `onSymbolError`)
- **Test matrix** — encode/decode round-trip, decoder against encoder output with no noise,
  jitter/dropped/duplicate-sample robustness, sub-threshold noise must not trigger false pulses,
  dark-background baseline

Only the *transport* changes (webcam instead of CameraX + torch), and the *implementation
language* is now open instead of locked to Kotlin.

## The hard part of this pivot: what is the "sender"?

With one webcam and no second phone flashing a torch, nothing physically emits the Morse pattern
by itself. Options, cheapest/most self-contained first:

1. **Algorithm-only validation (no camera at all).** Feed the encoder's pulse timeline straight
   into the decoder as synthetic `(timestamp, luminance)` samples — the same approach as the
   original unit-test plan. Proves the algorithm is correct with zero camera involvement. Do this
   first regardless of everything else below.
2. **Screen-flash simulation, single machine.** One script blinks a bright/dark region on a
   screen according to the Morse timeline; a separate script points the webcam at that screen
   (needs a second monitor, or a phone/tablet screen propped in front of the webcam) and decodes
   it. This is the closest thing to an end-to-end test of the real capture pipeline, with precise
   sender-side timing controlled in software.
3. **Manual/physical light source.** Point the webcam at a phone flashlight or any hand-toggled
   light (or a phone's existing Morse-flashlight app). Validates capture/noise-handling mechanics
   against a real, uncontrolled light source, but hand timing won't hit `DIT_MS` precisely, so
   this can't validate full message decode — only capture-side plumbing.
4. **Two-machine loopback.** Sender (screen-flash) on one device, receiver (webcam) on another,
   if a second device is available. Closest analog to the original two-phone use case.

**Recommendation:** do (1) first, then (2) as the main deliverable, since it's fully self-
contained on one machine and gives repeatable, precise sender-side timing.

## Stack choice (still open — see Open Questions)

**Option A — Python + OpenCV** (fits this repo's Python-mini-app pattern)
- `cv2.VideoCapture(0)` for webcam frames (AVFoundation backend on macOS; no ffmpeg needed for
  live capture)
- Requires `pip install opencv-python` (not currently installed; ~50-90MB wheel, no Homebrew
  cask needed)
- `core` logic ports ~1:1: `morse.py`, `flash_encoder.py`, `flash_decoder.py`, `noise_floor.py`,
  with `pytest` unit tests mirroring the original test list
- Sender (screen-flash) can also be a small Python script (Tk/Pygame fullscreen window) for
  precise timing control

**Option B — Browser-only (HTML/JS, `getUserMedia` + `<canvas>`)**
- Zero installs — any modern browser already on the machine supports camera capture and canvas
  pixel readback
- Sender and receiver can be two tabs/windows of the same static page, or two separate pages
- Naturally demoable as a shareable page with a live luminance graph
- Same algorithm ported to TypeScript/JS instead of Python

Leaning towards **Option A** for real-time-loop iteration speed and closeness to the original
design, but this is a genuine toss-up — see open question 1 below.

## Proposed file layout (Option A, pending confirmation)

```
track-9-flashIM/
  core/
    morse.py            # char <-> pattern lookup
    flash_encoder.py     # text -> list[Pulse(on: bool, duration_ms: int)]
    noise_floor.py       # rolling noise-floor / baseline estimator
    flash_decoder.py     # stateful hysteresis decoder, ingest(sample) -> events
  tests/
    test_morse.py
    test_flash_encoder.py
    test_flash_decoder_roundtrip.py
    test_flash_decoder_jitter.py
    test_flash_decoder_noise.py
    synthetic_sample_generator.py   # Pulse timeline -> sampled (t, luminance) w/ jitter/noise
  webcam/
    sender_screen_flash.py   # fullscreen blink window driven by encoder timeline
    receiver_webcam.py       # cv2.VideoCapture loop -> luminance -> decoder -> printed text
  requirements.txt
```

## Open questions (need answers before implementation starts)

1. **Language:** Python + OpenCV, or browser/JS (`getUserMedia`), or something else?
2. **Second screen availability:** is there actually a second monitor/phone/tablet screen to
   point the webcam at for the screen-flash self-test (option 2 above), or should the plan
   assume algorithm-only testing plus a manual/physical light source is the only camera-facing
   validation available?
3. **Scope:** is the webcam version now the entire scope of track-9, or should `core` logic stay
   structured so it could later be ported back into a real Android app?

## Status

Plan drafted, awaiting answers to the open questions above before writing real code.
