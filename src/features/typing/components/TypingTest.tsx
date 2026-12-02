import { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import { supabaseStatsSink } from '../stats/supabaseStatsSink'
import { NavButton } from '../../../components/NavButton/NavButton'
import { useGameplayHeader } from '../../../components/ScreenLayout/useGameplayHeader'
import type { Board } from '../models/Board'
import type { StatsSink, TestResult } from '../stats/types'
import type { LifetimeBigram } from '../stats/bigramLists'
import { useTypingTest } from '../useTypingTest'
import { ResultsPanel, type SaveStatus } from './ResultsPanel'
import { LiveStats } from './StatsBar'
import { WordsDisplay } from './WordsDisplay'
import { playSound } from '../../audio/sound'
import './typing.css'

const DEFAULT_STATS_SINK: StatsSink = supabaseStatsSink

export function TypingTest({
  durationMs = 60_000,
  statsSink = DEFAULT_STATS_SINK,
  headerHud = false,
  onFinish,
}: {
  durationMs?: number
  statsSink?: StatsSink
  /** Show the HUD and Restart in the screen's gameplay header instead of around the words. */
  headerHud?: boolean
  /**
   * Called once when the test ends, with the result, the final board (for the
   * results screen's Word Bank box) and the player's bigram averages from before
   * the match (null if they didn't load). When provided, the parent shows the
   * results and saves them; otherwise TypingTest does both itself.
   */
  onFinish?: (result: TestResult, board: Board, lifetimeBigrams: Record<string, LifetimeBigram> | null) => void
}) {
  const test = useTypingTest(durationMs)
  const { result, restart, board, lifetimeBigrams } = test
  const header = useGameplayHeader()

  // Save each finished result once; the status is tied to that result so a
  // restart can't show a stale "Saved".
  const [saved, setSaved] = useState<{
    result: TestResult
    status: SaveStatus
  } | null>(null)

  useEffect(() => {
    if (!result || onFinish) return
    statsSink.saveResult(result).then(
      () => setSaved({ result, status: 'saved' }),
      (error: unknown) => {
        console.error('[stats] failed to save result', error)
        setSaved({ result, status: 'error' })
      },
    )
  }, [result, statsSink, onFinish])

  const saveStatus: SaveStatus =
    saved?.result === result ? saved.status : 'saving'

  useEffect(() => {
    if (result && board) onFinish?.(result, board, lifetimeBigrams)
  }, [result, board, lifetimeBigrams, onFinish])

  // Shift + R (or Ctrl + Shift + R) restarts. Runs in the capture phase and stops
  // the event so the typing handler never sees it as a typed "r".
  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if (event.repeat) return
      if (!event.shiftKey || event.altKey || event.metaKey) return
      if (event.key.toLowerCase() !== 'r') return
      event.preventDefault() // also blocks the browser's hard reload on Ctrl+Shift+R
      event.stopPropagation()
      ;(document.activeElement as HTMLElement | null)?.blur()
      playSound('menuSelect')
      restart()
    }
    window.addEventListener('keydown', onKeyDown, true)
    return () => window.removeEventListener('keydown', onKeyDown, true)
  }, [restart])

  if (result && board && !onFinish) {
    return (
      <ResultsPanel
        result={result}
        board={board}
        saveStatus={saveStatus}
        onRestart={restart}
        lifetimeBigrams={lifetimeBigrams ?? undefined}
      />
    )
  }

  const stats = (
    <LiveStats
      startedAt={test.startedAt}
      endedAt={test.endedAt}
      durationMs={test.durationMs}
      keystrokeCount={test.keystrokeCount}
      correctCount={test.correctCount}
      failCount={test.failCount}
    />
  )

  const restartButton = (
    <NavButton
      hotkey={['Sh', 'R']}
      onClick={() => {
        // Drop focus so the next space bar press types instead of
        // clicking the button again.
        ;(document.activeElement as HTMLElement | null)?.blur()
        restart()
      }}>
      Restart
    </NavButton>
  )

  return (
    <div className={headerHud ? 'tt tt--header-hud' : 'tt'}>
      {!headerHud && stats}
      {headerHud && header?.hud && createPortal(stats, header.hud)}
      {headerHud && header?.shortcuts && createPortal(restartButton, header.shortcuts)}

      {test.board ? (
        <WordsDisplay
          board={test.board}
          showCursor={test.status !== 'finished'}
          selected={test.selected}
        />
      ) : (
        <div className="tt-words tt-placeholder">Loading words…</div>
      )}

      <div className="tt-actions">
        {!headerHud && <div className="tt-restart">{restartButton}</div>}
        <span className="tt-hint">
          {test.status === 'idle' && 'Start typing to begin the timer.'}
          {test.wordBankSource === 'fallback' &&
            ' Using the offline word bank.'}
        </span>
      </div>

    </div>
  )
}
