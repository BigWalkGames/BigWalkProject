export function formatPercent(fraction: number): string {
  return `${Math.round(fraction * 100)}%`
}

/** An accuracy change (accuracy minus usual, 0 to 1) as signed points: "+24%", "-8%" or "±0%". */
export function formatChange(change: number): string {
  const points = Math.round(change * 100)
  return points === 0 ? '±0%' : `${points > 0 ? '+' : '-'}${Math.abs(points)}%`
}

/** Makes the space key visible in tables. */
export function displayKey(key: string): string {
  return key === ' ' ? '␣' : key
}
