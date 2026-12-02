// Adapted from elpddev/typing-test (https://github.com/elpddev/typing-test),
// Copyright Eyal Lapid, licensed under Apache-2.0 (see ../LICENSE-typing-test.txt).
// Modified: uuid replaced with crypto.randomUUID, ids kept stable across
// updates, unused DisplayType removed, `missed` flag and isCorrected added.

import type { SuccessStatus } from './SuccessStatus'

export interface Letter {
  char: string
  status: SuccessStatus
  id: string
  /** Typed wrong at least once. Kept through backspace and retype. */
  missed: boolean
}

export function createLetter(char: string): Letter {
  return { char, status: 'initial', id: crypto.randomUUID(), missed: false }
}

/** Right now, but typed wrong first and then fixed. */
export function isCorrected(letter: Letter): boolean {
  return letter.missed && letter.status === 'success'
}

export function withStatus(letter: Letter, status: SuccessStatus): Letter {
  return { ...letter, status }
}
