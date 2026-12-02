import { describe, expect, it } from 'vitest'
import { SELECT_WORD_LEFT, SELECT_WORD_RIGHT, WORD_BACKSPACE, typingKeyFor, type KeyEventLike } from './useFrameKeys'

const press = (key: string, mods: Partial<KeyEventLike> = {}): KeyEventLike => ({
  key,
  ctrlKey: false,
  altKey: false,
  shiftKey: false,
  metaKey: false,
  repeat: false,
  ...mods,
})

describe('typingKeyFor', () => {
  it('accepts letters, spaces, punctuation and Backspace as they are', () => {
    expect(typingKeyFor(press('a'))).toBe('a')
    expect(typingKeyFor(press('A', { shiftKey: true }))).toBe('A')
    expect(typingKeyFor(press(' '))).toBe(' ')
    expect(typingKeyFor(press('Backspace'))).toBe('Backspace')
  })

  it('turns Ctrl or Option + Backspace into a whole-word Backspace', () => {
    expect(typingKeyFor(press('Backspace', { ctrlKey: true }))).toBe(WORD_BACKSPACE)
    expect(typingKeyFor(press('Backspace', { altKey: true }))).toBe(WORD_BACKSPACE)
  })

  it('turns Ctrl or Option + Shift + Left/Right into a word selection', () => {
    expect(typingKeyFor(press('ArrowLeft', { ctrlKey: true, shiftKey: true }))).toBe(SELECT_WORD_LEFT)
    expect(typingKeyFor(press('ArrowRight', { altKey: true, shiftKey: true }))).toBe(SELECT_WORD_RIGHT)
  })

  it('ignores everything else', () => {
    expect(typingKeyFor(press('ArrowLeft'))).toBeNull()
    expect(typingKeyFor(press('ArrowLeft', { shiftKey: true }))).toBeNull()
    expect(typingKeyFor(press('c', { ctrlKey: true }))).toBeNull() // Ctrl+C is not typing
    expect(typingKeyFor(press('Backspace', { ctrlKey: true, shiftKey: true }))).toBeNull()
    expect(typingKeyFor(press('a', { metaKey: true }))).toBeNull()
    expect(typingKeyFor(press('Shift', { shiftKey: true }))).toBeNull() // Ctrl/Shift alone are not keys
    expect(typingKeyFor(press('Control', { ctrlKey: true }))).toBeNull()
    expect(typingKeyFor(press('a', { repeat: true }))).toBeNull()
  })
})
