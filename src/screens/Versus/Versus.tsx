import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router';
import { NavButton } from '../../components/NavButton/NavButton';
import { ScreenLayout } from '../../components/ScreenLayout/ScreenLayout';
import { ResultsPanel, WordBankBox } from '../../features/typing/components/ResultsPanel';
import { LiveStats, StatsBar } from '../../features/typing/components/StatsBar';
import {
  computeBigramLatency,
  computeBigrams,
  computePerKey,
  computeWpm,
} from '../../features/typing/stats/computeStats';
import type { TestResult } from '../../features/typing/stats/types';
import { WordsDisplay } from '../../features/typing/components/WordsDisplay';
import { EmoteChat } from '../../features/versus/EmoteChat';
import { CountUp } from '../../features/versus/CountUp';
import { PlayerCards } from '../../features/versus/PlayerCards';
import { PlayerList } from '../../features/versus/PlayerList';
import { PlayerProgress } from '../../features/versus/PlayerProgress';
import { RankingList } from '../../features/versus/RankingList';
import { profileOf, resultHeadline, type PlayerProfile } from '../../features/versus/groupRace';
import { useEmoteKeys } from '../../features/versus/useEmoteKeys';
import { useVersusRace } from '../../features/versus/useVersusRace';
import { WordBankDebug } from '../../features/versus/WordBankDebug';
import { COUNT_MS, NUMBERS_DELAY_MS, useMatchEndMorph } from '../../features/versus/useMatchEndMorph';
import { ProfilePicture } from '../../components/ProfilePicture/ProfilePicture';
import { useMyProfilePicture } from '../../features/profile/useMyProfilePicture';
import { useHotkeys } from '../../hooks/useHotkeys';
import { useQuickMatch } from '../../net/useQuickMatch';
import { getState, sendChat, setReady, type Emote, type Progress } from '../../net/quickMatch';
import '../../features/typing/components/typing.css';
import '../TimeAttack/TimeAttack.css';
import '../../features/versus/versus.css';

/**
 * Quick Match race (P19, P20, P21). Reuses the Time Attack board and stats bar.
 * The words, the countdown and the start come from the server.
 *
 * The opponent box and the results are plain text for now; they are meant to be
 * replaced by the real opponent word box (P20) and results screen (P21).
 */
export default function Versus() {
  const navigate = useNavigate();
  const { status, mode, match, countdown, raceStartedAt, opponent, others, leftIds, profiles, result, sessionId, lobby, matchNumber, roomEnded, emotes, textChat } =
    useQuickMatch();
  const group = (match?.players.length ?? 0) > 2;

  // Custom Game rematch: who has pressed Ready again.
  const me = lobby?.players.find((player) => player.id === sessionId);
  const otherPlayers = lobby?.players.filter((player) => player.id !== sessionId) ?? [];
  const readyOthers = otherPlayers.filter((player) => player.ready);

  // Opened directly (a refresh, or typing the address): there is no match, so go back.
  // Only checked once on arrival: a match that ends badly also goes idle, and
  // useQuickMatch sends that player to the Main Menu with a message instead.
  useEffect(() => {
    if (getState().status === 'idle') navigate('/multiplayer', { replace: true });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const canRematch = status === 'finished' && mode === 'custom' && !roomEnded;
  // Custom Game rematch: ready up again (press again to undo). The room stays open.
  // Both return false when they don't apply (e.g. typing R or Q mid-race), so
  // no menu click plays.
  const rematch = () => {
    if (!canRematch) return false;
    setReady(!me?.ready);
  };
  const playAgainNow = () => {
    if (status !== 'finished') return false;
    // Quick Match: queue again. Party: join another one. Custom Game: leave this room to make or join another.
    const next = mode === 'custom' ? '/multiplayer/custom' : mode === 'party' ? '/multiplayer/party' : '/multiplayer/matchmaking';
    navigate(next, { replace: true });
  };
  // A rematch starts when everyone has pressed Ready again: not even the host can start it early.
  useHotkeys({ r: rematch, q: playAgainNow });

  if (!match) {
    return <ScreenLayout title="Versus" backTo="/multiplayer" background="faded-still" header="gameplay"><p>Waiting for the match...</p></ScreenLayout>;
  }
  // The rematch banner under the headline. `request` is the one that must not be missed.
  const friendWantsRematch = canRematch && readyOthers.length > 0 && !me?.ready;
  let playAgain = '';
  let playAgainTone: RematchTone = 'info';
  if (mode === 'custom') {
    if (roomEnded) {
      playAgain = group ? 'Everyone left, so the room is closed.' : 'Your friend left, so the room is closed.';
      playAgainTone = 'closed';
    } else if (me?.ready) {
      playAgain = group
        ? `You're ready for a rematch. Waiting for the others (${readyOthers.length + 1}/${(lobby?.players.length ?? 0)} ready)...`
        : "You're ready for a rematch. Waiting for your friend...";
    } else if (friendWantsRematch) {
      playAgain = group ? 'Players want a rematch! Press R to play again.' : 'Your friend wants a rematch! Press R to play again.';
      playAgainTone = 'request';
    }
  } else if (mode === 'party' && roomEnded) {
    playAgain = 'The room is closed.';
    playAgainTone = 'closed';
  }

  // Buttons under the results. The keys work too.
  const footer =
    status === 'finished' ? (
      <>
        {mode === 'custom' ? (
          <>
            <NavButton hotkey="R" onClick={rematch} disabled={!canRematch} highlight={friendWantsRematch}>
              {me?.ready ? 'Cancel Rematch' : 'Rematch'}
            </NavButton>
            <NavButton hotkey="Q" onClick={playAgainNow}>Custom Game</NavButton>
          </>
        ) : (
          <NavButton hotkey="Q" onClick={playAgainNow}>{mode === 'party' ? 'Play Party' : 'Play Again'}</NavButton>
        )}
      </>
    ) : undefined;

  return (
    <>
    <Race
      key={matchNumber}
      words={match.words}
      durationMs={match.durationSeconds * 1000}
      racing={status === 'racing'}
      startedAt={raceStartedAt}
      countdown={countdown}
      finished={status === 'finished'}
      opponent={opponent}
      others={others}
      leftIds={leftIds}
      profiles={profiles}
      players={match.players}
      result={result}
      sessionId={sessionId}
      emotes={emotes}
      chatOpen={status === 'finished' && !roomEnded}
      textChat={textChat}
      playAgain={playAgain}
      playAgainTone={playAgainTone}
      footer={footer}
    />
    {/* P49 testing: fixed on top of the screen, so it never moves the race layout. */}
    {match.wordBank && (
      <WordBankDebug data={match.wordBank} words={match.words} players={match.players} profiles={profiles} sessionId={sessionId} />
    )}
    </>
  );
}

type RematchTone = 'info' | 'request' | 'closed';

type RaceProps = {
  words: string[];
  durationMs: number;
  racing: boolean;
  startedAt: number | null;
  countdown: number | null;
  finished: boolean;
  opponent: Progress;
  /** Progress of every other player, by session id (races with more than two players). */
  others: Record<string, Progress>;
  /** Players who left the race (races with more than two players). */
  leftIds: string[];
  /** Name and picture of everyone in the room, by session id. */
  profiles: Record<string, PlayerProfile>;
  /** Everyone in this race, by session id. */
  players: string[];
  result: ReturnType<typeof useQuickMatch>['result'];
  sessionId: string | null;
  emotes: Emote[];
  /** The room is still open after the results, so the players can keep chatting. */
  chatOpen: boolean;
  /** The server supports typed chat (so the typing box can show on the summary). */
  textChat: boolean;
  playAgain: string;
  playAgainTone: RematchTone;
  footer?: React.ReactNode;
};

// Split out so the race state (the words and counts) starts fresh with each match.
function Race({ words, durationMs, racing, startedAt, countdown, finished, opponent, others, leftIds, profiles, players, result, sessionId, emotes, chatOpen, textChat, playAgain, playAgainTone, footer }: RaceProps) {
  const race = useVersusRace(words, racing, startedAt, durationMs);
  // After the match one short summary fits the screen. D swaps it for the full
  // breakdown, which scrolls inside its own box, so the page itself never scrolls.
  const [showDetails, setShowDetails] = useState(false);
  // The cards grow into the result boxes when the results arrive (useMatchEndMorph).
  // `revealed` turns on one render after the result, so the race layout can be measured first.
  const rootRef = useRef<HTMLDivElement>(null);
  const { revealed, animating } = useMatchEndMorph(rootRef, finished && Boolean(result));
  const summary = finished && Boolean(result) && revealed;
  const myPicture = useMyProfilePicture();
  // With more than two players the race shows a list and the final standings; with two it shows the two cards.
  const group = players.length > 2;
  const theirProfile = profileOf(profiles, players.find((id) => id !== sessionId));
  const totalChars = words.join(' ').length;
  useHotkeys({ d: () => { if (summary) setShowDetails((open) => !open); } });
  // The arrow keys send emotes during the race and on the summary, until the room closes (P43).
  // Not on the Details view, where the arrows are free to scroll.
  const chatLive = racing || countdown !== null || (summary && !showDetails && chatOpen);
  useEmoteKeys(chatLive);

  const mine = result && sessionId ? result.results[sessionId] : undefined;
  const theirs = result ? Object.entries(result.results).find(([id]) => id !== sessionId)?.[1] : undefined;
  // Same panel as Time Attack. WPM and accuracy are the server's official numbers;
  // the per-key table comes from this player's own keystrokes.
  const resultMs = result?.durationSeconds ? result.durationSeconds * 1000 : durationMs;
  const myResult: TestResult | null = mine
    ? {
        durationMs: resultMs,
        wpm: mine.wpm,
        rawWpm: computeWpm(mine.typed, resultMs),
        accuracy: mine.accuracy / 100,
        perKey: computePerKey(race.keystrokes),
        bigrams: computeBigrams(race.keystrokes),
        bigramLatencyMs: computeBigramLatency(race.keystrokes),
        keystrokes: race.keystrokes,
        wordBankSource: 'server',
        completedAt: new Date().toISOString(),
      }
    : null;
  const headline = result ? resultHeadline(result, sessionId, players.length) : '';

  const screenFooter = (
    <>
      {footer}
      {summary && myResult && (
        <NavButton hotkey="D" onClick={() => setShowDetails((open) => !open)}>
          {showDetails ? 'Summary' : 'Details'}
        </NavButton>
      )}
    </>
  );

  // Details: the same one-screen results layout Time Attack uses. The ResultsPanel has to be
  // the direct child of the screen body for that layout to fit the window.
  if (summary && showDetails) {
    return (
      <ScreenLayout title="Versus" backTo="/multiplayer" footer={screenFooter} background="faded-still" header="gameplay">
        {myResult ? (
          <ResultsPanel result={myResult} board={race.board} saveStatus="saved" hideSaveStatus compact />
        ) : (
          <p>You: no result</p>
        )}
      </ScreenLayout>
    );
  }

  return (
    <ScreenLayout title="Versus" backTo="/multiplayer" footer={screenFooter} background="faded-still" header="gameplay" confirmLeave={racing || countdown !== null}>
      <div className="time-attack" ref={rootRef}>
        <div className={`tt versus-tt${summary ? ' is-summary' : ''}${group ? ' is-group' : ''}`}>
          {/* The live row ticks on its own while racing, so the clock doesn't re-render the race. */}
          {racing ? (
            <LiveStats
              startedAt={startedAt}
              endedAt={null}
              durationMs={durationMs}
              keystrokeCount={race.typed}
              correctCount={race.correct}
              failCount={race.errors}
            />
          ) : (
            <StatsBar
              timeLeftMs={finished ? 0 : durationMs}
              wpm={mine ? mine.wpm : 0}
              accuracy={mine ? mine.accuracy / 100 : race.accuracy}
              hasTyped={race.typed > 0}
            />
          )}

          {!summary && <WordsDisplay board={race.board} showCursor={racing} selected={race.selected} />}

          {!summary && !group && <PlayerProgress words={words} wordResults={opponent.wordResults ?? ''} />}

          {/* Sidebar: both players' numbers and the chat. */}
          <aside className="versus-side">
            {!summary && group && (
              <PlayerList
                playerIds={players}
                sessionId={sessionId}
                profiles={profiles}
                me={{ typed: race.typed, correct: race.correct, errors: race.errors }}
                others={others}
                leftIds={leftIds}
                racing={racing}
                startedAt={startedAt}
                durationMs={durationMs}
                totalChars={totalChars}
                official={result ? Object.fromEntries(Object.entries(result.results).map(([id, r]) => [id, { wpm: r.wpm, accuracy: r.accuracy }])) : undefined}
                winner={result?.winner ?? null}
              />
            )}
            {!summary && !group && (
            <PlayerCards
              totalChars={totalChars}
              theirProfile={theirProfile}
              myProfile={profileOf(profiles, sessionId)}
              racing={racing}
              startedAt={startedAt}
              durationMs={durationMs}
              me={{ typed: race.typed, correct: race.correct, errors: race.errors }}
              opponent={opponent}
              myOfficial={mine ? { wpm: mine.wpm, accuracy: mine.accuracy } : undefined}
              theirOfficial={theirs ? { wpm: theirs.wpm, accuracy: theirs.accuracy } : undefined}
              winner={!result || result.winner === null ? null : result.winner === sessionId ? 'me' : 'them'}
            />
            )}
            <div data-morph="chat">
              <EmoteChat
                emotes={emotes}
                sessionId={sessionId}
                active={chatLive}
                closed={finished && !chatOpen}
                profiles={profiles}
                canType={textChat && summary && !showDetails && chatOpen}
                onSend={sendChat}
              />
            </div>
          </aside>

          {!summary && (
          <p className="tt-hint">
            {countdown !== null && `Starting in ${countdown}...`}
            {racing && !race.finishedTyping && !group && `${theirProfile.name}: ${opponent.correct} correct / ${opponent.typed} typed`}
            {racing && !race.finishedTyping && group && `${players.length - leftIds.length} players racing`}
            {racing && race.finishedTyping && 'Finished! Waiting for the results...'}
            {!racing && !finished && countdown === null && 'Waiting for the match to start...'}
          </p>
          )}

          {summary && result && (
            <div className="versus-results">
              <h2 className="versus-headline" data-reveal>{headline}</h2>
              {playAgain && (
                <p className={`versus-rematch is-${playAgainTone}`} role="status" data-reveal>
                  {playAgain}
                </p>
              )}
              {group && result.ranking && (
                <RankingList
                  ranking={result.ranking}
                  results={result.results}
                  sessionId={sessionId}
                  profiles={profiles}
                  winner={result.winner}
                  animate={animating}
                  delayMs={NUMBERS_DELAY_MS}
                  durationMs={COUNT_MS}
                />
              )}
              {!group && mine && theirs && (
                <div className="versus-compare" aria-label="Final numbers">
                  <CompareCard side="me" name="You" picture={myPicture} wpm={mine.wpm} accuracy={mine.accuracy} typed={mine.typed}
                    outcome={result.winner === null ? 'draw' : result.winner === sessionId ? 'win' : 'loss'} animate={animating} />
                  <CompareCard side="them" name={theirProfile.name} picture={theirProfile.picture} wpm={theirs.wpm} accuracy={theirs.accuracy} typed={theirs.typed}
                    outcome={result.winner === null ? 'draw' : result.winner === sessionId ? 'loss' : 'win'} animate={animating} />
                </div>
              )}
              {!group && (
                <div className="versus-wordbank" data-reveal><WordBankBox board={race.board} /></div>
              )}
              <p className="versus-more" data-reveal>Press D for the full breakdown.</p>
            </div>
          )}
        </div>
      </div>
    </ScreenLayout>
  );
}

type CompareCardProps = {
  /** Matches the race card that grows into this box (see useMatchEndMorph). */
  side: 'me' | 'them';
  name: string;
  picture: string | null;
  wpm: number;
  accuracy: number;
  typed: number;
  /** Winner: orange. Loser: gray. Draw: both stay brown like the race cards. */
  outcome: 'win' | 'loss' | 'draw';
  /** Count the numbers up from 0 (only right when the match ends). */
  animate: boolean;
};

function CompareCard({ side, name, picture, wpm, accuracy, typed, outcome, animate }: CompareCardProps) {
  const count = { animate, delayMs: NUMBERS_DELAY_MS, durationMs: COUNT_MS };
  return (
    <div className={`versus-compare__card is-${outcome}`}>
      {/* The box's color and border live on this empty layer, so only it changes size while morphing. */}
      <span className="versus-compare__bg" data-morph={`card-${side}`} data-morph-kind="box" aria-hidden="true" />
      <h3 className="versus-compare__name">
        <span className="versus-pfp" data-morph={`pfp-${side}`}><ProfilePicture pictureId={picture} size="md" /></span>
        <span data-morph={`name-${side}`}>{name}</span>
      </h3>
      <div className="versus-compare__numbers" data-morph-fade>
        <span><strong><CountUp value={wpm} {...count} /></strong> WPM</span>
        <span><strong><CountUp value={accuracy} suffix="%" {...count} /></strong> accuracy</span>
        <span><strong><CountUp value={typed} {...count} /></strong> keystrokes</span>
      </div>
    </div>
  );
}
