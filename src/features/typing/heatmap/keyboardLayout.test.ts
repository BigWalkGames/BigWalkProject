import { describe, expect, it } from 'vitest'
import { KEYBOARD_ROWS, keyIdForCode, soundForKeyId } from './keyboardLayout'

describe('keyIdForCode', () => {
  it('maps letters, digits and punctuation to their keys', () => {
    expect(keyIdForCode('KeyQ')).toBe('q')
    expect(keyIdForCode('Digit7')).toBe('7')
    expect(keyIdForCode('Semicolon')).toBe(';')
    expect(keyIdForCode('Quote')).toBe("'")
    expect(keyIdForCode('Comma')).toBe(',')
    expect(keyIdForCode('Period')).toBe('.')
  })

  it('maps space and the modifier keys to their gray keys', () => {
    expect(keyIdForCode('Space')).toBe('space')
    expect(keyIdForCode('ShiftLeft')).toBe('lshift')
    expect(keyIdForCode('ShiftRight')).toBe('rshift')
    expect(keyIdForCode('ControlLeft')).toBe('lctrl')
    expect(keyIdForCode('AltRight')).toBe('ralt')
    expect(keyIdForCode('Escape')).toBe('esc')
    expect(keyIdForCode('Backspace')).toBe('bksp')
  })

  it('ignores keys the heatmap has no key for', () => {
    expect(keyIdForCode('F5')).toBeUndefined()
    expect(keyIdForCode('Enter')).toBeUndefined()
  })

  it('only ever returns ids that are on the heatmap', () => {
    const ids = new Set(KEYBOARD_ROWS.flat().map((k) => k.id))
    const codes = ['KeyA', 'KeyZ', 'Digit0', 'Space', 'MetaLeft', 'MetaRight', 'ControlRight', 'AltLeft']
    for (const code of codes) expect(ids.has(keyIdForCode(code)!)).toBe(true)
  })
})

describe('soundForKeyId', () => {
  it('plays the typing game sound for the key: click, space or backspace', () => {
    expect(soundForKeyId('q')).toBe('key')
    expect(soundForKeyId(';')).toBe('key')
    expect(soundForKeyId('7')).toBe('key')
    expect(soundForKeyId('space')).toBe('space')
    expect(soundForKeyId('bksp')).toBe('backspace')
  })

  it('keeps the modifier keys silent, like the typing game', () => {
    expect(soundForKeyId('lshift')).toBeNull()
    expect(soundForKeyId('esc')).toBeNull()
  })
})
