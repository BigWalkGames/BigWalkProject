import { useEffect, useState } from 'react';
import type { BigramComparison } from '../stats/bigramLists';
import { toBigramTrends, type BigramHistoryRow, type BigramTrend } from '../stats/bigramHistory';
import { formatChange } from './format';
import { FloatingTip } from './HoverTip';
import type { SaveStatus } from './ResultsPanel';
import { smoothPath } from './smoothPath';

/** Line colors, in order (from the bank test chart's palette). */
const COLORS = ['#2a78d6', '#eb6834', '#1baf7a'];
const INK = 'var(--color-ink)';
const MUTED = 'rgba(28, 20, 16, 0.6)';
const GRID = 'rgba(28, 20, 16, 0.14)';

/**
 * How often the player typed this match's changed bigrams (see pickTrendBigrams) in
 * their latest matches, one smooth line each. Hovering a line shows the bigram's
 * change against its lifetime accuracy, as in the Bigrams box. It loads once this
 * match is saved, so the match is the last point.
 */
export function BigramTrends({
  bigrams,
  saveStatus,
  load,
}: {
  bigrams: BigramComparison[];
  saveStatus: SaveStatus;
  load: (pairs: string[]) => Promise<BigramHistoryRow[]>;
}) {
  const [loaded, setLoaded] = useState<{ key: string; series: BigramTrend[] | null; matches: number } | null>(null);
  const key = JSON.stringify(bigrams.map((b) => b.pair));

  useEffect(() => {
    const pairs: string[] = JSON.parse(key);
    if (saveStatus !== 'saved' || pairs.length === 0) return;
    let current = true;
    load(pairs).then(
      (rows) => {
        const { matches, series } = toBigramTrends(rows, pairs);
        if (current) setLoaded({ key, series, matches });
      },
      (error: unknown) => {
        console.error('[stats] failed to load bigram history', error);
        if (current) setLoaded({ key, series: null, matches: 0 });
      },
    );
    return () => {
      current = false;
    };
  }, [saveStatus, key, load]);

  if (bigrams.length === 0) return <p className="tt-muted">No bigram changes this match.</p>;
  if (saveStatus === 'error') return <p className="tt-muted">This match wasn't saved, so there's no history to show.</p>;
  if (loaded?.key !== key) return <p className="tt-muted">Loading…</p>;
  if (!loaded.series || loaded.matches === 0) return <p className="tt-muted">Couldn't load your bigram history.</p>;

  return <TrendLines matches={loaded.matches} series={loaded.series} changes={bigrams} />;
}

/** The chart: draws at its container's width, with text and spacing in units of its font size. */
function TrendLines({
  matches,
  series,
  changes,
}: {
  matches: number;
  series: BigramTrend[];
  changes: BigramComparison[];
}) {
  const [{ width, em }, setSize] = useState({ width: 400, em: 16 });
  const [hover, setHover] = useState<{ pair: string; x: number; y: number } | null>(null);

  function measure(el: HTMLDivElement | null) {
    if (!el) return;
    const observer = new ResizeObserver(([entry]) =>
      setSize({ width: Math.floor(entry.contentRect.width), em: parseFloat(getComputedStyle(el).fontSize) || 16 }),
    );
    observer.observe(el);
    return () => observer.disconnect();
  }

  const height = 8 * em;
  const pad = { left: 2 * em, right: 2.6 * em, top: 1.8 * em, bottom: 1.3 * em };
  const plotW = Math.max(1, width - pad.left - pad.right);
  const plotH = height - pad.top - pad.bottom;

  // Whole-number y axis from 0, at least 0–4, in up to 4 steps.
  const top = Math.max(4, ...series.flatMap((s) => s.attempts));
  const step = Math.ceil(top / 4);
  const yMax = Math.ceil(top / step) * step;
  const yTicks = Array.from({ length: yMax / step + 1 }, (_, i) => i * step);

  const x = (i: number) => pad.left + (matches === 1 ? plotW / 2 : (i / (matches - 1)) * plotW);
  const y = (v: number) => pad.top + plotH - (v / yMax) * plotH;

  const change = new Map(changes.map((c) => [c.pair, c.change]));
  const lines = series.map((s, i) => ({
    pair: s.pair,
    label: `${s.pair[0]}, ${s.pair[1]}`,
    color: COLORS[i % COLORS.length],
    d: smoothPath(s.attempts.map((v, j) => ({ x: x(j), y: y(v) }))),
    end: { x: x(matches - 1), y: y(s.attempts[matches - 1]) },
  }));

  // End labels, nudged apart when two lines end close together.
  const labels = lines.map((l) => ({ pair: l.pair, y: l.end.y })).sort((a, b) => a.y - b.y);
  labels.forEach((l, n) => {
    if (n > 0 && l.y - labels[n - 1].y < em) l.y = labels[n - 1].y + em;
  });
  const labelY = new Map(labels.map((l) => [l.pair, l.y]));

  const summary = lines.map((l) => `${l.label} ${formatChange(change.get(l.pair) ?? 0)}`).join(', ');

  return (
    <div ref={measure} className="tt-trends">
      <svg
        width={width}
        height={height}
        viewBox={`0 0 ${width} ${height}`}
        role="img"
        aria-label={`Times typed in your last ${matches} matches: ${summary}`}>
        <text x={pad.left + plotW / 2} y={em} textAnchor="middle" fontSize={0.8 * em} fill={MUTED}>
          Last {matches} matches
        </text>
        {yTicks.map((t) => (
          <g key={t}>
            <line x1={pad.left} x2={pad.left + plotW} y1={y(t)} y2={y(t)} stroke={GRID} strokeWidth={1} />
            <text x={pad.left - 0.4 * em} y={y(t) + 0.3 * em} textAnchor="end" fontSize={0.7 * em} fill={MUTED}>
              {t}
            </text>
          </g>
        ))}
        {lines.map((l) => (
          <g key={l.pair}>
            <path
              d={l.d}
              fill="none"
              stroke={l.color}
              strokeWidth={hover?.pair === l.pair ? 0.2 * em : 0.13 * em}
              strokeLinecap="round"
            />
            <circle cx={l.end.x} cy={l.end.y} r={0.2 * em} fill={l.color} />
            <text x={l.end.x + 0.4 * em} y={labelY.get(l.pair)! + 0.3 * em} fontSize={0.75 * em} fill={INK}>
              {l.label}
            </text>
            {/* Wide invisible stroke: the line's hover target. */}
            <path
              d={l.d}
              fill="none"
              stroke="transparent"
              strokeWidth={0.9 * em}
              pointerEvents="stroke"
              onPointerEnter={(e) => setHover({ pair: l.pair, x: e.clientX, y: e.clientY })}
              onPointerMove={(e) => setHover({ pair: l.pair, x: e.clientX, y: e.clientY })}
              onPointerLeave={() => setHover(null)}
            />
          </g>
        ))}
      </svg>
      {hover && (
        <FloatingTip
          text={`${lines.find((l) => l.pair === hover.pair)!.label} ${formatChange(change.get(hover.pair) ?? 0)}`}
          at={hover}
        />
      )}
    </div>
  );
}
