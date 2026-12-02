import { getSupabase } from '../lib/supabase';

/**
 * Skill-based matchmaking (P47). A player's skill is their effective WPM, read from the database
 * function `sbmm_wpm()` (it answers for whoever is signed in). It is turned into a "band", a
 * range of WPM, and Quick Match pairs players who are in the same band. The longer a player
 * waits, the further out the search looks. The server only keeps bands apart; it never trusts
 * the number for anything else, so a wrong band can only change who a player is matched with.
 */

/** How many WPM one band covers. */
export const BAND_WIDTH = 25;
/** The highest band. Everyone at or above (MAX_BAND * BAND_WIDTH) WPM shares it. */
export const MAX_BAND = 7;
/** A player with no history (a guest, a new account) is matched like a typical beginner. */
export const UNRATED_WPM = 40;
/** How long to wait for an opponent in the current range before looking one band further out. */
export const WIDEN_AFTER_MS = 5_000;

/** The band for an effective WPM. No usable number (null, NaN, negative) counts as UNRATED_WPM. */
export function skillBand(wpm: number | null | undefined): number {
  const value = typeof wpm === 'number' && Number.isFinite(wpm) && wpm >= 0 ? wpm : UNRATED_WPM;
  return Math.min(MAX_BAND, Math.floor(value / BAND_WIDTH));
}

/**
 * The bands exactly `distance` away from `band`, the lower one first, left out when they do not
 * exist. Distance 0 is the band itself. Going from 0 up to MAX_BAND reaches every band once.
 */
export function bandsAtDistance(band: number, distance: number): number[] {
  if (distance === 0) return [band];
  return [band - distance, band + distance].filter((b) => b >= 0 && b <= MAX_BAND);
}

/**
 * Ask the database for the signed-in player's effective WPM. Returns null when there is none:
 * not signed in, no matches yet, or the function is missing. Matchmaking must never fail
 * because of this, so every error becomes null.
 */
export async function fetchSkillWpm(): Promise<number | null> {
  try {
    const { data, error } = await getSupabase().rpc('sbmm_wpm');
    if (error) return null;
    const wpm = typeof data === 'string' ? Number(data) : data;
    return typeof wpm === 'number' && Number.isFinite(wpm) ? wpm : null;
  } catch {
    return null;
  }
}
