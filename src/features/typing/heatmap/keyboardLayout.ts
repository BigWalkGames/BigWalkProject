import type { SoundName } from '../../audio/sound'

/**
 * One key on the heatmap keyboard.
 * - `char`: the character the key types, matching TestResult.perKey keys
 *   (lowercase, ' ' for space). Omitted for blank modifier-position keys.
 * - `span`: how many grid columns the key takes (default 1).
 */
export interface KeySpec {
  id: string
  label: string
  char?: string
  span?: number
}

/** Every row is 11 columns wide, so the keyboard lines up as a grid. */
export const KEYBOARD_COLUMNS = 11

const key = (char: string): KeySpec => ({ id: char, label: char, char })
const blank = (id: string): KeySpec => ({ id, label: '' })

export const KEYBOARD_ROWS: KeySpec[][] = [
  [blank('esc'), ...Array.from('1234567890', key)],
  [...Array.from('qwertyuiop', key), blank('bksp')],
  [...Array.from("asdfghjkl;'", key)],
  [blank('lshift'), ...Array.from('zxcvbnm,.', key), blank('rshift')],
  [
    blank('lctrl'),
    blank('lmeta'),
    blank('lalt'),
    { id: 'space', label: 'space', char: ' ', span: 5 },
    blank('ralt'),
    blank('rmeta'),
    blank('rctrl'),
  ],
]

const CODE_TO_ID: Record<string, string> = {
  Semicolon: ';', Quote: "'", Comma: ',', Period: '.', Space: 'space',
  Escape: 'esc', Backspace: 'bksp',
  ShiftLeft: 'lshift', ShiftRight: 'rshift',
  ControlLeft: 'lctrl', ControlRight: 'rctrl',
  MetaLeft: 'lmeta', MetaRight: 'rmeta',
  AltLeft: 'lalt', AltRight: 'ralt',
}

/**
 * The heatmap key (KeySpec.id) for a physical key, from KeyboardEvent.code (e.g.
 * "KeyQ", "ShiftLeft"), so a key lights up where it sits on the drawn QWERTY board
 * whatever the player's layout. Undefined for keys the heatmap doesn't draw.
 */
export function keyIdForCode(code: string): string | undefined {
  const letter = /^Key([A-Z])$/.exec(code)
  if (letter) return letter[1].toLowerCase()
  const digit = /^Digit([0-9])$/.exec(code)
  if (digit) return digit[1]
  return CODE_TO_ID[code]
}

/**
 * The typing game's sound for a heatmap key (KeySpec.id): the same names the game
 * plays through playSound, so changing those sounds changes these too. Keys the
 * game doesn't type (Shift, Ctrl, Esc...) are silent.
 */
export function soundForKeyId(id: string): SoundName | null {
  if (id === 'space') return 'space'
  if (id === 'bksp') return 'backspace'
  return id.length === 1 ? 'key' : null
}
