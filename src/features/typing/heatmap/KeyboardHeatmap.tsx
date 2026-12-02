import { useEffect, useId, useRef, useState, type CSSProperties } from 'react'
import type { KeyStats } from '../stats/types'
import type { KeyMarks } from './keyMarks'
import { KEYBOARD_ROWS, keyIdForCode, soundForKeyId } from './keyboardLayout'
import { ARROW_END, ARROW_START, arrowBend } from './arrowShape'
import { playSound } from '../../audio/sound'
import '../../skins/skinnedKey.css'
import './heatmap.css'

type Point = { x: number, y: number, r: number }
type ArrowKind = 'missed' | 'improved'

// Arrows are quadratic curves bowed to the left of their direction (so "th" and "ht"
// curve apart), more for slower bigrams: see arrowShape.ts for the numbers. The
// arrowhead is the triangle path in the <marker> below (a 10x10 box, drawn at 5x5 px
// per stroke width).

/**
 * Keyboard marked by this match's bigrams and misses. Each key gets at most one color:
 * - red: a letter on it was left wrong, or it's in a Missed bigram
 * - gold: its misses were all fixed
 * - green: it's in an Improved bigram
 * Keys typed cleanly get no color for now. Missed bigrams (e.g. "th") get a red arrow
 * from the first key to the second, Improved ones a green arrow; a bigram on one key
 * (e.g. "ll") gets no arrow. An arrow bows more the slower its bigram was this match
 * (`pairLatencyMs` against `averageLatencyMs`). Keys held down on the real keyboard
 * look pressed and play the typing game's sounds.
 */
export function KeyboardHeatmap({
  perKey,
  marks,
  missedPairs = [],
  improvedPairs = [],
  pairLatencyMs = {},
  averageLatencyMs = null,
}: {
  perKey: Record<string, KeyStats>
  marks: Record<string, KeyMarks>
  missedPairs?: string[]
  improvedPairs?: string[]
  pairLatencyMs?: Record<string, number>
  averageLatencyMs?: number | null
}) {
  const gridRef = useRef<HTMLDivElement>(null)
  const markerId = useId()
  const [centers, setCenters] = useState<Record<string, Point>>({})
  const [pressed, setPressed] = useState<ReadonlySet<string>>(new Set())

  // Keys held down on the real keyboard look pressed here too, and play the typing
  // game's sound once per press (not on key repeat). Everything lets go if the window
  // loses focus, so a key can't stay stuck down.
  useEffect(() => {
    function change(code: string, down: boolean) {
      const id = keyIdForCode(code)
      if (!id) return
      setPressed((prev) => {
        if (prev.has(id) === down) return prev
        const next = new Set(prev)
        if (down) next.add(id)
        else next.delete(id)
        return next
      })
    }
    const onDown = (e: KeyboardEvent) => {
      if (e.repeat) return
      const id = keyIdForCode(e.code)
      const sound = id ? soundForKeyId(id) : null
      if (sound) playSound(sound)
      change(e.code, true)
    }
    const onUp = (e: KeyboardEvent) => change(e.code, false)
    const releaseAll = () => setPressed(new Set())
    window.addEventListener('keydown', onDown)
    window.addEventListener('keyup', onUp)
    window.addEventListener('blur', releaseAll)
    return () => {
      window.removeEventListener('keydown', onDown)
      window.removeEventListener('keyup', onUp)
      window.removeEventListener('blur', releaseAll)
    }
  }, [])

  // Key centers, measured from the rendered grid so arrows line up at any key size.
  // ResizeObserver reports once on observe(), then on every resize.
  useEffect(() => {
    const grid = gridRef.current
    if (!grid) return
    const observer = new ResizeObserver(() => {
      const box = grid.getBoundingClientRect()
      const next: Record<string, Point> = {}
      grid.querySelectorAll<HTMLElement>('[data-char]').forEach((el) => {
        const r = el.getBoundingClientRect()
        next[el.dataset.char!] = {
          x: r.left - box.left + grid.scrollLeft + r.width / 2,
          y: r.top - box.top + grid.scrollTop + r.height / 2,
          r: Math.min(r.width, r.height) / 2,
        }
      })
      setCenters(next)
    })
    observer.observe(grid)
    return () => observer.disconnect()
  }, [])

  const missedKeys = new Set(missedPairs.join(''))
  const improvedKeys = new Set(improvedPairs.join(''))
  const keyState = (char: string): ArrowKind | 'fixed' | undefined => {
    const mark = marks[char]
    if ((mark && mark.left > 0) || missedKeys.has(char)) return 'missed'
    if (mark) return 'fixed'
    if (improvedKeys.has(char)) return 'improved'
    return undefined
  }

  const arrows: { pair: string, kind: ArrowKind }[] = [
    ...missedPairs.map((pair) => ({ pair, kind: 'missed' as const })),
    ...improvedPairs.map((pair) => ({ pair, kind: 'improved' as const })),
  ]
  const curves = arrows.flatMap(({ pair, kind }) => {
    const from = centers[pair[0]]
    const to = centers[pair[1]]
    if (!from || !to || pair[0] === pair[1]) return []
    const dx = to.x - from.x
    const dy = to.y - from.y
    const bend = arrowBend(pairLatencyMs[pair], averageLatencyMs)
    // Control point: off the midpoint, perpendicular to the line between the keys.
    const cx = (from.x + to.x) / 2 + dy * bend
    const cy = (from.y + to.y) / 2 - dx * bend
    // Start and end just inside each key's edge, pulled along the curve's own direction.
    const along = (p: Point, trim: number) => {
      const ex = cx - p.x
      const ey = cy - p.y
      const d = Math.hypot(ex, ey)
      return { x: p.x + (ex / d) * p.r * trim, y: p.y + (ey / d) * p.r * trim }
    }
    const a = along(from, ARROW_START)
    const b = along(to, ARROW_END)
    return [{ pair, kind, a, b, d: `M${a.x},${a.y} Q${cx},${cy} ${b.x},${b.y}` }]
  })

  return (
    <div ref={gridRef} className="kb" role="group" aria-label="Keyboard: keys missed this match">
      {KEYBOARD_ROWS.flat().map((spec) => {
        const mark = spec.char !== undefined ? marks[spec.char] : undefined
        const state = spec.char !== undefined ? keyState(spec.char) : undefined
        const className = [
          'kb-key',
          'skinned-key',
          spec.char === undefined && 'kb-key--blank',
          spec.char === ' ' && 'kb-key--space',
          state && `kb-key--${state}`,
          pressed.has(spec.id) && 'is-pressed',
        ]
          .filter(Boolean)
          .join(' ')

        return (
          <span
            key={spec.id}
            className={className}
            style={{ gridColumn: spec.span ? `span ${spec.span}` : undefined } as CSSProperties}
            data-char={spec.char}
            title={spec.char === undefined ? undefined : describe(spec.label, perKey[spec.char], mark)}
            aria-hidden={spec.char === undefined || undefined}
          >
            <span className="kb-key__label">{spec.label}</span>
          </span>
        )
      })}
      {curves.length > 0 && (
        <svg className="kb-arrows" aria-hidden="true">
          <defs>
            {(['missed', 'improved'] as const).map((kind) => (
              <marker key={kind} id={`${markerId}-${kind}`} viewBox="0 0 10 10" refX="7" refY="5" markerWidth="5" markerHeight="5" orient="auto-start-reverse" overflow="visible">
                <path d="M0,0 L10,5 L0,10 z" className={`kb-arrows__head--${kind}`} />
              </marker>
            ))}
            {/* Improved arrows fade from yellow at the first key to green at the second. */}
            {curves.filter((c) => c.kind === 'improved').map((c) => (
              <linearGradient key={c.pair} id={`${markerId}-fade-${c.pair}`} gradientUnits="userSpaceOnUse" x1={c.a.x} y1={c.a.y} x2={c.b.x} y2={c.b.y}>
                <stop offset="0" className="kb-arrows__stop--from" />
                <stop offset="1" className="kb-arrows__stop--to" />
              </linearGradient>
            ))}
          </defs>
          {curves.map((c) => (
            <g key={c.pair} className={`kb-arrows--${c.kind}`}>
              <path className="kb-arrows__halo" d={c.d} />
              <path
                className="kb-arrows__line"
                d={c.d}
                stroke={c.kind === 'improved' ? `url(#${markerId}-fade-${c.pair})` : undefined}
                markerEnd={`url(#${markerId}-${c.kind})`}
              />
            </g>
          ))}
        </svg>
      )}
    </div>
  )
}

function describe(label: string, stats: KeyStats | undefined, mark: KeyMarks | undefined): string {
  if (!stats) return `${label}: not typed`
  const typed = `${stats.correct} of ${stats.attempts} right`
  if (!mark) return `${label}: ${typed}`
  return `${label}: ${mark.left} left wrong, ${mark.fixed} fixed (${typed})`
}
