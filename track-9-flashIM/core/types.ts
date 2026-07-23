export interface Pulse {
  on: boolean;
  durationMs: number;
}

export interface FlashSample {
  timestampMs: number;
  luminance: number;
}

export interface SymbolErrorInfo {
  reason: string;
  durationMs: number;
}

export interface DecoderEvents {
  onCharacter?: (char: string) => void;
  onWordBoundary?: () => void;
  onSymbolError?: (info: SymbolErrorInfo) => void;
}
