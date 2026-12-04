import { describe, expect, it } from "vitest";
import { detectLanguage, dominantLanguage, MIN_GUESS_WORDS } from "./language-detect";

describe("detectLanguage", () => {
  it("names the language of a few sung lines", () => {
    expect(detectLanguage("Tu és a razão da minha vida, meu Senhor, eu não vou te deixar").language).toBe("portuguese");
    expect(detectLanguage("You are the reason that I sing, my Lord, and I will not let you go").language).toBe("english");
    expect(detectLanguage("Tú eres la razón de mi vida, mi Señor, yo no te voy a dejar").language).toBe("spanish");
    expect(detectLanguage("Tu es la raison de ma vie, mon Seigneur, je ne te quitterai pas").language).toBe("french");
    expect(detectLanguage("Du bist der Grund für mein Leben, mein Herr, ich lasse dich nicht los").language).toBe("german");
  });

  it("uses accents when the stopwords are few", () => {
    expect(detectLanguage("coração salvação oração canção aleluia irmão paixão").language).toBe("portuguese");
  });

  it("says nothing for a handful of words, or for words that fit two languages alike", () => {
    expect(detectLanguage("oh oh yeah").language).toBeNull();
    expect(detectLanguage("").language).toBeNull();
    expect(detectLanguage("la la la la la la la la").language).toBeNull();
    expect(MIN_GUESS_WORDS).toBeGreaterThan(3);
  });
});

describe("dominantLanguage", () => {
  const g = (language: "portuguese" | "english" | "spanish" | null, words: number) => ({ language, margin: 3, words });

  it("takes the language most of the singing is in, weighted by words", () => {
    expect(dominantLanguage([g("portuguese", 40), g("spanish", 10), g("portuguese", 30)])).toBe("portuguese");
    expect(dominantLanguage([g("portuguese", 10), g("spanish", 60)])).toBe("spanish");
  });

  it("has no winner without a majority, or without a guess", () => {
    expect(dominantLanguage([g("portuguese", 30), g("english", 30)])).toBeNull();
    expect(dominantLanguage([g(null, 30), g(null, 20)])).toBeNull();
    expect(dominantLanguage([])).toBeNull();
  });
});
