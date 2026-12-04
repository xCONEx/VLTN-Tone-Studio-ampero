// Which language a stretch of transcribed lyrics is in, from its words alone. Whisper's own detection reads the start of each
// window, and a window that opens on humming or an instrumental often guesses wrong (Portuguese heard as Spanish or English), so
// the transcriber checks each window's text against this and runs a disagreeing window again with the song's language.
// Pure: no model, so it is tested with plain strings.

import type { LyricsLanguage } from "./lyrics-options";

export type KnownLanguage = Exclude<LyricsLanguage, "auto">;

/** Frequent short words that mark a language. Words shared with another language are listed where they are the common use. */
const STOPWORDS: Record<KnownLanguage, readonly string[]> = {
  english: "the and you your that this with for are was but not have from they will would there their what when who all one can just like love lord god oh my me i'm i'll don't we of to in it is on be as at by so if he she his her him our us up out no yes".split(" "),
  portuguese: "o a os as um uma de do da dos das em no na nos nas por para com sem que não nao se eu tu ele ela nós nos vós eles elas meu minha seu sua teu tua é são foi vai vou está estou você voce mais mas como quando onde porque senhor deus jesus amor vida coração".split(" "),
  spanish: "el la los las un una de del en por para con sin que no se yo tú tu él ella nosotros ellos mi mis su sus es son fue va voy está estoy usted más pero como cuando donde porque señor dios jesús amor vida corazón y o".split(" "),
  french: "le la les un une des du de en dans pour avec sans que qui ne pas se je tu il elle nous vous ils elles mon ma mes son sa ses est sont était suis es vous plus mais comme quand où parce seigneur dieu jésus amour vie coeur et ou au aux".split(" "),
  german: "der die das ein eine einen dem den des von zu mit ohne dass nicht sich ich du er sie es wir ihr mein dein sein ist sind war bin bist du aber wie wenn wo weil herr gott jesus liebe leben herz und oder auf im".split(" "),
  italian: "il lo la i gli le un una di del della in per con senza che non si io tu lui lei noi voi loro mio mia tuo tua suo sua è sono era sei più ma come quando dove perché signore dio gesù amore vita cuore e o al nel".split(" "),
  dutch: "de het een van voor met zonder dat niet zich ik jij hij zij wij jullie mijn jouw zijn haar is zijn was ben bent maar hoe wanneer waar omdat heer god jezus liefde leven hart en of op in te aan als ook".split(" "),
  afrikaans: "die 'n van vir met sonder dat nie ek jy hy sy ons julle my jou sy haar is was het maar hoe wanneer waar omdat here god jesus liefde lewe hart en of op in te aan as ook jou".split(" "),
};

/** Letters that point to one language (or a small family) on their own. */
const MARKS: ReadonlyArray<{ pattern: RegExp; language: KnownLanguage; weight: number }> = [
  { pattern: /[ãõ]/g, language: "portuguese", weight: 2 },
  { pattern: /ç(?=[ãõ]|a|o|u)/g, language: "portuguese", weight: 1 },
  { pattern: /[ñ¿¡]/g, language: "spanish", weight: 2 },
  { pattern: /ß/g, language: "german", weight: 2 },
  { pattern: /[äöü]/g, language: "german", weight: 1 },
  { pattern: /[èêëîïôûù]/g, language: "french", weight: 1 },
  { pattern: /œ/g, language: "french", weight: 2 },
];

export interface LanguageGuess {
  language: KnownLanguage | null;
  /** The winner's score over the runner-up's, 0 when there is no winner. */
  margin: number;
  /** Words the text had, so a caller can ignore a guess from a handful of words. */
  words: number;
}

/** Fewest words a window needs before its guess counts. */
export const MIN_GUESS_WORDS = 6;
/** The winner must score at least this many times the runner-up. */
export const MIN_MARGIN = 1.5;

const tokens = (text: string) => text.toLowerCase().match(/[\p{L}'’]+/gu)?.map((w) => w.replace(/’/g, "'")) ?? [];

const SETS = Object.fromEntries(Object.entries(STOPWORDS).map(([language, words]) => [language, new Set(words)])) as Record<KnownLanguage, Set<string>>;

/** Scores of every language for `text`: stopword hits plus weighted accent marks. */
export function languageScores(text: string): Record<KnownLanguage, number> {
  const scores = Object.fromEntries(Object.keys(STOPWORDS).map((l) => [l, 0])) as Record<KnownLanguage, number>;
  for (const word of tokens(text)) for (const language of Object.keys(scores) as KnownLanguage[]) if (SETS[language].has(word)) scores[language] += 1;
  const lower = text.toLowerCase();
  for (const { pattern, language, weight } of MARKS) scores[language] += weight * (lower.match(pattern)?.length ?? 0);
  return scores;
}

/** The language of `text`, or null when the words do not say (too few, or two languages score alike). */
export function detectLanguage(text: string): LanguageGuess {
  const words = tokens(text).length;
  const scores = languageScores(text);
  const ranked = (Object.keys(scores) as KnownLanguage[]).sort((a, b) => scores[b] - scores[a]);
  const [best, second] = ranked;
  if (words < MIN_GUESS_WORDS || scores[best] < 2) return { language: null, margin: 0, words };
  const margin = scores[second] === 0 ? Infinity : scores[best] / scores[second];
  return margin >= MIN_MARGIN ? { language: best, margin, words } : { language: null, margin, words };
}

/** The language most windows agree on, weighted by their words: the winner needs more than half of the confident words. Null if none. */
export function dominantLanguage(guesses: readonly LanguageGuess[]): KnownLanguage | null {
  const weight = new Map<KnownLanguage, number>();
  let total = 0;
  for (const g of guesses) {
    if (!g.language) continue;
    weight.set(g.language, (weight.get(g.language) ?? 0) + g.words);
    total += g.words;
  }
  for (const [language, w] of weight) if (w * 2 > total) return language;
  return null;
}
