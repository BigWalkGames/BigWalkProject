// Helpers for the word bank debug overlay (P49): which player's target bigrams cover each letter.

/** One letter of a word, and the indexes of the players whose target bigrams cover it. */
export type MarkedLetter = { char: string; owners: number[] };

/**
 * Marks every letter that is part of a target bigram. `targets[i]` is player i's set of
 * target bigrams. A letter in two overlapping bigrams of the same player is listed once.
 */
export function markWord(word: string, targets: ReadonlySet<string>[]): MarkedLetter[] {
  return [...word].map((char, i) => ({
    char,
    owners: targets.flatMap((set, player) => {
      const before = i > 0 && set.has(word.slice(i - 1, i + 1));
      const after = i < word.length - 1 && set.has(word.slice(i, i + 2));
      return before || after ? [player] : [];
    }),
  }));
}

/** Which players have a target bigram in the word, as player indexes. */
export function wordOwners(word: string, targets: ReadonlySet<string>[]): number[] {
  return targets.flatMap((set, player) => {
    for (let i = 0; i < word.length - 1; i++) {
      if (set.has(word.slice(i, i + 2))) return [player];
    }
    return [];
  });
}

/**
 * How many words in the bank contain each player's target bigrams, and how many contain
 * bigrams of every player at once.
 */
export function countOwners(words: string[], targets: ReadonlySet<string>[]): { perPlayer: number[]; all: number } {
  const perPlayer = targets.map(() => 0);
  let all = 0;
  for (const word of words) {
    const owners = wordOwners(word, targets);
    for (const player of owners) perPlayer[player]++;
    if (targets.length > 1 && owners.length === targets.length) all++;
  }
  return { perPlayer, all };
}
