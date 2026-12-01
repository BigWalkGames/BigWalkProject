import type { CSSProperties } from 'react'
import type { KeyStats } from '../stats/types'
import { useAccessibilitySettings } from '../../accessibility/accessibilitySettings'
import { heatColor } from './heatColor'
import { KEYBOARD_ROWS } from './keyboardLayout'
import '../../skins/skinnedKey.css'
import './heatmap.css'

/**
 * Keyboard colored by this match's per-key accuracy. Keys typed this match
 * get a tint from --color-negative (missed) to the green (accurate);
 * everything else is a plain keycap.
 */
/** Keys below this accuracy count as weak (striped with Mistake marks on). */
export const WEAK_KEY_ACCURACY = 0.8

export function KeyboardHeatmap({ perKey }: { perKey: Record<string, KeyStats> }) {
  const { colorblind } = useAccessibilitySettings()
  return (
    <div className="kb" role="group" aria-label="Per-key accuracy heatmap">
      {KEYBOARD_ROWS.flat().map((spec) => {
        const stats = spec.char !== undefined ? perKey[spec.char] : undefined
        const color = heatColor(stats, colorblind !== 'off')
        const className = [
          'kb-key',
          'skinned-key',
          spec.char === undefined && 'kb-key--blank',
          spec.char === ' ' && 'kb-key--space',
          color && 'kb-key--heat',
          // Striped when Mistake marks is on (heatmap.css), so weak keys show without color.
          color && stats && stats.accuracy < WEAK_KEY_ACCURACY && 'kb-key--weak',
        ]
          .filter(Boolean)
          .join(' ')
        const style = {
          gridColumn: spec.span ? `span ${spec.span}` : undefined,
          '--heat': color,
        } as CSSProperties

        return (
          <span
            key={spec.id}
            className={className}
            style={style}
            title={spec.char === undefined ? undefined : describe(spec.label, stats)}
            aria-hidden={spec.char === undefined || undefined}
          >
            <span className="kb-key__label">{spec.label}</span>
          </span>
        )
      })}
    </div>
  )
}

function describe(label: string, stats: KeyStats | undefined): string {
  if (!stats) return `${label}: not typed`
  return `${label}: ${Math.round(stats.accuracy * 100)}% (${stats.correct} of ${stats.attempts})`
}
