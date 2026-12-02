// Shape of the heatmap's bigram arrows. Edit the numbers here; colors, dashes and
// stroke widths are in heatmap.css (.kb-arrows*), and the arrowhead triangle is the
// <marker> path in KeyboardHeatmap.tsx.

/** Sideways bow of a bigram typed at the match's average speed, as a fraction of its length. */
export const ARROW_BEND = 0.18
/** Straightest an arrow gets (the fastest bigrams). */
export const ARROW_BEND_MIN = 0.04
/** Roundest an arrow gets (the slowest bigrams). */
export const ARROW_BEND_MAX = 0.45
/** How far into the first key the arrow starts, as a fraction of the key's half-width. */
export const ARROW_START = 0.55
/** How far short of the second key's center the arrow stops, as a fraction of its half-width. */
export const ARROW_END = 0.7

/**
 * How much a bigram's arrow bows: ARROW_BEND scaled by how slow the bigram was this
 * match against the match's average bigram time, so faster bigrams get straighter
 * arrows and slower ones rounder, between ARROW_BEND_MIN and ARROW_BEND_MAX. Without
 * a time for the bigram (e.g. every attempt was missed), the base ARROW_BEND.
 */
export function arrowBend(latencyMs: number | undefined, averageMs: number | null): number {
  if (latencyMs === undefined || averageMs === null || averageMs <= 0) return ARROW_BEND
  return Math.min(ARROW_BEND_MAX, Math.max(ARROW_BEND_MIN, (ARROW_BEND * latencyMs) / averageMs))
}
