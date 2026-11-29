import { useCallback, useEffect, useRef } from 'react'

/**
 * The key a whole-word Backspace is queued as: Ctrl+Backspace (Windows, Linux) or
 * Option+Backspace (Mac). The typing code turns it into a run of single Backspaces.
 */
export const WORD_BACKSPACE = 'WordBackspace'

/**
 * Ctrl/Option+Shift+Left and Right select a word at a time, back from the cursor. Backspace (or
 * any letter, which replaces it) then removes the selection.
 */
export const SELECT_WORD_LEFT = 'SelectWordLeft'
export const SELECT_WORD_RIGHT = 'SelectWordRight'

/** A typing key press, timed when it happened (not when it was applied). */
export interface QueuedKey {
  key: string
  /** Wall clock time (Date.now()). */
  at: number
  /** High resolution time (performance.now()), for latencies. */
  ts: number
}

/**
 * Listens for typing keys (one character, Backspace, or a whole-word Backspace) on the whole document
 * while `enabled`, and hands them to `onKeys` once per animation frame: keys
 * that land in the same frame cost one render instead of one each. Each key
 * keeps the time it was pressed, so stats are unaffected.
 *
 * Returns `flush`, which applies the queued keys right away (call it before
 * ending a test so no key pressed in time is lost).
 *
 * `onKey`, if given, runs for each accepted key the moment it's pressed
 * (before the frame applies it), e.g. to play its click with no delay.
 */
export function useFrameKeys(
  enabled: boolean,
  onKeys: (keys: QueuedKey[]) => void,
  onKey?: (key: string) => void,
) {
  const queue = useRef<QueuedKey[]>([])
  const frame = useRef(0)
  const onKeysRef = useRef(onKeys)
  const onKeyRef = useRef(onKey)
  useEffect(() => {
    onKeysRef.current = onKeys
    onKeyRef.current = onKey
  })

  const flush = useCallback(() => {
    cancelAnimationFrame(frame.current)
    frame.current = 0
    const keys = queue.current
    if (keys.length === 0) return
    queue.current = []
    onKeysRef.current(keys)
  }, [])

  useEffect(() => {
    if (!enabled) return

    function onKeyDown(event: KeyboardEvent) {
      // Auto-repeat is ignored so keys still held from the menu (F+J, Q)
      // don't type into the test.
      if (event.repeat) return
      if (event.metaKey) return
      // Ctrl+Backspace (Windows) or Option+Backspace (Mac) erases a whole word. Other
      // Ctrl/Option shortcuts are not typing.
      const selectWord =
        (event.ctrlKey || event.altKey) && event.shiftKey && !event.metaKey && (event.key === 'ArrowLeft' || event.key === 'ArrowRight')
      if (selectWord) {
        event.preventDefault()
        const key = event.key === 'ArrowLeft' ? SELECT_WORD_LEFT : SELECT_WORD_RIGHT
        queue.current.push({ key, at: Date.now(), ts: performance.now() })
        if (frame.current === 0) frame.current = requestAnimationFrame(flush)
        return
      }
      const wordBackspace = event.key === 'Backspace' && (event.ctrlKey || event.altKey) && !event.shiftKey
      if ((event.ctrlKey || event.altKey) && !wordBackspace) return
      if (event.key !== 'Backspace' && event.key.length !== 1) return
      event.preventDefault()
      const key = wordBackspace ? WORD_BACKSPACE : event.key
      onKeyRef.current?.(key)
      queue.current.push({ key, at: Date.now(), ts: performance.now() })
      if (frame.current === 0) frame.current = requestAnimationFrame(flush)
    }

    document.addEventListener('keydown', onKeyDown)
    return () => {
      document.removeEventListener('keydown', onKeyDown)
      flush()
    }
  }, [enabled, flush])

  return flush
}
