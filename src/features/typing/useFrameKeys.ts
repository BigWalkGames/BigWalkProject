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

/** The parts of a keyboard event that decide whether it is a typing key. */
export type KeyEventLike = Pick<KeyboardEvent, 'key' | 'ctrlKey' | 'altKey' | 'shiftKey' | 'metaKey' | 'repeat'>

/**
 * The typing key a keyboard event stands for, or null when it is not one: a letter or other single
 * character, Backspace, a whole-word Backspace (Ctrl/Option+Backspace), or a word selection
 * (Ctrl/Option+Shift+Left or Right). Other Ctrl/Option shortcuts are not typing.
 */
export function typingKeyFor(event: KeyEventLike): string | null {
  // Auto-repeat is ignored so keys still held from the menu (F+J, Q) don't type into the test.
  if (event.repeat || event.metaKey) return null
  const modified = event.ctrlKey || event.altKey
  if (modified && event.shiftKey && (event.key === 'ArrowLeft' || event.key === 'ArrowRight')) {
    return event.key === 'ArrowLeft' ? SELECT_WORD_LEFT : SELECT_WORD_RIGHT
  }
  const wordBackspace = event.key === 'Backspace' && modified && !event.shiftKey
  if (modified && !wordBackspace) return null
  if (event.key !== 'Backspace' && event.key.length !== 1) return null
  return wordBackspace ? WORD_BACKSPACE : event.key
}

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
      const key = typingKeyFor(event)
      if (key === null) return
      event.preventDefault()
      // Every accepted key goes to onKey, selection keys included: the typing sounds keep their
      // own copy of the board and fall out of step if they miss a selection.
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
