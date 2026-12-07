import { useEffect, useId, useState, type CSSProperties, type ReactNode } from 'react';
import { KeyboardHeatmap } from '../heatmap/KeyboardHeatmap';
import { keyMarks } from '../heatmap/keyMarks';
import type { Board } from '../models/Board';
import type { Word } from '../models/Word';
import type { BigramStats, TestResult } from '../stats/types';
import { computeBigramLatencies } from '../stats/computeStats';
import {
  bigramMisses,
  compareToLifetime,
  pickBigramLists,
  pickImproved,
  pickTrendBigrams,
  type BigramComparison,
  type LifetimeBigram,
} from '../stats/bigramLists';
import hourglassIcon from '../../../assets/hourglasspressed.png';
import type { BigramHistoryRow } from '../stats/bigramHistory';
import { BigramTrends } from './BigramTrends';
import { HoverTip } from './HoverTip';
import { displayKey, formatChange, formatPercent } from './format';
import { RollingNumber } from './RollingNumber';
import { Stat } from './StatsBar';
import { WordLetters } from './WordsDisplay';
import { NavButton } from '../../../components/NavButton/NavButton';
import type { Improvement } from '../stats/improvements';
import { playSound } from '../../audio/sound';
import './typing.css';

export type SaveStatus = 'saving' | 'saved' | 'error';

const SAVE_LABEL: Record<SaveStatus, string> = {
  saving: 'Saving…',
  saved: 'Saved',
  error: "Couldn't save result",
};

/** Untyped words shown after the last typed one in the Word Bank box. */
const UPCOMING_WORDS = 10;

/** Shortcuts are ignored this long after the panel opens, so a key pressed
 * as the timer runs out can't trigger Menu or Restart. */
const HOTKEY_DELAY_MS = 700;

/**
 * The results layout: bigrams, key accuracies, word bank, stats and the
 * keyboard heatmap. Used by the Time Attack results route and by Versus.
 * Optional parts are hidden when their prop is missing: the Word Bank box
 * without `board`, the Bigram Trends box without `loadBigramHistory`, and the
 * Menu / Restart buttons (Shift+E / Shift+R) without `onMenu` / `onRestart`.
 */
export function ResultsPanel({
  result,
  board,
  saveStatus,
  hideSaveStatus = false,
  compact = false,
  improvements = [],
  onRestart,
  onMenu,
  highScore,
  lengthSeconds,
  lifetimeBigrams,
  loadBigramHistory,
}: {
  result: TestResult;
  board?: Board;
  saveStatus: SaveStatus;
  /** Hide the "Saved" label (Versus results are saved by the server, not by this screen). */
  hideSaveStatus?: boolean;
  /** Fewer rows and smaller type, so the whole panel fits one screen with nothing to scroll. */
  compact?: boolean;
  improvements?: Improvement[];
  onRestart?: () => void;
  onMenu?: () => void;
  /** A new personal best: celebrate once the WPM finishes rolling. */
  highScore?: boolean;
  /** Time Attack length in seconds (P48), shown beside Accuracy. Left out on Versus. */
  lengthSeconds?: number;
  /** The player's bigram averages from before this match. Without them the Bigrams box shows no comparison. */
  lifetimeBigrams?: Record<string, LifetimeBigram>;
  /** Loads the player's history on the given bigrams once this match is saved, for the Bigram Trends chart. */
  loadBigramHistory?: (pairs: string[]) => Promise<BigramHistoryRow[]>;
}) {
  const [wpmLanded, setWpmLanded] = useState(false);
  const celebrate = Boolean(highScore) && wpmLanded;

  const listSize = compact ? COMPACT_BIGRAMS : BIGRAM_LIST_SIZE;
  // "Best" (highest accuracy this match) is hidden for now; pickBigramLists still works it out.
  const { worst: missed } = pickBigramLists(result.bigrams, listSize);
  const comparisons = lifetimeBigrams ? compareToLifetime(result.keystrokes, lifetimeBigrams) : {};
  const improved = pickImproved(comparisons, missed.map(([pair]) => pair), listSize);

  useEffect(() => {
    if (!onRestart && !onMenu) return;
    const readyAt = Date.now() + HOTKEY_DELAY_MS;

    function onKeyDown(event: KeyboardEvent) {
      if (event.repeat || !event.shiftKey || Date.now() < readyAt) return;
      if (event.ctrlKey || event.metaKey || event.altKey) return;
      const action = { r: onRestart, e: onMenu }[event.key.toLowerCase()];
      if (!action) return;
      event.preventDefault();
      playSound('menuSelect');
      action();
    }
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [onRestart, onMenu]);

  return (
    <div className="tt is-finished">
      <section className={`tt-results${compact ? ' tt-results--compact' : ''}`} aria-label="Results">
        <div className="tt-results__col">
          <Box title="Bigrams" className="tt-box--bigrams" collapsible>
            <BigramLists missed={missed} comparisons={comparisons} improved={improved} />
          </Box>

          {loadBigramHistory && (
            <Box title="Bigram Trends" className="tt-box--trends" collapsible>
              <BigramTrends
                bigrams={pickTrendBigrams(improved, missed.map(([pair]) => pair), comparisons)}
                saveStatus={saveStatus}
                load={loadBigramHistory}
              />
            </Box>
          )}

          <Box title="Key Accuracies" className="tt-box--keys" collapsible defaultOpen={false}>
            <KeyAccuracies
              perKey={result.perKey}
              limit={compact ? COMPACT_KEYS : undefined}
              improved={improvements.filter((i) => i.kind === 'key')}
            />
          </Box>

          {(onMenu || onRestart) && (
            <div className="tt-results__actions">
              {onMenu && (
                <NavButton hotkey={['Sh', 'E']} onClick={onMenu}>
                  Menu
                </NavButton>
              )}
              {onRestart && (
                <NavButton
                  hotkey={['Sh', 'R']}
                  onClick={() => {
                    (document.activeElement as HTMLElement | null)?.blur();
                    onRestart();
                  }}>
                  Restart
                </NavButton>
              )}
            </div>
          )}
        </div>

        <div className="tt-results__col">
          {board && (
            <Box title="Word Bank" className="tt-box--words">
              <WordReview board={board} />
            </Box>
          )}

          <div className="tt-results__summary">
            <div className="tt-results__hero">
              <Stat
                className={celebrate ? 'tt-stat--hero is-celebrating' : 'tt-stat--hero'}
                label="WPM"
                value={
                  <RollingNumber
                    key={result.completedAt}
                    value={result.wpm}
                    onLanded={() => setWpmLanded(true)}
                  />
                }
              />
              {celebrate && <SparkBurst />}
            </div>
            <div className="tt-results__side">
              <div className="tt-results__notes">
                {celebrate && <p className="tt-highscore">New high score!</p>}
                {!hideSaveStatus && <p className={`tt-save is-${saveStatus}`}>{SAVE_LABEL[saveStatus]}</p>}
              </div>
              <div className="tt-results__minor">
                <Stat className="tt-stat--accuracy" label="Acc" value={formatPercent(result.accuracy)} />
                <Stat
                  className="tt-stat--latency"
                  label="Latency"
                  value={
                    result.bigramLatencyMs === null ? '—' : `${Math.round(result.bigramLatencyMs)}ms`
                  }
                />
                {lengthSeconds !== undefined && (
                  <Stat
                    className="tt-stat--length"
                    value={
                      <>
                        <img className="tt-stat-icon" src={hourglassIcon} alt="Length" />
                        {lengthSeconds}s
                      </>
                    }
                  />
                )}
              </div>
            </div>
          </div>

          <KeyboardHeatmap
            perKey={result.perKey}
            marks={keyMarks(result.keystrokes)}
            missedPairs={missed.map(([pair]) => pair)}
            improvedPairs={improved.map((c) => c.pair)}
            // Clean attempts first; a pair never typed cleanly (common in Missed) uses all its attempts.
            pairLatencyMs={{ ...computeBigramLatencies(result.keystrokes, true), ...computeBigramLatencies(result.keystrokes) }}
            averageLatencyMs={result.bigramLatencyMs}
          />
        </div>
      </section>
    </div>
  );
}

/** Just the Word Bank box, for screens that show a short summary instead of the whole panel. */
export function WordBankBox({ board }: { board: Board }) {
  return (
    <Box title="Word Bank" className="tt-box--words">
      <WordReview board={board} />
    </Box>
  );
}

const SPARK_COUNT = 18;

/**
 * Sand-colored pixels bursting out of the WPM for a new high score. Directions
 * are spread evenly (no randomness), and each spark arcs out then drops.
 */
function SparkBurst() {
  return (
    <span className="tt-sparks" aria-hidden="true">
      {Array.from({ length: SPARK_COUNT }, (_, i) => {
        const angle = (i / SPARK_COUNT) * Math.PI * 2 + 0.3;
        const distance = i % 2 === 0 ? 110 : 75;
        const style = {
          '--dx': `${Math.round(Math.cos(angle) * distance)}px`,
          '--dy': `${Math.round(Math.sin(angle) * distance * 0.7)}px`,
          animationDelay: `${(i % 3) * 40}ms`,
        } as CSSProperties;
        return <span key={i} className="tt-spark" style={style} />;
      })}
    </span>
  );
}

/**
 * A titled box whose content scrolls, so the rest of the screen stays put. A
 * `collapsible` box folds up into its title, animated (open unless `defaultOpen` is false).
 */
function Box({
  title,
  className,
  children,
  collapsible = false,
  defaultOpen = true,
}: {
  title: string;
  className: string;
  children: ReactNode;
  collapsible?: boolean;
  defaultOpen?: boolean;
}) {
  const [open, setOpen] = useState(defaultOpen);
  const bodyId = useId();
  return (
    <section className={`tt-box ${className}${open ? '' : ' is-collapsed'}`}>
      <h2 className="tt-box__title">
        {collapsible ? (
          <button
            type="button"
            className="tt-box__toggle"
            aria-expanded={open}
            aria-controls={bodyId}
            onClick={() => {
              playSound('menuSelect');
              setOpen(!open);
            }}>
            <span className="tt-box__chevron" aria-hidden="true">
              {open ? '▾' : '▸'}
            </span>
            {title}
          </button>
        ) : (
          title
        )}
      </h2>
      {/* Collapsing animates the body's height to 0 (typing.css); inert keeps a closed body out of tab order. */}
      <div id={bodyId} className="tt-box__body" inert={!open}>
        <div className="tt-box__scroll">{children}</div>
      </div>
    </section>
  );
}

/** How many bigrams each of the Missed / Improved lists shows. */
const BIGRAM_LIST_SIZE = 5;

/** Compact (one-screen) results: rows kept in each list. */
const COMPACT_BIGRAMS = 3;
const COMPACT_KEYS = 6;

/**
 * Missed: the most-missed bigrams this match, each with its change against the
 * player's lifetime average. Improved: bigrams that beat that average this match.
 */
function BigramLists({
  missed,
  comparisons,
  improved,
}: {
  missed: [string, BigramStats][];
  comparisons: Record<string, BigramComparison>;
  improved: BigramComparison[];
}) {
  return (
    <div className="tt-bigrams">
      <MissedColumn items={missed} comparisons={comparisons} />
      {improved.length > 0 && <ImprovedColumn items={improved} />}
    </div>
  );
}

/** Pair, times missed, and change against the lifetime average, each in its own column. */
function MissedColumn({
  items,
  comparisons,
}: {
  items: [string, BigramStats][];
  comparisons: Record<string, BigramComparison>;
}) {
  return (
    <table className="tt-bigram-table">
      <thead>
        <tr>
          <th scope="col">Missed</th>
          <th scope="colgroup" colSpan={2} className="tt-bigram-table__feedback">
            Feedback
          </th>
        </tr>
      </thead>
      <tbody>
        {items.length === 0 ? (
          <tr>
            <td colSpan={3} className="tt-muted">
              No misses
            </td>
          </tr>
        ) : (
          items.map(([pair, stats]) => {
            const missed = bigramMisses(stats);
            return (
              <tr key={pair}>
                <th scope="row" className="tt-bigrams__pair">
                  {pair[0]}, {pair[1]}
                </th>
                <td>
                  <HoverTip className="tt-missed" text={`missed ${missed} of ${stats.attempts}`}>
                    x{missed}
                  </HoverTip>
                </td>
                <td>{comparisons[pair] && <Change comparison={comparisons[pair]} />}</td>
              </tr>
            );
          })
        )}
      </tbody>
    </table>
  );
}

/** Bigrams that beat the player's lifetime average this match, biggest gain first. */
function ImprovedColumn({ items }: { items: BigramComparison[] }) {
  return (
    <table className="tt-bigram-table">
      <thead>
        <tr>
          <th scope="col">Improved</th>
          <th scope="col" className="tt-bigram-table__feedback">
            Feedback
          </th>
        </tr>
      </thead>
      <tbody>
        {items.map((c) => (
          <tr key={c.pair}>
            <th scope="row" className="tt-bigrams__pair">
              {c.pair[0]}, {c.pair[1]}
            </th>
            <td>
              <Change comparison={c} />
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

/** Accuracy points against the lifetime average: green "+N%" if better, red "-N%" if worse. */
function Change({ comparison }: { comparison: BigramComparison }) {
  const points = Math.round(comparison.change * 100);
  const text = `this match ${formatPercent(comparison.accuracy)}, usually ${formatPercent(comparison.lifetime)}`;
  const className = points === 0 ? 'tt-muted' : points > 0 ? 'tt-change is-better' : 'tt-change is-worse';
  return (
    <HoverTip className={className} text={text}>
      {formatChange(comparison.change)}
    </HoverTip>
  );
}

function KeyAccuracies({
  perKey,
  limit,
  improved,
}: {
  perKey: TestResult['perKey'];
  /** Show only the `limit` lowest-accuracy keys (the heatmap shows the rest). */
  limit?: number;
  improved: Improvement[];
}) {
  const improvedByKey = new Map(improved.map((i) => [i.item, i]));
  // Lowest accuracy first; ties go to the key typed more often, then A-Z.
  const keys = Object.entries(perKey).sort(
    ([a, x], [b, y]) => x.accuracy - y.accuracy || y.attempts - x.attempts || a.localeCompare(b),
  );
  if (keys.length === 0) return <p className="tt-muted">No keys typed</p>;
  const shown = limit ? keys.slice(0, limit) : keys;

  return (
    <table className="tt-keys">
      <thead>
        <tr>
          <th scope="col">Key</th>
          <th scope="col">Accuracy</th>
          <th scope="col">Hits</th>
          <th scope="col">Mistyped as</th>
        </tr>
      </thead>
      <tbody>
        {shown.map(([key, stats]) => {
          const up = improvedByKey.get(key);
          return (
            <tr key={key}>
              <th scope="row" className="tt-key">
                {displayKey(key)}
              </th>
              <td>
                {formatPercent(stats.accuracy)}
                {up && (
                  <span className="tt-improved">
                    {' '}
                    ^
                    {Math.round(up.current_accuracy * 100) - Math.round(up.previous_accuracy * 100)}
                    %
                  </span>
                )}
              </td>
              <td>
                {stats.correct}/{stats.attempts}
              </td>
              <td className="tt-key">{topMistake(stats.mistypedAs)}</td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}

/** The words from this match, colored as typed, plus a few untyped ones. */
function WordReview({ board }: { board: Board }) {
  const end = Math.min(board.words.length, board.wordIndex + 1 + UPCOMING_WORDS * 2);
  const groups: [Word, Word | undefined][] = [];
  for (let i = 0; i < end; i += 2) {
    groups.push([board.words[i], i + 1 < end ? board.words[i + 1] : undefined]);
  }

  return (
    <div className="tt-review">
      {groups.map(([word, space]) => (
        <span key={word.id} className="tt-word">
          <WordLetters word={word} />
          {space && <WordLetters word={space} />}
        </span>
      ))}
    </div>
  );
}

function topMistake(mistypedAs: Record<string, number>): string {
  const entries = Object.entries(mistypedAs);
  if (entries.length === 0) return '—';
  const [key, count] = entries.reduce((best, entry) => (entry[1] > best[1] ? entry : best));
  return `${displayKey(key)} (${count}×)`;
}
