const round = (v: number) => Math.round(v * 10) / 10

/**
 * An SVG path through `points` (sorted by x) as smooth curves that never overshoot:
 * between two points the curve stays within their y values (monotone cubic, as in
 * d3's curveMonotoneX), so a line of counts never dips below 0.
 */
export function smoothPath(points: { x: number, y: number }[]): string {
  if (points.length === 0) return ''
  const start = `M${round(points[0].x)},${round(points[0].y)}`
  if (points.length === 1) return start

  const slopes = points.slice(1).map((p, i) => (p.y - points[i].y) / (p.x - points[i].x))
  // Tangent at each point: 0 at peaks and valleys, otherwise capped so curves don't overshoot.
  const tangents = points.map((p, i) => {
    if (i === 0) return slopes[0]
    if (i === points.length - 1) return slopes[i - 1]
    const [s0, s1] = [slopes[i - 1], slopes[i]]
    const h0 = p.x - points[i - 1].x
    const h1 = points[i + 1].x - p.x
    const blend = (s0 * h1 + s1 * h0) / (h0 + h1)
    return (Math.sign(s0) + Math.sign(s1)) * Math.min(Math.abs(s0), Math.abs(s1), 0.5 * Math.abs(blend)) || 0
  })

  let d = start
  for (let i = 1; i < points.length; i++) {
    const [a, b] = [points[i - 1], points[i]]
    const third = (b.x - a.x) / 3
    d += ` C${round(a.x + third)},${round(a.y + tangents[i - 1] * third)} ${round(b.x - third)},${round(b.y - tangents[i] * third)} ${round(b.x)},${round(b.y)}`
  }
  return d
}
