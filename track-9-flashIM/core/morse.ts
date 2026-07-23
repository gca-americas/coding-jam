// Char <-> Morse pattern lookup ('.' = dit, '-' = dah). Space is handled
// separately by callers as a word gap, not as a table entry.
const CHAR_TO_MORSE: Record<string, string> = {
  A: ".-", B: "-...", C: "-.-.", D: "-..", E: ".", F: "..-.",
  G: "--.", H: "....", I: "..", J: ".---", K: "-.-", L: ".-..",
  M: "--", N: "-.", O: "---", P: ".--.", Q: "--.-", R: ".-.",
  S: "...", T: "-", U: "..-", V: "...-", W: ".--", X: "-..-",
  Y: "-.--", Z: "--..",
  "0": "-----", "1": ".----", "2": "..---", "3": "...--", "4": "....-",
  "5": ".....", "6": "-....", "7": "--...", "8": "---..", "9": "----.",
  ".": ".-.-.-", ",": "--..--", "?": "..--..", "/": "-..-.", "-": "-....-",
};

const MORSE_TO_CHAR: Record<string, string> = Object.fromEntries(
  Object.entries(CHAR_TO_MORSE).map(([char, pattern]) => [pattern, char]),
);

export function charToMorse(char: string): string | undefined {
  return CHAR_TO_MORSE[char.toUpperCase()];
}

export function morseToChar(pattern: string): string | undefined {
  return MORSE_TO_CHAR[pattern];
}
