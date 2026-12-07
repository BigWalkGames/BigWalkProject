# Word Engine

## Overview

The word engine adapts typing practice to each player. It has three jobs:

1. **Build** the word bank for the player's next match.
2. **Learn** from each finished match by updating the player's typing stats.
3. **Report** the player's weak spots for display.

It finds the letter pairs (bigrams) a player is slow or error-prone on and gives them more practice on those pairs. The targeted words are mixed with common English words so practice still resembles normal typing.

- **Import from** `src/features/word-engine` (the `index.ts` barrel). Don't import internal files.
- **Pure TypeScript.** No React, no network, no storage. Every function takes data in and returns new data. Nothing is mutated.
- **Keyboard:** QWERTY only.
- **Word list:** 9,048 English words ranked by frequency, stored in the Supabase `words` table. The caller loads it and passes it in (see [Supabase data calls](#supabase-data-calls)).

## What the engine does

| Job | Input → Output | Methods |
|---|---|---|
| **1. Build** | `PlayerData` + recent words → word bank | `getWordBank` |
| **2. Learn** | `PlayerData` + one match's keystrokes → updated `PlayerData` | `cleanKeystrokes` → `updateStats` |
| **3. Report** | `PlayerData` → weakest bigrams, class latencies, hand accuracy | `getFeedback` |

Job 2 is what makes the engine adaptive. If it never runs, every bank is plain frequency sampling.

## What the engine doesn't do

These are owned by gameplay and backend code:

| Responsibility | Details |
|---|---|
| **Loading the word list** | Fetch the `words` table from Supabase once per session and pass it to `getWordBank` (see [Supabase data calls](#supabase-data-calls)). |
| **Typing UI and keystroke capture** | Record every keypress during a match as a `Keystroke`, following the [keystroke contract](#keystroke-contract). |
| **WPM and accuracy** | For signed-in players, `netWpm` and `netAccuracy` are all-time averages from `users.histories`. Signed-out players use their last match. The engine only reads `netWpm` (to choose a mode). It never calculates it. |
| **Saving and loading `PlayerData`** | `typing/player/playerStore.ts` loads it from Supabase before a match and saves the result of `updateStats` after. The engine has no storage. |
| **Recent words** | Keep the words from the player's last ~3 banks and pass them to `getWordBank` so words don't repeat across matches. |
| **Creating new players** | Build an empty `PlayerData` for a first-time player (see [New player](#new-player)). |
| **Showing feedback** | `getFeedback` returns data. Rendering it is up to the UI. |
| **Beginner mode** | Not implemented. Players below `beginnerWpm` currently get frequency-sampled words. |

## Match lifecycle (For Brandon and Matthew)

Calls marked `// Supabase` are where data enters or leaves the database. Everything else runs in memory.

```ts
import { getWordBank, cleanKeystrokes, updateStats, type Keystroke } from './features/word-engine'

// Once per session
const words = await supabaseWordBank.fetchWords(signal) // Supabase: words table (see below)

// Before the match
const player = await loadPlayer()                       // Supabase: get_player_stats
const recent = loadRecentWords()                        // in memory: Set<string>
const bank = getWordBank(words, 200, player, recent)

// During the match
const log: Keystroke[] = []                             // yours: push one entry per keypress

// After the match
const updated = updateStats(player, cleanKeystrokes(log))
await savePlayer(updated)                               // Supabase: update_player_stats
saveRecentWords(bank)                                   // in memory
```

## Supabase data calls (For Ramon)

The engine never calls Supabase itself. These are the points where gameplay or backend code does:

| When | Call | Table | Feeds / stores |
|---|---|---|---|
| Once per session | Load word list | `words` (exists: `db/words/schema.sql`) | `words` argument of `getWordBank` |
| Before each match | Load player | `get_player_stats` | `player` argument of `getWordBank`, `updateStats`, `getFeedback` |
| Before each match | Load recent words | kept in memory by `loadWordBank` | `recentWords` argument of `getWordBank` |
| After each match | Save player | `update_player_stats` | `bigramStats` / `keyStats` from `updateStats` |
| After each match | Save recent words | kept in memory by `loadWordBank` | the bank that was just played, last ~3 kept |

### Loading the word list (For Brandon and Kevin)

`supabaseWordBank.fetchWords` in `src/features/typing/wordbank/supabaseWordBank.ts` loads the list. Supabase returns **at most 1,000 rows per request** by default, and the table has 9,048 rows, so it pages through them. Columns are snake_case in the database and camelCase in `Word`, so it maps each row (`WordRow` → `Word`).

- **Load once, then reuse.** The list doesn't change during a session. `loadWordBank` fetches it on first use and keeps it in memory instead of fetching before every match.
- **Read access:** the table's row-level security policy allows reads by `anon` and `authenticated`, so it works before sign-in.
- **Keep rank order.** `getWordBank` takes the first `frequencyPool` entries as the common-word pool, so an unsorted list breaks frequency sampling.
- **Fallback.** If Supabase fails, times out or returns no words, `loadWordBank` builds the bank from the copy bundled with the app (`db/words/words.csv`, loaded by `words.ts`). It skips player stats, so the fallback bank is common words only.

### Word list source

Source, changes and license terms: [THIRD_PARTY_NOTICES.md](../../../THIRD_PARTY_NOTICES.md#word-list-google-10000-english).

### Player stats table (for Ramon)

Stats live in `word_engine.player_data`, one row per player. Clients have no direct access. They use two functions, each limited to the signed-in player's own row:

| Function | Does |
|---|---|
| `get_player_stats(acc_id)` | Returns the player's stats, with `net_wpm` / `net_accuracy` from `users.histories`. Returns empty stats if they have no row yet. |
| `update_player_stats(acc_id, bigrams, keys)` | Upserts `bigram_stats` and `key_stats` (stored as-is). Never changes `net_wpm` / `net_accuracy`. |

`playerStore` uses `localStorage` only for signed-out players and failed saves. See `db/20261104074854_player_data_owner_only_access.md`.

## Methods

### Core

| Method | Parameters | Returns | Description |
|---|---|---|---|
| `getWordBank` | `words: Word[]` (sorted by rank), `count: number`, `player: PlayerData \| null = null`, `recentWords: ReadonlySet<string> = new Set()`, `config = DEFAULT_CONFIG` | `Word[]` | Builds the next match's word bank. With no player or too little data, returns common words only. Output has no duplicates and is in play order, with targeted words in runs of at most `maxTargetedRun`. |
| `cleanKeystrokes` | `log: Keystroke[]`, `config = DEFAULT_CONFIG` | `CleanedSamples` | Filters one match's raw keystrokes into usable samples. Drops backspaces, retypes, word starts, spaces, errors that follow another error, and long pauses. |
| `updateStats` | `player: PlayerData`, `samples: CleanedSamples`, `config = DEFAULT_CONFIG` | `PlayerData` | Folds a match's samples into the player's per-bigram and per-key stats. Returns a new object. `netWpm` and `netAccuracy` are left unchanged. |
| `buildWordBank` | Same as `getWordBank` | `BuiltWordBank` | The same bank plus how it was built: `targeted` and `natural` words, `mode`, `netWpm`, and `focusedBigrams`. |
| `buildSharedWordBank` | `words: Word[]` (sorted by rank), `count: number`, `players: (PlayerData \| null)[]`, `recentWords: ReadonlySet<string> = new Set()`, `config = DEFAULT_CONFIG` | `SharedWordBank` | One bank for a versus match that targets the bigrams the players miss most on average (see [Shared bank](#shared-bank-for-versus-matches)). Returns `words` in play order, plus `targeted` and `natural`. Pass `null` for a Guest. |
| `getFeedback` | `player: PlayerData`, `config = DEFAULT_CONFIG` | `PlayerFeedback` | Weakest 5 bigrams, average latency per bigram class, and accuracy per hand. Empty lists until enough data exists. |

### Mode

| Method | Parameters | Returns | Description |
|---|---|---|---|
| `computeBaselines` | `player: PlayerData`, `config = DEFAULT_CONFIG` | `Baselines \| null` | Typical latency and error rate for each bigram class. `null` means not enough data yet. Needed for `pickMode`. |
| `pickMode` | `player: PlayerData \| null`, `baselines: Baselines \| null`, `config = DEFAULT_CONFIG` | `Mode` | `'beginner'` if `netWpm < beginnerWpm`, `'cold_start'` if there are no baselines, otherwise `'speed'`. Use it to suggest beginner mode or show "still learning your typing". |

### Utilities

| Export | Description |
|---|---|
| `words` | A bundled copy of the word list from `db/words/words.csv`, sorted by rank. For local development and the test page only. Game code should load the list from Supabase. |
| `classifyBigram(bigram)` | Returns the bigram's class (see [Bigram classes](#bigram-classes)), or `null` for non-letters. |
| `BACKSPACE` | `'Backspace'`. The `typed` value for a backspace press. |
| `DEFAULT_CONFIG` | Default tuning values (see [Config](#config)). |

## Keystroke contract

`cleanKeystrokes` trusts the log. **A malformed log produces wrong stats without any error**, so follow these rules exactly.

```ts
interface Keystroke {
  expected: string    // the character the player should type at this position
  typed: string       // the key actually pressed: KeyboardEvent.key, or BACKSPACE
  latencyMs: number   // ms since the previous keystroke
  wordIndex: number   // index of the word in the bank
  charIndex: number   // index of the character in that word
}
```

- **One entry per keypress**, in order, including wrong keys and backspaces.
- **Spaces are keystrokes too.** The space after a word has `expected: ' '` and `charIndex = word.length`.
- **Backspace:** `typed: BACKSPACE`. `expected` and `charIndex` refer to the position being erased.
- **Retyping after a backspace:** use the **same** `wordIndex`/`charIndex` as the original attempt. The engine relies on this to recognize corrections.
- **`latencyMs`** is the time since the previous keypress of any kind, measured with `performance.now()` rather than `Date.now()`.
- **Lowercase.** The word list is lowercase a–z. Normalize `typed` before comparing if you allow caps lock or shift.

Example: typing `the` with one mistake on `h`:

```ts
{ expected: 't', typed: 't',         latencyMs: 420, wordIndex: 0, charIndex: 0 }
{ expected: 'h', typed: 'j',         latencyMs: 160, wordIndex: 0, charIndex: 1 }  // error
{ expected: 'h', typed: 'Backspace', latencyMs: 210, wordIndex: 0, charIndex: 1 }
{ expected: 'h', typed: 'h',         latencyMs: 240, wordIndex: 0, charIndex: 1 }  // retype: same position
{ expected: 'e', typed: 'e',         latencyMs: 150, wordIndex: 0, charIndex: 2 }
{ expected: ' ', typed: ' ',         latencyMs: 140, wordIndex: 0, charIndex: 3 }
```

## Data types

### PlayerData

```ts
interface PlayerData {
  userId: string                           // Supabase auth user id (uuid)
  netWpm: number                           // all-time average (last match if signed out); engine reads it for mode
  netAccuracy: number                      // all-time average (last match if signed out); engine does not read it
  bigramStats: Record<string, BigramStats> // owned by the engine, e.g. { th: {...} }
  keyStats: Record<string, ItemStats>      // owned by the engine, e.g. { e: {...} }
}

interface ItemStats {
  ewmaLatency: number      // smoothed latency in ms
  latencySamples: number
  ewmaErrorRate: number    // smoothed error rate, 0–1
  errorSamples: number
}

interface BigramStats extends ItemStats {
  pending?: { latencies: number[], attempts: number }  // samples since the last review grade
  schedule?: {                                         // set by the first grade (see Review schedule)
    box: number                     // 0–4
    dueIn: number                   // recorded matches until due; 0 = due now
    lastPromotedDay: string | null  // player's local date (YYYY-MM-DD) of the last move up a box
  }
}
```

Stats saved before the review schedule existed have no `pending` or `schedule`. They work as-is: each bigram joins the schedule at its next full batch.

Treat `bigramStats` and `keyStats` as opaque. Only `updateStats` should write them. Store them as-is (e.g. a `jsonb` column).

#### New player

```ts
const player: PlayerData = { userId, netWpm: 0, netAccuracy: 0, bigramStats: {}, keyStats: {} }
```

### Word

One row of the `words` table (`db/words/schema.sql`), with camelCase field names.

| Field | Database column | Description |
|---|---|---|
| `rank` | `rank` | Frequency rank, 1 = most common |
| `word`, `length` | `word`, `length` | The word |
| `letters`, `letterMask` | `letters`, `letter_mask` | Unique letters, as text and as a 26-bit mask |
| `hand` | `hand` | `left`, `right` or `both` |
| `bigrams` | `bigrams` | Every bigram in order, e.g. `the` → `['th', 'he']` |
| `alternationCount`, `rollCount`, `rowJumpCount`, `sameFingerCount`, `repeatCount` | `alternation_count`, `roll_count`, `row_jump_count`, `same_finger_count`, `repeat_count` | Number of bigrams of each class |

### PlayerFeedback

```ts
interface PlayerFeedback {
  weakestBigrams: { bigram: string, weakness: number }[]                       // up to 5, highest first
  classSummary: { cls: BigramClass, latencyMs: number, vsAlternationMs: number }[]
  handSummary: { left: number | null, right: number | null }                   // accuracy 0–1
}
```

`weakness` is relative: 0 means typical for that kind of bigram, and 1.0 means roughly twice as slow as typical or clearly error-prone. Compare weaknesses with each other, not with a fixed threshold.

## How a bank is built

In speed mode:

1. Each bigram's **weakness** is how much slower or more error-prone it is than other bigrams of the **same class**. Same-finger bigrams are compared only with same-finger bigrams, so bigrams that are naturally slow aren't flagged forever.
2. Weakness is scaled by confidence, so bigrams with few samples count less.
3. Each bigram's **target weight** (`targetWeight`) comes from the [review schedule](#review-schedule): a due bigram that's struggling weighs `dueFloor` + its weakness, a due bigram that's passing weighs just `dueFloor`, and a bigram that isn't due weighs 0. A bigram that hasn't been graded yet weighs its weakness only if its saved stats already fail the review lines. Each word's **score** is the average target weight of its bigrams.
4. **60%** of the bank (`targetedRatio`) is drawn from words of length ≥ 3, picked at random with higher-scoring words more likely. Words not in `recentWords` are picked first; if too few are left, the rest come from `recentWords`.
5. The rest is drawn uniformly from the **3,000** most common words (`frequencyPool`).
6. The bank is put in play order: the common words, shuffled, divide the shuffled targeted words into runs of at most **2** (`maxTargetedRun`), placed at random. Players get the same amount of practice without a long stretch of hard words. If there are too few common words for that (a very high `targetedRatio`), runs are as short as the counts allow.

In cold start and beginner mode, the whole bank comes from step 5.

### Shared bank for versus matches

`buildSharedWordBank` builds one bank for every player in a match (P49). It follows the same steps, except that a bigram's target weight in step 3 is the **mean** of the players' target weights:

- Each player's weight is measured against their own class baselines, so a fast player and a slow player average fairly.
- A bigram that both players miss gets about twice the pull of one that only one player misses.
- A player who would get common words only in a solo bank adds 0. That covers a Guest (passed as `null`, since the server can't read their stats from the browser), a new Member, cold start and beginner mode. The bank then targets only the other player's weak bigrams.
- If no player adds weight, the whole bank comes from step 5.

The engine doesn't record a versus match. Whether Quick Match keystrokes should feed `updateStats` hasn't been decided.

### Review schedule

Each bigram moves between five boxes, like flash cards. The box sets how often it's due for the targeted share of the bank:

| Box | Due every | Meaning |
|---|---|---|
| 0 | match | Failing: practised every match |
| 1 | 2 matches | Struggling |
| 2 | 4 matches | Neutral: where a bigram's first grade starts from |
| 3 | 8 matches | Passing |
| 4 | 16 matches | Strong: reviewed only now and then |

`updateStats` runs once per recorded match and:

1. Counts every scheduled bigram one match closer to due.
2. Adds the match's samples to each bigram's pending batch. Latencies come only from correctly typed bigrams.
3. Grades every bigram whose batch has `gradeSamples` (5) attempts, then empties the batch:
   - **Pass:** the batch's median latency is at most `passRatio` (1.10) × the class latency, **and** the smoothed error rate is at most the class rate + `passErrorGap` (5 points). Moves up one box, at most once per bigram per local day.
   - **Fail:** the median latency is at least `failRatio` (1.25) × the class latency, **or** the smoothed error rate is more than the class rate + `failErrorGap` (10 points). Moves down one box.
   - **Otherwise:** stays in its box.
4. Sets the graded bigram's next due date from its new box.

Grading needs class baselines, so nothing is graded during cold start. The **smoothed error rate** is the bigram's running error rate pulled toward its class rate by `kConf` (10) samples. Errors use the running rate rather than the batch, because one typo in a 5-attempt batch would read as a 20% error rate.

### Why these values

Chosen 2026-12-01 for P50, from real play data and the simulation in `simulate.ts`.

- **Pass 1.10× / fail 1.25× class latency.** In `word_engine.player_data` (24 players, 838 bigrams with 10+ samples), bigram latency relative to its class was 0.90× at the 25th percentile, 1.00× at the median, 1.11× at the 75th and 1.27× at the 90th. So 74% of bigrams pass and about 12% fail. A pass line at 1.00× would leave half of all normal bigrams stuck between the lines.
- **Pass +5 / fail +10 error points.** The same data had error rates 4 points above class at the 75th percentile and 8 points at the 90th; 7% were more than 10 points above.
- **5 attempts per grade.** In `users.match_bigram_statistics`, a bigram is typed once in a typical match, and 2 times (90th percentile 8) per player-day. Five attempts give a usable median without waiting weeks.
- **One promotion per day.** Half of player-days are a single match (90th percentile about 7). The cap keeps one long session from marking a bigram strong.
- **Start from box 2, weakness only in boxes 0–1, `dueFloor` 0.02.** In simulation, starting new bigrams in box 1 and weighing every due bigram by its weakness gave the real weak pairs only 16% of the targeting weight: passing bigrams due for review and bigrams with a stray typo took the rest. With these settings, a simulated typist (slow on `ou`, error-prone on `br`, `ce` slow but improving) saw 10.6 weak-pair words in the first 30 of each bank by matches 16–30, against 4.1 before the review schedule and 2.4 with no targeting. `ce` rose to 5.9 per bank while it was slow, then fell to 1.6 once it reached normal speed.

### Bigram classes

| Class | Meaning | Example |
|---|---|---|
| `alternation` | Switches hands | `th` |
| `roll` | Same hand, different fingers | `er` |
| `row_jump` | Same hand, top row ↔ bottom row | `ex` |
| `same_finger` | Same finger, different keys | `ed` |
| `repeat` | Same key twice | `ll` |

## Config

Every function takes an optional `config`. Pass the **same** config to every call.

| Field | Default | Effect |
|---|---|---|
| `bankSize` | 200 | Words per match. Time Attack shows the bank in order, so no word repeats in a match; 200 covers a 60-second match at 200 WPM. **Not read by the engine.** Pass it as `count` to `getWordBank`. |
| `targetedRatio` | 0.6 | Share of the bank chosen by weakness |
| `beginnerWpm` | 25 | Below this `netWpm`, the mode is `beginner` |
| `ewmaWindow` | 50 | How many recent samples the stats remember |
| `minSamples` | 10 | Samples a bigram needs before it counts toward class baselines |
| `minClassBigrams` | 5 | Qualifying bigrams a class needs, else it uses the overall baseline |
| `kErr` | 5 | Weight of errors relative to slowness |
| `kConf` | 10 | Higher = needs more samples before trusting a bigram |
| `latencyCapMs` | 1500 | Keystrokes slower than this are treated as pauses and ignored |
| `latencyCapMult` | 3 | ...or slower than 3× the player's median latency |
| `minWordLength` | 3 | Shortest word allowed in the targeted share |
| `frequencyPool` | 3000 | Size of the common-word pool |
| `gradeSamples` | 5 | Attempts on a bigram before its next review grade |
| `passRatio` | 1.1 | Batch median latency at or below this × class latency (with errors in line) passes |
| `failRatio` | 1.25 | Batch median latency at or above this × class latency fails |
| `passErrorGap` | 0.05 | Passing needs a smoothed error rate at most this far above the class rate |
| `failErrorGap` | 0.1 | A smoothed error rate more than this far above the class rate fails |
| `boxIntervals` | 1, 2, 4, 8, 16 | Recorded matches between reviews, by box |
| `dueFloor` | 0.02 | Target weight of a due bigram that's passing, so it still gets reviewed |
| `maxTargetedRun` | 2 | Most targeted words in a row before a common word breaks them up |

These are starting values. Tune them on the test page.

## Word list

- **Source:** [first20hours/google-10000-english](https://github.com/first20hours/google-10000-english) (no-swears list), filtered to dictionary words. Abbreviations, brands and single letters other than `a` and `i` are removed.
- **Regenerate:** `node scripts/build-words.mjs` writes `db/words/words.csv`.
- **Import into Supabase:** run `db/words/schema.sql` in the SQL editor, then import `db/words/words.csv` into the `words` table from the Table Editor.
- **Production source:** the Supabase `words` table (see [Loading the word list](#loading-the-word-list)).
- **Bundled copy:** the exported `words` is the CSV bundled into the app (about 640 KB raw), for local development and the test page. Once game code loads from Supabase, nothing outside the test page should import it.
- Proper nouns (`texas`, `monday`) are included and stored lowercase.

## Test page

`pnpm dev`, then open `http://localhost:5173/banktest.html`.

A simulated typist with configurable slow and error-prone bigrams plays matches through the real engine. The page shows the bank adapting, with weak bigrams highlighted. `vite.config.ts` also ships it with every build, so it's at `/banktest.html` on Vercel previews and production too. The simulator (`simulate.ts`) isn't exported from the engine.

To watch the [review schedule](#review-schedule):

- **Words typed per match** (default 40): only the start of each 200-word bank feeds the stats, like a real 30–60 second match.
- **Matches per day** (default 3): spreads a run over simulated days, so the once-per-day promotion limit behaves as it would for a real player.
- **Slow bigrams improve (ms per match)**: each slow bigram loses this much extra latency per match played. Set it to 10 to watch slow bigrams climb boxes and show up less.
- **Improving bigrams**: limits that improvement to the listed slow bigrams (blank = all of them), so you can compare one that improves with one that doesn't.
- **Improvement demo**: resets the player and plays 60 matches in which the first slow bigram gets 10 ms faster every match and the rest stay slow.
- The **Bigram trends** charts plot, per watched bigram, how many of the typed words contain it each match (5-match average) and its speed vs its class, with the pass and fail lines. In the demo the improving bigram rises while it's slow, then falls away once it crosses the pass line; a bigram that stays slow keeps showing up. Each chart has a data table.
- **Review schedule** settings: the grading lines, `dueFloor` and the box intervals.
- The **Review schedule** section shows how many bigrams are in each box, each watched bigram's box after every match, and a table of the watched bigrams and every bigram in box 0 or 1 (box, due countdown, pending attempts, latency vs class, error rate, target weight).

## Console command

In the running app, open Time Attack and run `focusedBigrams()` in the browser console. It shows which bigrams and words the engine targeted in the most recently loaded bank, and why nothing was targeted if so. During cold start, it lists the bigrams closest to `minSamples`. It's in every build, including previews and production, and only shows the player's own stats.

## Known limitations

- QWERTY only. Bigram classes are hard-coded to that layout.
- Beginner mode is detected but not implemented.
- Word transitions (space bigrams) aren't tracked.
- Stats from a single match are noisy. Expect 50+ matches before targeting is reliable.
- A rare bigram is typed so seldom that it can take many matches to collect its first 5 attempts and join the review schedule.
- Review boxes count completed matches, so a player who plays rarely sees a box-4 bigram rarely in calendar time too.
- Randomness uses `Math.random`, so banks can't be reproduced from a seed.
