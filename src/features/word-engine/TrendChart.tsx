import { useState, type CSSProperties, type PointerEvent } from 'react'

// Line chart for the bank test page: one line per series over simulated matches, with a
// legend, labels at the line ends, a crosshair tooltip and a data table.

// Categorical palette in fixed order (blue, orange, aqua, yellow, magenta, green, violet, red),
// validated against the page surface #ede7da. Three slots are under 3:1 contrast there, so
// every line also gets a text label at its end and the values are in the table.
// Series take colors in the order they're passed, so keep that order stable between runs.
const SERIES_COLORS = ['#2a78d6', '#eb6834', '#1baf7a', '#eda100', '#e87ba4', '#008300', '#6250d6', '#e34948']

export interface TrendSeries {
  name: string
  values: (number | null)[]   // one per x; null = no value at that match
  raw?: (number | null)[]     // shown in the tooltip and table beside the plotted value
}

export interface TrendChartProps {
  title: string
  xs: number[]                // match numbers
  series: TrendSeries[]       // at most 8: one per palette color
  format: (v: number) => string
  yMin?: number
  yMax?: number
  refLines?: { y: number, label: string }[]
  rawLabel?: string           // what `raw` is, for the tooltip and table
}

const WIDTH = 760
const HEIGHT = 240
const PAD = { left: 44, right: 64, top: 12, bottom: 30 }
const INK = 'var(--color-ink)'
const MUTED = 'rgba(28, 20, 16, 0.6)'
const GRID = 'rgba(28, 20, 16, 0.14)'
const SURFACE = '#ede7da'

function niceTicks(min: number, max: number, count = 4): number[] {
  const span = max - min || 1
  const step = Math.pow(10, Math.floor(Math.log10(span / count)))
  const nice = [1, 2, 2.5, 5, 10].map((m) => m * step).find((s) => span / s <= count) ?? step * 10
  const ticks: number[] = []
  for (let v = Math.ceil(min / nice) * nice; v <= max + 1e-9; v += nice) ticks.push(Number(v.toFixed(6)))
  return ticks
}

// Splits a series into runs of consecutive non-null points, so gaps break the line.
function segments(values: (number | null)[]): { i: number, v: number }[][] {
  const runs: { i: number, v: number }[][] = []
  let current: { i: number, v: number }[] = []
  values.forEach((v, i) => {
    if (v === null) {
      if (current.length) runs.push(current)
      current = []
    } else {
      current.push({ i, v })
    }
  })
  if (current.length) runs.push(current)
  return runs
}

const lineKey = (color: string): CSSProperties => ({
  display: 'inline-block', width: 14, height: 2, background: color, borderRadius: 1, verticalAlign: 'middle', marginRight: 6,
})

export function TrendChart({ title, xs, series: input, format, yMin, yMax, refLines = [], rawLabel }: TrendChartProps) {
  const [hover, setHover] = useState<number | null>(null)
  if (xs.length === 0) return null
  const series = input.slice(0, SERIES_COLORS.length).map((s, i) => ({ ...s, color: SERIES_COLORS[i] }))

  const all = series.flatMap((s) => s.values.filter((v): v is number => v !== null))
  const lo = Math.min(yMin ?? Infinity, ...all, ...refLines.map((r) => r.y))
  const hi = Math.max(yMax ?? -Infinity, ...all, ...refLines.map((r) => r.y))
  const ticks = niceTicks(lo, hi)
  const y0 = Math.min(lo, ticks[0])
  const y1 = Math.max(hi, ticks[ticks.length - 1])

  const plotW = WIDTH - PAD.left - PAD.right
  const plotH = HEIGHT - PAD.top - PAD.bottom
  const x = (i: number) => PAD.left + (xs.length === 1 ? plotW / 2 : (i / (xs.length - 1)) * plotW)
  const y = (v: number) => PAD.top + plotH - ((v - y0) / (y1 - y0 || 1)) * plotH
  const xTicks = niceTicks(xs[0], xs[xs.length - 1], 6).filter((t) => Number.isInteger(t))

  function onPointerMove(e: PointerEvent<SVGRectElement>) {
    const box = e.currentTarget.ownerSVGElement!.getBoundingClientRect()
    const px = ((e.clientX - box.left) / box.width) * WIDTH
    const i = Math.round(((px - PAD.left) / plotW) * (xs.length - 1))
    setHover(Math.min(xs.length - 1, Math.max(0, i)))
  }

  // Labels at line ends, nudged apart when two ends land within 14px.
  const ends = series
    .map((s) => {
      const last = [...s.values.keys()].reverse().find((i) => s.values[i] !== null)
      return last === undefined ? null : { s, i: last, ly: y(s.values[last]!) }
    })
    .filter((e): e is { s: TrendSeries & { color: string }, i: number, ly: number } => e !== null)
    .sort((a, b) => a.ly - b.ly)
  ends.forEach((e, k) => {
    if (k > 0 && e.ly - ends[k - 1].ly < 14) e.ly = ends[k - 1].ly + 14
  })

  return (
    <figure style={{ margin: 0, maxWidth: 900 }}>
      <figcaption style={{ fontSize: 17, color: INK, marginBottom: 4 }}>{title}</figcaption>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 16, fontFamily: 'var(--mono)', fontSize: 14, color: INK }}>
        {series.map((s) => <span key={s.name}><span style={lineKey(s.color)} />{s.name}</span>)}
      </div>
      <div style={{ position: 'relative' }}>
        <svg viewBox={`0 0 ${WIDTH} ${HEIGHT}`} style={{ width: '100%', height: 'auto', display: 'block' }} role="img" aria-label={title}>
          {ticks.map((t) => (
            <g key={t}>
              <line x1={PAD.left} x2={WIDTH - PAD.right} y1={y(t)} y2={y(t)} stroke={GRID} strokeWidth={1} />
              <text x={PAD.left - 6} y={y(t) + 4} textAnchor="end" fontSize={12} fill={MUTED}>{format(t)}</text>
            </g>
          ))}
          {refLines.map((r) => (
            <g key={r.label}>
              <line x1={PAD.left} x2={WIDTH - PAD.right} y1={y(r.y)} y2={y(r.y)} stroke={MUTED} strokeWidth={1} />
              <text x={WIDTH - PAD.right - 4} y={y(r.y) - 4} textAnchor="end" fontSize={12} fill={MUTED}>{r.label}</text>
            </g>
          ))}
          {xTicks.map((t) => (
            <text key={t} x={x(xs.indexOf(t) >= 0 ? xs.indexOf(t) : t - xs[0])} y={HEIGHT - 10} textAnchor="middle" fontSize={12} fill={MUTED}>{t}</text>
          ))}
          {series.map((s) => segments(s.values).map((run, k) => (
            <path
              key={`${s.name}-${k}`}
              d={run.map((p, j) => `${j ? 'L' : 'M'}${x(p.i).toFixed(1)},${y(p.v).toFixed(1)}`).join('')}
              fill="none" stroke={s.color} strokeWidth={2} strokeLinejoin="round" strokeLinecap="round"
            />
          )))}
          {ends.map((e) => (
            <g key={e.s.name}>
              <circle cx={x(e.i)} cy={y(e.s.values[e.i]!)} r={4} fill={e.s.color} stroke={SURFACE} strokeWidth={2} />
              <text x={x(e.i) + 8} y={e.ly + 4} fontSize={13} fill={INK} fontFamily="var(--mono)">{e.s.name}</text>
            </g>
          ))}
          {hover !== null && (
            <g>
              <line x1={x(hover)} x2={x(hover)} y1={PAD.top} y2={PAD.top + plotH} stroke={MUTED} strokeWidth={1} />
              {series.map((s) => s.values[hover] !== null && (
                <circle key={s.name} cx={x(hover)} cy={y(s.values[hover]!)} r={4} fill={s.color} stroke={SURFACE} strokeWidth={2} />
              ))}
            </g>
          )}
          <rect
            x={PAD.left} y={PAD.top} width={plotW} height={plotH} fill="transparent"
            onPointerMove={onPointerMove} onPointerLeave={() => setHover(null)}
          />
        </svg>
        {hover !== null && (
          <div
            style={{
              position: 'absolute', top: 8, pointerEvents: 'none',
              ...(x(hover) > WIDTH / 2 ? { right: `${((WIDTH - x(hover)) / WIDTH) * 100 + 2}%` } : { left: `${(x(hover) / WIDTH) * 100 + 2}%` }),
              background: 'var(--color-light)', border: `1px solid ${GRID}`, borderRadius: 6, padding: '6px 10px',
              fontFamily: 'var(--mono)', fontSize: 13, color: INK, whiteSpace: 'nowrap',
            }}
          >
            <div style={{ color: MUTED }}>Match {xs[hover]}</div>
            {series.map((s) => (
              <div key={s.name}>
                <span style={lineKey(s.color)} />
                <strong>{s.values[hover] === null ? '—' : format(s.values[hover]!)}</strong> {s.name}
                {s.raw && s.raw[hover] !== null && rawLabel && <span style={{ color: MUTED }}> ({rawLabel} {format(s.raw[hover]!)})</span>}
              </div>
            ))}
          </div>
        )}
      </div>
      <details style={{ fontSize: 14 }}>
        <summary>Data table</summary>
        <table style={{ borderCollapse: 'collapse', fontFamily: 'var(--mono)' }}>
          <thead>
            <tr>
              <th style={{ padding: '2px 8px', textAlign: 'right' }}>match</th>
              {series.map((s) => <th key={s.name} style={{ padding: '2px 8px', textAlign: 'right' }}>{s.name}{s.raw && rawLabel ? ` (${rawLabel})` : ''}</th>)}
            </tr>
          </thead>
          <tbody>
            {xs.map((m, i) => (
              <tr key={m}>
                <td style={{ padding: '2px 8px', textAlign: 'right' }}>{m}</td>
                {series.map((s) => (
                  <td key={s.name} style={{ padding: '2px 8px', textAlign: 'right' }}>
                    {s.values[i] === null ? '—' : format(s.values[i]!)}
                    {s.raw && s.raw[i] !== null ? ` (${format(s.raw[i]!)})` : ''}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </details>
    </figure>
  )
}
