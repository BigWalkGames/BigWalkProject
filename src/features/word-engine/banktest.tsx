import { useMemo, useState, type CSSProperties } from 'react'
import {
  DEFAULT_CONFIG,
  classifyBigram,
  cleanKeystrokes,
  computeBaselines,
  getFeedback,
  getWordBank,
  pickMode,
  targetWeight,
  updateStats,
  type PlayerData,
  type WordEngineConfig,
} from './engine'
import { DEFAULT_TYPIST, simulateMatch, type SimulatedTypist } from './simulate'
import { TrendChart } from './TrendChart'
import { words, type Word } from './words'

const RECENT_MATCHES = 3
const BOX_COUNT = DEFAULT_CONFIG.boxIntervals.length
const HISTORY_SHOWN = 40 // matches of box history shown per watched bigram
const TREND_WINDOW = 5   // matches in the appearances chart's moving average
const MAX_TREND_SERIES = 8 // the chart has one color per series, eight in all
const DEMO = { matches: 60, improveMs: 10 }

// One simulated match, for the trend charts: per watched bigram, how many of the typed words
// contained it, its speed vs its class afterwards (1 = class median) and its box afterwards.
interface TrendPoint {
  match: number
  bigrams: Record<string, { appearances: number, ratio: number | null, box: number | null }>
}

interface RunSettings {
  matches: number
  improveMs: number
  improving: string[]   // slow bigrams that improve; empty = all of them
  fromScratch: boolean  // reset the player first
}

// Trailing moving average over the last `window` values that aren't null.
function movingAverage(values: (number | null)[], window: number): (number | null)[] {
  return values.map((v, i) => {
    if (v === null) return null
    const recent = values.slice(Math.max(0, i - window + 1), i + 1).filter((x): x is number => x !== null)
    return recent.reduce((a, b) => a + b, 0) / recent.length
  })
}

function parseList(text: string): string[] {
  return text.split(',').map((s) => s.trim().toLowerCase()).filter((s) => /^[a-z]{2}$/.test(s))
}

function emptyPlayer(netWpm: number): PlayerData {
  return { userId: '', netWpm, netAccuracy: 1, bigramStats: {}, keyStats: {} }
}

// "ce:200, ou:150" ↔ { ce: 200, ou: 150 }. Malformed entries are ignored.
function parseBigramMap(text: string): Record<string, number> {
  const map: Record<string, number> = {}
  for (const entry of text.split(',')) {
    const [bigram, value] = entry.split(':').map((s) => s.trim().toLowerCase())
    if (/^[a-z]{2}$/.test(bigram ?? '') && value && !Number.isNaN(Number(value))) map[bigram] = Number(value)
  }
  return map
}

function formatBigramMap(map: Record<string, number>): string {
  return Object.entries(map).map(([b, v]) => `${b}:${v}`).join(', ')
}

// "1, 2, 4" ↔ [1, 2, 4]. Returns null unless every entry is a whole number of at least 1.
function parseIntervals(text: string): number[] | null {
  const values = text.split(',').map((s) => Number(s.trim()))
  return values.length > 0 && values.every((v) => Number.isInteger(v) && v >= 1) ? values : null
}

// Simulated calendar: match n is played on day floor(n / perDay), counted from `start`.
function matchDate(start: Date, matchIndex: number, perDay: number): Date {
  const day = Math.floor(matchIndex / Math.max(1, perDay))
  return new Date(start.getFullYear(), start.getMonth(), start.getDate() + day, 12)
}

const fieldStyle: CSSProperties = { display: 'flex', flexDirection: 'column', gap: 2, fontSize: 22 }
const inputStyle: CSSProperties = { font: 'inherit', fontFamily: 'var(--mono)', padding: '4px 6px', minWidth: 0 }
const fieldsetStyle: CSSProperties = {
  border: '1px solid var(--border)',
  borderRadius: 6,
  display: 'grid',
  gridTemplateColumns: 'repeat(auto-fill, minmax(150px, 1fr))',
  gap: 12,
  margin: 0,
}
const cellStyle: CSSProperties = { padding: '2px 8px', textAlign: 'right', whiteSpace: 'nowrap' }

function NumberField(props: { label: string, value: number, step?: number, onChange: (v: number) => void }) {
  return (
    <label style={fieldStyle}>
      {props.label}
      <input
        type="number"
        style={inputStyle}
        value={props.value}
        step={props.step ?? 1}
        onChange={(e) => {
          const v = e.target.valueAsNumber
          if (!Number.isNaN(v)) props.onChange(v)
        }}
      />
    </label>
  )
}

function TextField(props: { label: string, value: string, placeholder: string, onChange: (v: string) => void }) {
  return (
    <label style={{ ...fieldStyle, gridColumn: '1 / -1' }}>
      {props.label}
      <input
        type="text"
        style={inputStyle}
        value={props.value}
        placeholder={props.placeholder}
        onChange={(e) => props.onChange(e.target.value)}
      />
    </label>
  )
}

// Highlights the letters of any weak bigram inside the word.
function WordChip({ word, weak }: { word: Word, weak: Set<string> }) {
  const marked = new Set<number>()
  word.bigrams.forEach((b, i) => {
    if (weak.has(b)) {
      marked.add(i)
      marked.add(i + 1)
    }
  })
  return (
    <li
      title={`rank ${word.rank} · ${word.hand} · ${word.bigrams.join(' ')}`}
      style={{
        padding: '8px 12px',
        border: `1px solid ${marked.size ? 'var(--color-accent)' : 'var(--border)'}`,
        background: marked.size ? 'var(--color-frame)' : undefined,
        color: marked.size ? 'var(--color-light)' : undefined,
        borderRadius: 6,
        fontFamily: 'var(--mono)',
        fontSize: 18,
      }}
    >
      {[...word.word].map((ch, i) => (
        <span key={i} style={marked.has(i) ? { color: 'var(--color-accent)', fontWeight: 700 } : undefined}>
          {ch}
        </span>
      ))}
    </li>
  )
}

function BankTest() {
  const [config, setConfig] = useState<WordEngineConfig>(DEFAULT_CONFIG)
  const [intervalsText, setIntervalsText] = useState(DEFAULT_CONFIG.boxIntervals.join(', '))
  const [typist, setTypist] = useState<SimulatedTypist>(DEFAULT_TYPIST)
  const [slowText, setSlowText] = useState(formatBigramMap(DEFAULT_TYPIST.slowBigrams))
  const [errorText, setErrorText] = useState(formatBigramMap(DEFAULT_TYPIST.errorBigrams))
  const [improveMs, setImproveMs] = useState(0)
  const [improvingText, setImprovingText] = useState('')
  const [wordsTyped, setWordsTyped] = useState(40)
  const [matchesPerDay, setMatchesPerDay] = useState(3)
  const [matchesPerRun, setMatchesPerRun] = useState(30)

  const [player, setPlayer] = useState<PlayerData>(() => emptyPlayer(60))
  const [matchCount, setMatchCount] = useState(0)
  const [recent, setRecent] = useState<string[][]>([])
  const [startDay, setStartDay] = useState(() => new Date())
  // Per-match data on the watched bigrams, for the trend charts and box history.
  const [trend, setTrend] = useState<TrendPoint[]>([])
  // Word engine output goes here.
  const [bank, setBank] = useState(() => getWordBank(words, DEFAULT_CONFIG.bankSize, null))

  const setConfigField = (key: keyof WordEngineConfig) => (v: number) => setConfig({ ...config, [key]: v })
  const setTypistField = (key: keyof SimulatedTypist) => (v: number) => setTypist({ ...typist, [key]: v })
  const setIntervals = (text: string) => {
    setIntervalsText(text)
    const intervals = parseIntervals(text)
    if (intervals) setConfig({ ...config, boxIntervals: intervals })
  }

  const slowBigrams = useMemo(() => parseBigramMap(slowText), [slowText])
  const errorBigrams = useMemo(() => parseBigramMap(errorText), [errorText])
  const watched = useMemo(
    () => [...new Set([...Object.keys(slowBigrams), ...Object.keys(errorBigrams)])],
    [slowBigrams, errorBigrams],
  )

  const recentSet = (history: string[][]) => new Set(history.flat())

  function nextBank(p: PlayerData, history: string[][]) {
    return getWordBank(words, config.bankSize, p, recentSet(history), config)
  }

  function simulate(run: RunSettings) {
    let p = run.fromScratch ? emptyPlayer(player.netWpm) : player
    let history = run.fromScratch ? [] : recent
    const first = run.fromScratch ? 0 : matchCount
    const start = run.fromScratch ? new Date() : startDay
    const points = run.fromScratch ? [] : [...trend]
    for (let i = 0; i < run.matches; i++) {
      const n = first + i
      // Improving slow bigrams lose `improveMs` of their extra latency per match played, down to normal speed.
      const slow = Object.fromEntries(Object.entries(slowBigrams).map(([b, ms]) => {
        const improves = run.improving.length === 0 || run.improving.includes(b)
        return [b, improves ? Math.max(0, ms - run.improveMs * n) : ms]
      }))
      const t = { ...typist, slowBigrams: slow, errorBigrams }
      const matchBank = nextBank(p, history)
      const typed = matchBank.slice(0, wordsTyped)
      p = updateStats(p, cleanKeystrokes(simulateMatch(typed, t), config), config, matchDate(start, n, matchesPerDay))
      history = [matchBank.map((w) => w.word), ...history].slice(0, RECENT_MATCHES)
      const base = computeBaselines(p, config)
      points.push({
        match: n + 1,
        bigrams: Object.fromEntries(watched.map((b) => {
          const s = p.bigramStats[b]
          const cls = classifyBigram(b)
          const ratio = s && cls && base && s.latencySamples > 0 ? s.ewmaLatency / base[cls].latency : null
          return [b, { appearances: typed.filter((w) => w.word.includes(b)).length, ratio, box: s?.schedule?.box ?? null }]
        })),
      })
    }
    setPlayer(p)
    setRecent(history)
    setTrend(points)
    setStartDay(start)
    setMatchCount(first + run.matches)
    setBank(nextBank(p, history))
  }

  // Resets, then plays DEMO.matches matches in which the first slow bigram improves and the rest stay slow.
  function runDemo() {
    const improving = Object.keys(slowBigrams).slice(0, 1)
    setImproveMs(DEMO.improveMs)
    setImprovingText(improving.join(', '))
    simulate({ matches: DEMO.matches, improveMs: DEMO.improveMs, improving, fromScratch: true })
  }

  function reset() {
    const p = emptyPlayer(player.netWpm)
    setPlayer(p)
    setRecent([])
    setMatchCount(0)
    setStartDay(new Date())
    setTrend([])
    setBank(nextBank(p, []))
  }

  const baselines = useMemo(() => computeBaselines(player, config), [player, config])
  const mode = pickMode(player, baselines, config)
  const feedback = useMemo(() => getFeedback(player, config), [player, config])
  const weak = useMemo(() => new Set(feedback.weakestBigrams.map((b) => b.bigram)), [feedback])
  const hits = bank.filter((w) => w.bigrams.some((b) => weak.has(b))).length
  const typedHits = bank.slice(0, wordsTyped).filter((w) => w.bigrams.some((b) => weak.has(b))).length
  const day = matchCount === 0 ? 1 : Math.floor((matchCount - 1) / Math.max(1, matchesPerDay)) + 1

  // Same count for frequency-only banks, as a reference for how much targeting adds.
  const coldHits = useMemo(() => {
    if (weak.size === 0) return null
    const runs = 20
    let total = 0
    for (let i = 0; i < runs; i++) {
      total += getWordBank(words, config.bankSize, null, new Set(), config)
        .slice(0, wordsTyped)
        .filter((w) => w.bigrams.some((b) => weak.has(b))).length
    }
    return total / runs
  }, [weak, config, wordsTyped])

  // Review schedule: box counts, plus a row for every watched or struggling bigram.
  const schedule = useMemo(() => {
    const counts = Array(BOX_COUNT).fill(0) as number[]
    let ungraded = 0
    let due = 0
    const rows: { bigram: string, cls: string, box: number | null, dueIn: number | null, pending: number,
      latency: string, errors: string, weight: number }[] = []
    for (const [bigram, s] of Object.entries(player.bigramStats)) {
      const cls = classifyBigram(bigram)
      if (!cls) continue
      if (s.schedule) {
        counts[s.schedule.box] = (counts[s.schedule.box] ?? 0) + 1
        if (s.schedule.dueIn === 0) due++
      } else {
        ungraded++
      }
      const struggling = s.schedule !== undefined && s.schedule.box <= 1
      if (!watched.includes(bigram) && !struggling) continue
      const base = baselines?.[cls]
      rows.push({
        bigram,
        cls,
        box: s.schedule?.box ?? null,
        dueIn: s.schedule?.dueIn ?? null,
        pending: s.pending?.attempts ?? 0,
        latency: base && s.latencySamples > 0 ? `${(s.ewmaLatency / base.latency).toFixed(2)}×` : '—',
        errors: s.errorSamples > 0 ? `${(s.ewmaErrorRate * 100).toFixed(0)}%` : '—',
        weight: baselines ? targetWeight(bigram, player, baselines, config) : 0,
      })
    }
    rows.sort((a, b) => (watched.includes(b.bigram) ? 1 : 0) - (watched.includes(a.bigram) ? 1 : 0)
      || (a.box ?? 99) - (b.box ?? 99) || a.bigram.localeCompare(b.bigram))
    return { counts, ungraded, due, rows }
  }, [player, baselines, config, watched])

  // One line per watched bigram, in watch-list order so each keeps its color between runs.
  const trendSeries = watched.slice(0, MAX_TREND_SERIES).map((bigram) => ({
    bigram,
    appearances: trend.map((pt) => pt.bigrams[bigram]?.appearances ?? null),
    ratio: trend.map((pt) => pt.bigrams[bigram]?.ratio ?? null),
  }))

  return (
    <main style={{ padding: '24px 16px', textAlign: 'left', display: 'flex', flexDirection: 'column', gap: 16 }}>
      <h1 style={{ fontSize: 36, margin: 0 }}>Word Bank Test</h1>

      <fieldset style={fieldsetStyle}>
        <legend>Simulated typist</legend>
        <NumberField label="Net WPM (mode)" value={player.netWpm} onChange={(v) => setPlayer({ ...player, netWpm: v })} />
        <NumberField label="Base latency ms" value={typist.baseLatencyMs} onChange={setTypistField('baseLatencyMs')} />
        <NumberField label="Jitter ms" value={typist.jitterMs} onChange={setTypistField('jitterMs')} />
        <NumberField label="Same-finger penalty ms" value={typist.sameFingerPenaltyMs} onChange={setTypistField('sameFingerPenaltyMs')} />
        <NumberField label="Word-start penalty ms" value={typist.wordStartPenaltyMs} onChange={setTypistField('wordStartPenaltyMs')} />
        <NumberField label="Base error rate" value={typist.baseErrorRate} step={0.01} onChange={setTypistField('baseErrorRate')} />
        <NumberField label="Words typed per match" value={wordsTyped} onChange={setWordsTyped} />
        <NumberField label="Matches per day" value={matchesPerDay} onChange={setMatchesPerDay} />
        <NumberField label="Slow bigrams improve (ms per match)" value={improveMs} onChange={setImproveMs} />
        <TextField label="Improving bigrams (blank = every slow bigram)" value={improvingText} placeholder="ce" onChange={setImprovingText} />
        <TextField label="Slow bigrams (bigram:extra ms)" value={slowText} placeholder="ce:200, ou:150" onChange={setSlowText} />
        <TextField label="Error-prone bigrams (bigram:error rate)" value={errorText} placeholder="br:0.3" onChange={setErrorText} />
      </fieldset>

      <fieldset style={fieldsetStyle}>
        <legend>Engine config</legend>
        <NumberField label="Bank size" value={config.bankSize} onChange={setConfigField('bankSize')} />
        <NumberField label="Targeted ratio" value={config.targetedRatio} step={0.1} onChange={setConfigField('targetedRatio')} />
        <NumberField label="Beginner WPM" value={config.beginnerWpm} onChange={setConfigField('beginnerWpm')} />
        <NumberField label="EWMA window" value={config.ewmaWindow} onChange={setConfigField('ewmaWindow')} />
        <NumberField label="Min samples" value={config.minSamples} onChange={setConfigField('minSamples')} />
        <NumberField label="kErr" value={config.kErr} step={0.5} onChange={setConfigField('kErr')} />
        <NumberField label="kConf" value={config.kConf} onChange={setConfigField('kConf')} />
        <NumberField label="Min word length" value={config.minWordLength} onChange={setConfigField('minWordLength')} />
        <NumberField label="Frequency pool" value={config.frequencyPool} step={500} onChange={setConfigField('frequencyPool')} />
      </fieldset>

      <fieldset style={fieldsetStyle}>
        <legend>Review schedule</legend>
        <NumberField label="Grade samples" value={config.gradeSamples} onChange={setConfigField('gradeSamples')} />
        <NumberField label="Pass ratio" value={config.passRatio} step={0.05} onChange={setConfigField('passRatio')} />
        <NumberField label="Fail ratio" value={config.failRatio} step={0.05} onChange={setConfigField('failRatio')} />
        <NumberField label="Pass error gap" value={config.passErrorGap} step={0.01} onChange={setConfigField('passErrorGap')} />
        <NumberField label="Fail error gap" value={config.failErrorGap} step={0.01} onChange={setConfigField('failErrorGap')} />
        <NumberField label="Due floor" value={config.dueFloor} step={0.01} onChange={setConfigField('dueFloor')} />
        <NumberField label="Max targeted run" value={config.maxTargetedRun} onChange={setConfigField('maxTargetedRun')} />
        <TextField label={`Box intervals in matches (${BOX_COUNT} boxes)`} value={intervalsText} placeholder="1, 2, 4, 8, 16" onChange={setIntervals} />
      </fieldset>

      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'end' }}>
        <NumberField label="Matches per run" value={matchesPerRun} onChange={setMatchesPerRun} />
        <button type="button" onClick={() => simulate({ matches: matchesPerRun, improveMs, improving: parseList(improvingText), fromScratch: false })}>
          Simulate {matchesPerRun} matches
        </button>
        <button type="button" onClick={runDemo}>Improvement demo ({DEMO.matches} matches)</button>
        <button type="button" onClick={() => setBank(nextBank(player, recent))}>Refresh words</button>
        <button type="button" onClick={reset}>Reset player</button>
      </div>

      <p style={{ margin: 0 }}>
        Mode: <strong>{mode}</strong> · Matches simulated: <strong>{matchCount}</strong> (day {day}) ·
        {' '}{typedHits} of the first {Math.min(wordsTyped, bank.length)} words contain a weak bigram
        {coldHits !== null && <> (frequency-only: ~{coldHits.toFixed(1)})</>} · {hits} of all {bank.length}
      </p>

      <ol
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fill, minmax(140px, 1fr))',
          gap: 8,
          padding: 0,
          margin: 0,
          listStyle: 'none',
        }}
      >
        {bank.map((w) => <WordChip key={w.rank} word={w} weak={weak} />)}
      </ol>

      {trend.length > 0 && trendSeries.length > 0 && (
        <section style={{ display: 'flex', flexDirection: 'column', gap: 16, fontSize: 15 }}>
          <h2 style={{ fontSize: 20, margin: 0 }}>Bigram trends</h2>
          <p style={{ margin: 0 }}>
            As a slow bigram gets faster, it crosses the pass line, climbs boxes, and comes due less often, so it shows up in fewer
            words. Bigrams that stay slow keep showing up. <strong>Improvement demo</strong> runs this from scratch: the first slow
            bigram gets {DEMO.improveMs} ms faster every match and the others stay slow.
          </p>
          <TrendChart
            title={`Words containing the bigram, among the ${wordsTyped} typed each match (${TREND_WINDOW}-match average), by match`}
            xs={trend.map((pt) => pt.match)}
            series={trendSeries.map((s) => ({ name: s.bigram, values: movingAverage(s.appearances, TREND_WINDOW), raw: s.appearances }))}
            format={(v) => v.toFixed(1)}
            yMin={0}
            rawLabel="this match"
          />
          <TrendChart
            title="Speed vs its class after each match (1.00 = class median; higher = slower), by match"
            xs={trend.map((pt) => pt.match)}
            series={trendSeries.map((s) => ({ name: s.bigram, values: s.ratio }))}
            format={(v) => v.toFixed(2)}
            yMin={0.8}
            refLines={[
              { y: config.passRatio, label: `pass line ${config.passRatio.toFixed(2)}` },
              { y: config.failRatio, label: `fail line ${config.failRatio.toFixed(2)}` },
            ]}
          />
        </section>
      )}

      <section style={{ fontSize: 15 }}>
        <h2 style={{ fontSize: 20, margin: '0 0 8px' }}>Review schedule</h2>
        <p style={{ margin: '0 0 8px', fontFamily: 'var(--mono)' }}>
          {schedule.counts.map((c, box) => `box ${box} (every ${config.boxIntervals[box] ?? '?'}): ${c}`).join(' · ')}
          {' · '}ungraded: {schedule.ungraded} · due now: {schedule.due}
        </p>
        {watched.length > 0 && trend.length > 0 && (
          <div style={{ margin: '0 0 8px', fontFamily: 'var(--mono)' }}>
            <div>Box after each match, last {HISTORY_SHOWN} (· = not graded yet):</div>
            {watched.map((b) => (
              <div key={b}>
                {b}: {trend.slice(-HISTORY_SHOWN).map((pt) => pt.bigrams[b]?.box ?? '·').join('')}
              </div>
            ))}
          </div>
        )}
        {schedule.rows.length === 0
          ? <p>No data yet. Run a simulation.</p>
          : (
            <table style={{ borderCollapse: 'collapse', fontFamily: 'var(--mono)' }}>
              <thead>
                <tr>
                  {['bigram', 'class', 'box', 'due in', 'pending', 'latency vs class', 'errors', 'target weight']
                    .map((h) => <th key={h} style={cellStyle}>{h}</th>)}
                </tr>
              </thead>
              <tbody>
                {schedule.rows.map((r) => (
                  <tr key={r.bigram} style={watched.includes(r.bigram) ? { color: 'var(--color-accent)' } : undefined}>
                    <td style={cellStyle}>{r.bigram}</td>
                    <td style={cellStyle}>{r.cls}</td>
                    <td style={cellStyle}>{r.box ?? '—'}</td>
                    <td style={cellStyle}>{r.dueIn ?? '—'}</td>
                    <td style={cellStyle}>{r.pending}/{config.gradeSamples}</td>
                    <td style={cellStyle}>{r.latency}</td>
                    <td style={cellStyle}>{r.errors}</td>
                    <td style={cellStyle}>{r.weight.toFixed(2)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        <p style={{ margin: '8px 0 0' }}>
          Rows: the typist's slow and error-prone bigrams (highlighted), then every bigram in box 0 or 1.
        </p>
      </section>

      <section style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: 16, fontSize: 15 }}>
        <div>
          <h2 style={{ fontSize: 20, margin: '0 0 8px' }}>Weakest bigrams</h2>
          {feedback.weakestBigrams.length === 0
            ? <p>No data yet. Run a simulation.</p>
            : <ol style={{ margin: 0, fontFamily: 'var(--mono)' }}>
              {feedback.weakestBigrams.map((b) => <li key={b.bigram}>{b.bigram} = {b.weakness.toFixed(2)}</li>)}
            </ol>}
        </div>
        <div>
          <h2 style={{ fontSize: 20, margin: '0 0 8px' }}>Class latency</h2>
          {feedback.classSummary.length === 0
            ? <p>No baselines yet.</p>
            : <ul style={{ margin: 0, fontFamily: 'var(--mono)' }}>
              {feedback.classSummary.map((c) => (
                <li key={c.cls}>
                  {c.cls}: {c.latencyMs.toFixed(0)}ms ({c.vsAlternationMs >= 0 ? '+' : ''}{c.vsAlternationMs.toFixed(0)})
                </li>
              ))}
            </ul>}
        </div>
        <div>
          <h2 style={{ fontSize: 20, margin: '0 0 8px' }}>Hand accuracy</h2>
          <ul style={{ margin: 0, fontFamily: 'var(--mono)' }}>
            <li>left: {feedback.handSummary.left === null ? '—' : `${(feedback.handSummary.left * 100).toFixed(1)}%`}</li>
            <li>right: {feedback.handSummary.right === null ? '—' : `${(feedback.handSummary.right * 100).toFixed(1)}%`}</li>
          </ul>
        </div>
      </section>
    </main>
  )
}

export default BankTest
