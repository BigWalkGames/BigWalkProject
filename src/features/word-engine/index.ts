// Public API of the word engine. Import from 'features/word-engine', not from its internal files.
export {
    BACKSPACE,
    DEFAULT_CONFIG,
    buildSharedWordBank,
    buildWordBank,
    classifyBigram,
    cleanKeystrokes,
    computeBaselines,
    getFeedback,
    getWordBank,
    pickMode,
    targetWeight,
    updateStats,
} from './engine'
export type {
    Baselines,
    BigramSchedule,
    BigramStats,
    BigramClass,
    BuiltWordBank,
    CleanedSamples,
    FocusedBigram,
    ItemStats,
    Keystroke,
    Mode,
    PendingBatch,
    PlayerData,
    PlayerFeedback,
    SharedWordBank,
    WordEngineConfig,
} from './engine'
export { words } from './words'
export type { Word } from './words'
