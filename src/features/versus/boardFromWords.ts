import { createBoard, type Board } from '../typing/models/Board'

/**
 * Builds a typing board from an exact word list, for example the one the server
 * sends in `match_found`. Both players call this with the same list, so both see
 * the same words in the same order.
 *
 * It uses the same layout as the Time Attack board (real words at even indexes,
 * single spaces between them), so the Time Attack WordsDisplay works unchanged.
 */
export function boardFromWords(words: string[]): Board {
  return createBoard(words)
}
