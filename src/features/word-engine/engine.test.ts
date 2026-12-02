import { beforeEach, describe, expect, it } from 'vitest'
import {
    BACKSPACE,
    DEFAULT_CONFIG,
    buildSharedWordBank,
    buildWordBank,
    cleanKeystrokes,
    classifyBigram,
    computeBaselines,
    getWordBank,
    targetWeight,
    updateStats,
    words,
    type BigramStats,
    type CleanedSamples,
    type Keystroke,
    type PlayerData,
} from '.'
import {
    WEAK_BIGRAM,
    hasWeakBigram,
    isCommonWord,
    itemStats,
    savedBigramStats,
    seedRandom,
} from '../../tests/wordEngineFixtures'

const TARGETED_COUNT = 18 // 60% of 30

function player(overrides: Partial<PlayerData> = {}): PlayerData {
    return { userId: 'member', netWpm: 70, netAccuracy: 0.9, bigramStats: {}, keyStats: {}, ...overrides }
}

const weakCount = (bank: { word: string }[]) => bank.filter((w) => hasWeakBigram(w.word)).length

beforeEach(() => seedRandom(1))

describe('getWordBank with saved data', () => {
    it('fills the targeted share with words containing a slow bigram', () => {
        const saved = player({ bigramStats: savedBigramStats({ [WEAK_BIGRAM]: { ewmaLatency: 300 } }) })
        expect(weakCount(getWordBank(words, 30, saved))).toBeGreaterThanOrEqual(TARGETED_COUNT)
    })

    it('fills the targeted share with words containing an error-prone bigram', () => {
        const saved = player({ bigramStats: savedBigramStats({ [WEAK_BIGRAM]: { ewmaErrorRate: 0.3 } }) })
        expect(weakCount(getWordBank(words, 30, saved))).toBeGreaterThanOrEqual(TARGETED_COUNT)
    })

    it('picks targeted words that were not used recently first', () => {
        const saved = player({ bigramStats: savedBigramStats({ [WEAK_BIGRAM]: { ewmaLatency: 300 } }) })
        const weakWords = words.filter((w) => hasWeakBigram(w.word)).map((w) => w.word)
        const recent = new Set(weakWords.slice(0, weakWords.length - TARGETED_COUNT))
        const { targeted } = buildWordBank(words, 30, saved, recent)
        expect(targeted).toHaveLength(TARGETED_COUNT)
        expect(targeted.filter((w) => recent.has(w.word))).toEqual([])
    })

    it('tops up the targeted share from recent words when too few others are left', () => {
        const saved = player({ bigramStats: savedBigramStats({ [WEAK_BIGRAM]: { ewmaLatency: 300 } }) })
        const recent = new Set(words.filter((w) => hasWeakBigram(w.word)).map((w) => w.word))
        const { targeted } = buildWordBank(words, 30, saved, recent)
        expect(targeted).toHaveLength(TARGETED_COUNT)
        expect(targeted.every((w) => hasWeakBigram(w.word))).toBe(true)
    })

    it("doesn't flag a class of bigrams that is slow for everyone", () => {
        const slowClass = Object.fromEntries(
            Object.keys(savedBigramStats())
                .filter((bigram) => classifyBigram(bigram) === 'same_finger')
                .map((bigram) => [bigram, { ewmaLatency: 300 }]),
        )
        const saved = player({ bigramStats: savedBigramStats(slowClass) })
        expect(getWordBank(words, 30, saved).every((w) => isCommonWord(w.word))).toBe(true)
    })

    it('returns the requested count with no duplicates', () => {
        const saved = player({ bigramStats: savedBigramStats({ [WEAK_BIGRAM]: { ewmaLatency: 300 } }) })
        const bank = getWordBank(words, 30, saved).map((w) => w.word)
        expect(bank).toHaveLength(30)
        expect(new Set(bank).size).toBe(30)
    })
})

describe('getWordBank without usable saved data', () => {
    const expectCommonWordsOnly = (bank: { word: string }[]) => {
        expect(bank).toHaveLength(30)
        expect(bank.every((w) => isCommonWord(w.word))).toBe(true)
    }

    it('uses common words when there is no player', () => {
        expectCommonWordsOnly(getWordBank(words, 30, null))
    })

    it('uses common words for a member with no stats', () => {
        expectCommonWordsOnly(getWordBank(words, 30, player()))
    })

    it('uses common words until a bigram has enough samples', () => {
        const bigramStats = { [WEAK_BIGRAM]: itemStats({ ewmaLatency: 300, latencySamples: 9 }) }
        expectCommonWordsOnly(getWordBank(words, 30, player({ bigramStats })))
    })

    it('uses common words below the beginner speed, even with weak bigrams saved', () => {
        const saved = player({
            netWpm: 24,
            bigramStats: savedBigramStats({ [WEAK_BIGRAM]: { ewmaLatency: 300 } }),
        })
        expectCommonWordsOnly(getWordBank(words, 30, saved))
    })
})

describe('buildWordBank', () => {
    it('separates targeted words from common words and names the focused bigram', () => {
        const saved = player({ bigramStats: savedBigramStats({ [WEAK_BIGRAM]: { ewmaLatency: 300 } }) })

        const { words: bank, targeted, natural, mode, focusedBigrams } = buildWordBank(words, 30, saved)

        expect(mode).toBe('speed')
        expect(targeted).toHaveLength(TARGETED_COUNT)
        expect(natural).toHaveLength(30 - TARGETED_COUNT)
        expect(new Set(bank)).toEqual(new Set([...targeted, ...natural]))
        expect(targeted.every((w) => hasWeakBigram(w.word))).toBe(true)
        expect(focusedBigrams).toHaveLength(1)
        expect(focusedBigrams[0]).toMatchObject({ bigram: WEAK_BIGRAM, cls: 'alternation', latencyMs: 300, classLatencyMs: 100 })
        expect(focusedBigrams[0].words.sort()).toEqual(targeted.map((w) => w.word).sort())
    })

    it('lists focused bigrams weakest first', () => {
        const saved = player({
            bigramStats: savedBigramStats({
                [WEAK_BIGRAM]: { ewmaLatency: 150 },
                th: { ewmaLatency: 400 },
            }),
        })
        expect(buildWordBank(words, 30, saved).focusedBigrams[0].bigram).toBe('th')
    })

    it('focuses on nothing without saved data', () => {
        expect(buildWordBank(words, 30, player())).toMatchObject({ mode: 'cold_start', targeted: [], focusedBigrams: [] })
    })

    it.each([
        ['targeted', player({ bigramStats: savedBigramStats({ [WEAK_BIGRAM]: { ewmaLatency: 300 } }) })],
        ['common-only', null],
    ])('never repeats a word in a %s bank', (_name, saved) => {
        for (let seed = 1; seed <= 50; seed++) {
            seedRandom(seed)
            const bank = buildWordBank(words, 30, saved).words.map((w) => w.word)
            expect(bank).toHaveLength(30)
            expect(new Set(bank).size).toBe(bank.length)
        }
    })

    // Longest stretch of consecutive words from `targeted` in the bank's order.
    const longestTargetedRun = (bank: { word: string }[], targeted: { word: string }[]) => {
        const ids = new Set(targeted.map((w) => w.word))
        let longest = 0
        let run = 0
        for (const w of bank) {
            run = ids.has(w.word) ? run + 1 : 0
            longest = Math.max(longest, run)
        }
        return longest
    }

    it('never puts more than maxTargetedRun targeted words in a row', () => {
        const saved = player({ bigramStats: savedBigramStats({ [WEAK_BIGRAM]: { ewmaLatency: 300 } }) })
        for (let seed = 1; seed <= 50; seed++) {
            seedRandom(seed)
            const { words: bank, targeted } = buildWordBank(words, 200, saved)
            expect(targeted.length).toBeGreaterThan(0)
            expect(longestTargetedRun(bank, targeted)).toBeLessThanOrEqual(DEFAULT_CONFIG.maxTargetedRun)
        }
    })

    it('keeps runs as short as the counts allow when common words run short', () => {
        const saved = player({ bigramStats: savedBigramStats({ [WEAK_BIGRAM]: { ewmaLatency: 300 } }) })
        const config = { ...DEFAULT_CONFIG, targetedRatio: 0.9 }  // 27 targeted, 3 common: 4 gaps
        for (let seed = 1; seed <= 20; seed++) {
            seedRandom(seed)
            const { words: bank, targeted, natural } = buildWordBank(words, 30, saved, new Set(), config)
            expect(bank).toHaveLength(30)
            expect(new Set(bank)).toEqual(new Set([...targeted, ...natural]))
            expect(longestTargetedRun(bank, targeted)).toBeLessThanOrEqual(Math.ceil(targeted.length / (natural.length + 1)))
        }
    })

    it('gives getWordBank the same bank', () => {
        const saved = player({ bigramStats: savedBigramStats({ [WEAK_BIGRAM]: { ewmaLatency: 300 } }) })
        const restore = seedRandom(7)
        const built = buildWordBank(words, 30, saved).words
        restore()
        seedRandom(7)
        expect(getWordBank(words, 30, saved)).toEqual(built)
    })
})

describe('buildSharedWordBank', () => {
    // A second weak bigram whose words almost never contain WEAK_BIGRAM (1 of 169).
    const OTHER_BIGRAM = 'pl'
    const hasOther = (word: string) => word.includes(OTHER_BIGRAM)
    const slow = (...bigrams: string[]) =>
        savedBigramStats(Object.fromEntries(bigrams.map((b) => [b, { ewmaLatency: 300 }])))
    const countIn = (bank: { word: string }[], has: (word: string) => boolean) =>
        bank.filter((w) => has(w.word)).length

    it('targets both players weak bigrams when they differ', () => {
        const a = player({ userId: 'a', bigramStats: slow(WEAK_BIGRAM) })
        const b = player({ userId: 'b', bigramStats: slow(OTHER_BIGRAM) })
        const { targeted } = buildSharedWordBank(words, 100, [a, b])
        expect(targeted).toHaveLength(60)
        expect(targeted.every((w) => hasWeakBigram(w.word) || hasOther(w.word))).toBe(true)
        expect(countIn(targeted, hasWeakBigram)).toBeGreaterThanOrEqual(20)
        expect(countIn(targeted, hasOther)).toBeGreaterThanOrEqual(20)
    })

    it('favors a bigram both players miss over one only one player misses', () => {
        const a = player({ userId: 'a', bigramStats: slow(WEAK_BIGRAM, OTHER_BIGRAM) })
        const b = player({ userId: 'b', bigramStats: slow(WEAK_BIGRAM) })
        let shared = 0
        let single = 0
        for (let seed = 1; seed <= 20; seed++) {
            seedRandom(seed)
            const { targeted } = buildSharedWordBank(words, 100, [a, b])
            shared += countIn(targeted, hasWeakBigram)
            single += countIn(targeted, hasOther)
        }
        expect(single).toBeGreaterThan(0)
        expect(shared).toBeGreaterThan(single * 1.5)
    })

    it('gives the same targeting whichever order the players are in', () => {
        const a = player({ userId: 'a', bigramStats: slow(WEAK_BIGRAM) })
        const b = player({ userId: 'b', bigramStats: slow(OTHER_BIGRAM) })
        seedRandom(3)
        const ab = buildSharedWordBank(words, 30, [a, b]).words
        seedRandom(3)
        expect(buildSharedWordBank(words, 30, [b, a]).words).toEqual(ab)
    })

    it.each([
        ['a Guest (no player)', null],
        ['a new Member', player({ userId: 'new' })],
        ['a Member in cold start', player({ userId: 'cold', bigramStats: { [OTHER_BIGRAM]: itemStats({ ewmaLatency: 300, latencySamples: 9 }) } })],
        ['a beginner', player({ userId: 'slow', netWpm: 24, bigramStats: slow(OTHER_BIGRAM) })],
    ])("targets only the other player's weak bigrams when paired with %s", (_name, other) => {
        const member = player({ userId: 'member', bigramStats: slow(WEAK_BIGRAM) })
        const { targeted } = buildSharedWordBank(words, 30, [member, other])
        expect(targeted).toHaveLength(TARGETED_COUNT)
        expect(targeted.every((w) => hasWeakBigram(w.word))).toBe(true)
    })

    it.each([
        ['two Guests', [null, null]],
        ['two new Members', [player({ userId: 'a' }), player({ userId: 'b' })]],
        ['a Guest and a new Member', [null, player({ userId: 'b' })]],
        ['no players', []],
    ])('uses common words only for %s', (_name, players) => {
        const { words: bank, targeted } = buildSharedWordBank(words, 30, players)
        expect(targeted).toEqual([])
        expect(bank).toHaveLength(30)
        expect(bank.every((w) => isCommonWord(w.word))).toBe(true)
    })

    it('returns the requested count with no duplicates', () => {
        const a = player({ userId: 'a', bigramStats: slow(WEAK_BIGRAM) })
        const b = player({ userId: 'b', bigramStats: slow(OTHER_BIGRAM) })
        for (let seed = 1; seed <= 20; seed++) {
            seedRandom(seed)
            const { words: bank, targeted, natural } = buildSharedWordBank(words, 100, [a, b])
            expect(bank).toHaveLength(100)
            expect(new Set(bank.map((w) => w.word)).size).toBe(100)
            expect(new Set(bank)).toEqual(new Set([...targeted, ...natural]))
        }
    })

    it('picks targeted words that were not used recently first', () => {
        const a = player({ userId: 'a', bigramStats: slow(WEAK_BIGRAM) })
        const weakWords = words.filter((w) => hasWeakBigram(w.word)).map((w) => w.word)
        const recent = new Set(weakWords.slice(0, weakWords.length - TARGETED_COUNT))
        const { targeted } = buildSharedWordBank(words, 30, [a, null], recent)
        expect(targeted).toHaveLength(TARGETED_COUNT)
        expect(targeted.filter((w) => recent.has(w.word))).toEqual([])
    })
})

describe('cleanKeystrokes', () => {
    // The README's example: "the" with one mistake on "h".
    const log: Keystroke[] = [
        { expected: 't', typed: 't', latencyMs: 420, wordIndex: 0, charIndex: 0 },
        { expected: 'h', typed: 'j', latencyMs: 160, wordIndex: 0, charIndex: 1 },
        { expected: 'h', typed: BACKSPACE, latencyMs: 210, wordIndex: 0, charIndex: 1 },
        { expected: 'h', typed: 'h', latencyMs: 240, wordIndex: 0, charIndex: 1 },
        { expected: 'e', typed: 'e', latencyMs: 150, wordIndex: 0, charIndex: 2 },
        { expected: ' ', typed: ' ', latencyMs: 140, wordIndex: 0, charIndex: 3 },
    ]

    it('keeps the first attempt and drops backspaces, retypes and spaces', () => {
        expect(cleanKeystrokes(log)).toEqual({
            errors: [
                { bigram: 'th', key: 'h', error: true },
                { bigram: 'he', key: 'e', error: false },
            ],
            latencies: [{ bigram: 'he', latencyMs: 150 }],
        })
    })
})

describe('updateStats', () => {
    it('folds samples into new stats without changing the input', () => {
        const before = player({ bigramStats: { th: itemStats({ ewmaLatency: 100, latencySamples: 1, errorSamples: 1 }) } })
        const snapshot = structuredClone(before)

        const after = updateStats(before, {
            errors: [{ bigram: 'th', key: 'h', error: true }],
            latencies: [{ bigram: 'th', latencyMs: 200 }],
        })

        expect(before).toEqual(snapshot)
        expect(after.bigramStats.th).toEqual({
            ewmaLatency: 150, latencySamples: 2, ewmaErrorRate: 0.5, errorSamples: 2,
            pending: { latencies: [200], attempts: 1 },
        })
        expect(after.keyStats.h).toEqual({ ewmaLatency: 0, latencySamples: 0, ewmaErrorRate: 1, errorSamples: 1 })
    })
})

describe('bigram review schedule', () => {
    // Every common-pool bigram at 100 ms and 0 errors, so each class baseline is 100 ms / 0%.
    const BIGRAM = 'th'
    const DAY_1 = new Date(2026, 11, 1, 10)
    const DAY_1_LATER = new Date(2026, 11, 1, 20)
    const DAY_2 = new Date(2026, 11, 2, 10)
    const { boxIntervals, gradeSamples } = DEFAULT_CONFIG

    const scheduled = (box: number, dueIn = 0, lastPromotedDay: string | null = null): PlayerData =>
        player({ bigramStats: savedBigramStats({ [BIGRAM]: { schedule: { box, dueIn, lastPromotedDay } } as Partial<BigramStats> }) })

    // One batch for BIGRAM: correct samples at these latencies, plus `errors` missed attempts.
    function batch(latencies: number[], errors = 0): CleanedSamples {
        return {
            errors: Array.from({ length: latencies.length + errors }, (_, i) => ({ bigram: BIGRAM, key: BIGRAM[1], error: i < errors })),
            latencies: latencies.map((latencyMs) => ({ bigram: BIGRAM, latencyMs })),
        }
    }
    const fast = () => batch(Array(gradeSamples).fill(90))
    const slow = () => batch(Array(gradeSamples).fill(140))
    const middling = () => batch(Array(gradeSamples).fill(115))
    const schedule = (p: PlayerData) => p.bigramStats[BIGRAM].schedule

    it('waits for a full batch before grading', () => {
        const after = updateStats(player({ bigramStats: savedBigramStats() }), batch(Array(gradeSamples - 1).fill(140)), DEFAULT_CONFIG, DAY_1)
        expect(schedule(after)).toBeUndefined()
        expect(after.bigramStats[BIGRAM].pending?.attempts).toBe(gradeSamples - 1)
    })

    it('grades a first batch from the neutral box 2, so only a failed bigram starts out struggling', () => {
        const fresh = () => player({ bigramStats: savedBigramStats() })
        expect(schedule(updateStats(fresh(), fast(), DEFAULT_CONFIG, DAY_1))?.box).toBe(3)
        expect(schedule(updateStats(fresh(), middling(), DEFAULT_CONFIG, DAY_1))?.box).toBe(2)
        expect(schedule(updateStats(fresh(), slow(), DEFAULT_CONFIG, DAY_1))?.box).toBe(1)
    })

    it('moves a fast, clean batch up one box and spaces it out', () => {
        const after = updateStats(scheduled(2), fast(), DEFAULT_CONFIG, DAY_1)
        expect(schedule(after)).toEqual({ box: 3, dueIn: boxIntervals[3] - 1, lastPromotedDay: '2026-12-01' })
        expect(after.bigramStats[BIGRAM].pending).toEqual({ latencies: [], attempts: 0 })
    })

    it('moves a slow batch down one box and brings it back sooner', () => {
        expect(schedule(updateStats(scheduled(2), slow(), DEFAULT_CONFIG, DAY_1))).toMatchObject({ box: 1, dueIn: boxIntervals[1] - 1 })
    })

    it('fails a fast batch when the bigram is still error-prone overall', () => {
        const errorProne = player({
            bigramStats: savedBigramStats({ [BIGRAM]: { ewmaErrorRate: 0.3, schedule: { box: 2, dueIn: 0, lastPromotedDay: null } } as Partial<BigramStats> }),
        })
        expect(schedule(updateStats(errorProne, fast(), DEFAULT_CONFIG, DAY_1))?.box).toBe(1)
    })

    it('does not fail a bigram on one early typo', () => {
        const oneEarlyTypo = player({
            bigramStats: savedBigramStats({
                [BIGRAM]: { ewmaErrorRate: 1 / 3, errorSamples: 3, schedule: { box: 2, dueIn: 0, lastPromotedDay: null } } as Partial<BigramStats>,
            }),
        })
        // 1 error in 8 attempts: 12.5% raw, but too few attempts to call it error-prone.
        expect(schedule(updateStats(oneEarlyTypo, fast(), DEFAULT_CONFIG, DAY_1))?.box).toBe(2)
    })

    it('does not fail a bigram for one typo in a batch', () => {
        const oneTypo = batch(Array(gradeSamples - 1).fill(90), 1)
        expect(schedule(updateStats(scheduled(2), oneTypo, DEFAULT_CONFIG, DAY_1))?.box).toBe(3)
    })

    it('keeps the box for a batch between the pass and fail lines', () => {
        expect(schedule(updateStats(scheduled(2), middling(), DEFAULT_CONFIG, DAY_1))?.box).toBe(2)
    })

    it('never goes below box 0 or above the last box', () => {
        const top = boxIntervals.length - 1
        expect(schedule(updateStats(scheduled(0), slow(), DEFAULT_CONFIG, DAY_1))?.box).toBe(0)
        expect(schedule(updateStats(scheduled(top), fast(), DEFAULT_CONFIG, DAY_1))?.box).toBe(top)
    })

    it('promotes a bigram at most once per day', () => {
        const once = updateStats(scheduled(1), fast(), DEFAULT_CONFIG, DAY_1)
        const sameDay = updateStats(once, fast(), DEFAULT_CONFIG, DAY_1_LATER)
        const nextDay = updateStats(sameDay, fast(), DEFAULT_CONFIG, DAY_2)
        expect([schedule(once)?.box, schedule(sameDay)?.box, schedule(nextDay)?.box]).toEqual([2, 2, 3])
    })

    it('counts down to due by one for every recorded match', () => {
        let p = scheduled(3, 2)
        p = updateStats(p, { errors: [], latencies: [] }, DEFAULT_CONFIG, DAY_1)
        expect(schedule(p)?.dueIn).toBe(1)
        p = updateStats(p, { errors: [], latencies: [] }, DEFAULT_CONFIG, DAY_1)
        p = updateStats(p, { errors: [], latencies: [] }, DEFAULT_CONFIG, DAY_1)
        expect(schedule(p)?.dueIn).toBe(0)
    })

    it('targets due bigrams and leaves out ones that are not due yet', () => {
        const weak = (dueIn: number) => player({
            bigramStats: savedBigramStats({ [WEAK_BIGRAM]: { ewmaLatency: 300, schedule: { box: 0, dueIn, lastPromotedDay: null } } as Partial<BigramStats> }),
        })
        expect(buildWordBank(words, 30, weak(0)).targeted.length).toBeGreaterThan(0)
        expect(buildWordBank(words, 30, weak(1)).targeted).toEqual([])
    })

    it('targets a due bigram even when it is no longer weak, so it gets reviewed', () => {
        const strong = player({
            bigramStats: savedBigramStats({ [WEAK_BIGRAM]: { schedule: { box: 4, dueIn: 0, lastPromotedDay: null } } as Partial<BigramStats> }),
        })
        const { targeted } = buildWordBank(words, 30, strong)
        expect(targeted.length).toBeGreaterThan(0)
        expect(targeted.every((w) => hasWeakBigram(w.word))).toBe(true)
    })

    it('weighs a due bigram by its weakness only while it is struggling (box 0 or 1)', () => {
        const due = (box: number) => player({
            bigramStats: savedBigramStats({ [WEAK_BIGRAM]: { ewmaLatency: 300, schedule: { box, dueIn: 0, lastPromotedDay: null } } as Partial<BigramStats> }),
        })
        const weightIn = (box: number) => targetWeight(WEAK_BIGRAM, due(box), computeBaselines(due(box))!)
        expect(weightIn(1)).toBeGreaterThan(DEFAULT_CONFIG.dueFloor)
        expect(weightIn(2)).toBe(DEFAULT_CONFIG.dueFloor)
    })

    it('targets an ungraded bigram only if its saved stats already fail', () => {
        const ungraded = (ewmaLatency: number) => player({ bigramStats: savedBigramStats({ [WEAK_BIGRAM]: { ewmaLatency } }) })
        expect(buildWordBank(words, 30, ungraded(130)).targeted.length).toBeGreaterThan(0)
        expect(buildWordBank(words, 30, ungraded(115)).targeted).toEqual([])
    })
})
