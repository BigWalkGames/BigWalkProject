import { useMemo, useState, type CSSProperties } from 'react';
import { playerColor } from '../profile/playerColor';
import { profileOf, type PlayerProfile } from './groupRace';
import { countOwners, markWord, wordOwners } from './bankMarks';
import type { WordBankDebug as WordBankDebugData } from '../../net/quickMatch';
import './WordBankDebug.css';

/** Fixed debug colors by player slot, so players are always easy to tell apart (up to 8, the group cap). */
const SLOT_COLORS = ['orange', 'blue', 'green', 'pink', 'purple', 'teal', 'red', 'gold'].map((id) => playerColor(id).hex);
/** Words of the bank shown in the preview: about what a fast player reaches in a match. */
const PREVIEW_WORDS = 60;

const MODE_LABELS: Record<WordBankDebugData['players'][string]['mode'], string> = {
  speed: 'targeting',
  cold_start: 'cold start: too few samples, adds nothing',
  beginner: 'below beginner speed, adds nothing',
  no_data: 'no stats read, adds nothing',
};

type Props = {
  data: WordBankDebugData;
  /** The match's words, in play order. */
  words: string[];
  /** Everyone in the match, by session id, in the server's order. */
  players: string[];
  profiles: Record<string, PlayerProfile>;
  sessionId: string | null;
};

const slotStyle = (slot: number) => ({ '--wbd-color': SLOT_COLORS[slot % SLOT_COLORS.length] }) as CSSProperties;

/** Background for a letter covered by these players: one color, or stripes of each. */
function letterStyle(owners: number[]): CSSProperties | undefined {
  if (owners.length === 0) return undefined;
  if (owners.length === 1) return { background: SLOT_COLORS[owners[0] % SLOT_COLORS.length] };
  const colors = owners.map((o) => SLOT_COLORS[o % SLOT_COLORS.length]);
  const step = 100 / colors.length;
  const stops = colors.map((c, i) => `${c} ${i * step}% ${(i + 1) * step}%`).join(', ');
  return { background: `linear-gradient(135deg, ${stops})` };
}

/**
 * P49 testing: how the server built this match's word bank from every player's weak bigrams.
 * A red dot in the top-right corner opens it. Both are fixed on top of the screen, so the race
 * layout underneath never moves. Only shown when the server sends the debug data
 * (WORD_BANK_DEBUG=true on the server).
 */
export function WordBankDebug({ data, words, players, profiles, sessionId }: Props) {
  const [open, setOpen] = useState(false);

  const targets = useMemo(
    () => players.map((id) => new Set((data.players[id]?.bigrams ?? []).map((b) => b.bigram))),
    [data, players],
  );
  const targeted = useMemo(() => new Set(data.targeted), [data]);
  const counts = useMemo(() => countOwners(data.targeted, targets), [data, targets]);

  return (
    <>
      <button
        type="button"
        className={`wbd-dot${open ? ' is-open' : ''}`}
        aria-label={open ? 'Hide word bank debug' : 'Show word bank debug'}
        aria-pressed={open}
        tabIndex={-1}
        // Keep the keyboard on the race: a focused button would take the space bar.
        onMouseDown={(event) => event.preventDefault()}
        onClick={() => setOpen((o) => !o)}
      />
      {open && (
        <div className="wbd-panel" role="region" aria-label="Word bank debug">
          <h2 className="wbd-title">Word bank debug</h2>
          <p className="wbd-note">
            {data.source === 'engine'
              ? `${data.targeted.length} of ${words.length} words targeted from the averaged bigrams; the rest are common words.`
              : 'The server has no word list, so these are random placeholder words. Nothing was targeted.'}
          </p>

          <div className="wbd-players">
            {players.map((id, slot) => {
              const player = data.players[id];
              return (
                <section key={id} className="wbd-player" style={slotStyle(slot)}>
                  <h3 className="wbd-name">
                    <span className="wbd-swatch" aria-hidden="true" />
                    {profileOf(profiles, id).name}
                    {id === sessionId && ' (you)'}
                  </h3>
                  <p className="wbd-mode">{MODE_LABELS[player?.mode ?? 'no_data']}</p>
                  <ul className="wbd-chips" aria-label="Target bigrams">
                    {(player?.bigrams ?? []).map((b) => (
                      <li key={b.bigram} className="wbd-chip">
                        {b.bigram} <span className="wbd-weight">{b.weight.toFixed(2)}</span>
                      </li>
                    ))}
                  </ul>
                  {data.source === 'engine' && (
                    <p className="wbd-count">{counts.perPlayer[slot]} targeted words use these</p>
                  )}
                </section>
              );
            })}
          </div>

          <section className="wbd-section">
            <h3 className="wbd-heading">Averaged: what the bank was built from</h3>
            <ul className="wbd-chips" aria-label="Averaged bigrams">
              {data.averaged.map((b) => (
                <li key={b.bigram} className="wbd-chip">
                  {players.map((id, slot) =>
                    targets[slot].has(b.bigram) ? <span key={id} className="wbd-swatch" style={slotStyle(slot)} aria-hidden="true" /> : null,
                  )}
                  {b.bigram} <span className="wbd-weight">{b.weight.toFixed(2)}</span>
                </li>
              ))}
            </ul>
            {players.length > 1 && data.source === 'engine' && (
              <p className="wbd-count">{counts.all} targeted words use bigrams from every player</p>
            )}
          </section>

          <section className="wbd-section">
            <h3 className="wbd-heading">Bank preview: first {Math.min(PREVIEW_WORDS, words.length)} words</h3>
            <p className="wbd-note">Boxed words were targeted. Colored letters are a player's target bigrams; striped letters are more than one player's.</p>
            <p className="wbd-preview">
              {words.slice(0, PREVIEW_WORDS).map((word, i) => (
                <span
                  key={i}
                  className={`wbd-word${targeted.has(word) ? ' is-targeted' : ''}`}
                  title={wordOwners(word, targets).map((slot) => profileOf(profiles, players[slot]).name).join(', ') || undefined}
                >
                  {markWord(word, targets).map((letter, j) => (
                    <span key={j} className={letter.owners.length ? 'wbd-letter is-marked' : 'wbd-letter'} style={letterStyle(letter.owners)}>
                      {letter.char}
                    </span>
                  ))}
                </span>
              ))}
            </p>
          </section>
        </div>
      )}
    </>
  );
}
