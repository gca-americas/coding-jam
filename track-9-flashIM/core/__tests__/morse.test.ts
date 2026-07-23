import { describe, expect, it } from "vitest";
import { charToMorse, morseToChar } from "../morse";

describe("morse lookup table", () => {
  it("maps letters to their known patterns", () => {
    expect(charToMorse("A")).toBe(".-");
    expect(charToMorse("s")).toBe("...");
    expect(charToMorse("O")).toBe("---");
    expect(charToMorse("Z")).toBe("--..");
  });

  it("maps digits to their known patterns", () => {
    expect(charToMorse("0")).toBe("-----");
    expect(charToMorse("9")).toBe("----.");
  });

  it("maps supported punctuation", () => {
    expect(charToMorse(".")).toBe(".-.-.-");
    expect(charToMorse(",")).toBe("--..--");
    expect(charToMorse("?")).toBe("..--..");
    expect(charToMorse("/")).toBe("-..-.");
    expect(charToMorse("-")).toBe("-....-");
  });

  it("returns undefined for unsupported characters", () => {
    expect(charToMorse("@")).toBeUndefined();
    expect(charToMorse(" ")).toBeUndefined();
  });

  it("is invertible via morseToChar", () => {
    for (const char of "ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789") {
      const pattern = charToMorse(char);
      expect(pattern).toBeDefined();
      expect(morseToChar(pattern as string)).toBe(char);
    }
  });

  it("returns undefined for an unknown pattern", () => {
    expect(morseToChar("......")).toBeUndefined();
  });
});
