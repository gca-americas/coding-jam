import { FlashDecoder } from "../core/flashDecoder";
import { DEFAULT_DIT_MS } from "../core/flashEncoder";
import type { SymbolErrorInfo } from "../core/types";

const ROI_SIZE = 40; // px, square region sampled from the center of the capture canvas
const CAPTURE_WIDTH = 160;
const CAPTURE_HEIGHT = 120;
const SPARKLINE_HISTORY = 200;
const LUMINANCE_MAX = 255;

const video = document.querySelector<HTMLVideoElement>("#preview")!;
const captureCanvas = document.querySelector<HTMLCanvasElement>("#capture")!;
const sparkline = document.querySelector<HTMLCanvasElement>("#sparkline")!;
const decodedEl = document.querySelector<HTMLDivElement>("#decoded-text")!;
const statusEl = document.querySelector<HTMLParagraphElement>("#status")!;
const ditMsInput = document.querySelector<HTMLInputElement>("#dit-ms")!;
const startButton = document.querySelector<HTMLButtonElement>("#start-camera")!;
const clearButton = document.querySelector<HTMLButtonElement>("#clear-text")!;

const captureCtx = captureCanvas.getContext("2d", { willReadFrequently: true })!;
const sparklineCtx = sparkline.getContext("2d")!;

const luminanceHistory: number[] = [];
let rafId: number | null = null;

function sampleRoiLuminance(): number {
  captureCtx.drawImage(video, 0, 0, CAPTURE_WIDTH, CAPTURE_HEIGHT);
  const x = Math.floor((CAPTURE_WIDTH - ROI_SIZE) / 2);
  const y = Math.floor((CAPTURE_HEIGHT - ROI_SIZE) / 2);
  const { data } = captureCtx.getImageData(x, y, ROI_SIZE, ROI_SIZE);

  let sum = 0;
  const pixelCount = data.length / 4;
  for (let i = 0; i < data.length; i += 4) {
    sum += 0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2];
  }
  return sum / pixelCount;
}

function drawSparkline(): void {
  const { width, height } = sparkline;
  sparklineCtx.clearRect(0, 0, width, height);
  sparklineCtx.beginPath();
  sparklineCtx.strokeStyle = "#5ec9ff";
  sparklineCtx.lineWidth = 2;

  luminanceHistory.forEach((luminance, i) => {
    const x = (i / SPARKLINE_HISTORY) * width;
    const y = height - (luminance / LUMINANCE_MAX) * height;
    if (i === 0) sparklineCtx.moveTo(x, y);
    else sparklineCtx.lineTo(x, y);
  });
  sparklineCtx.stroke();
}

function logSymbolError(info: SymbolErrorInfo): void {
  console.debug("[flashIM] symbol error:", info.reason, `${info.durationMs.toFixed(0)}ms`);
}

async function startCamera(): Promise<void> {
  startButton.disabled = true;
  statusEl.textContent = "Requesting camera permission...";

  const stream = await navigator.mediaDevices.getUserMedia({
    video: { width: { ideal: 320 }, height: { ideal: 240 } },
    audio: false,
  });
  video.srcObject = stream;
  await video.play();

  captureCanvas.width = CAPTURE_WIDTH;
  captureCanvas.height = CAPTURE_HEIGHT;

  const ditMs = Number(ditMsInput.value) || DEFAULT_DIT_MS;
  const decoder = new FlashDecoder(
    { ditMs },
    {
      onCharacter: (char) => {
        decodedEl.textContent = (decodedEl.textContent ?? "") + char;
      },
      onWordBoundary: () => {
        decodedEl.textContent = (decodedEl.textContent ?? "") + " ";
      },
      onSymbolError: logSymbolError,
    },
  );

  statusEl.textContent = "Camera live — aim it at the sender window's blinking region.";

  const frame = (): void => {
    const luminance = sampleRoiLuminance();
    decoder.ingest({ timestampMs: performance.now(), luminance });

    luminanceHistory.push(luminance);
    if (luminanceHistory.length > SPARKLINE_HISTORY) luminanceHistory.shift();
    drawSparkline();

    rafId = requestAnimationFrame(frame);
  };
  rafId = requestAnimationFrame(frame);
}

startButton.addEventListener("click", () => {
  startCamera().catch((err: unknown) => {
    statusEl.textContent = `Camera error: ${err instanceof Error ? err.message : String(err)}`;
    startButton.disabled = false;
    if (rafId !== null) cancelAnimationFrame(rafId);
  });
});

clearButton.addEventListener("click", () => {
  decodedEl.textContent = "";
});
