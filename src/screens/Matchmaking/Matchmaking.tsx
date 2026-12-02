import './Matchmaking.css';
import { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router';
import { ScreenLayout } from '../../components/ScreenLayout/ScreenLayout';
import { TypingTest } from '../../features/typing/components/TypingTest';
import type { TestResult } from '../../features/typing/stats/types';
import { startSearch } from '../../net/quickMatch';
import { useQuickMatch } from '../../net/useQuickMatch';

/** How long one practice round lasts while the player waits. */
const PRACTICE_MS = 30_000;

/**
 * P15: waiting screen. Both players leave it together when the second one joins. P37: styled.
 * While the search runs the player can practice with the word bank. Practice is not saved, and
 * a new round starts by itself when one ends. The search keeps running the whole time.
 */
export default function Matchmaking() {
  const navigate = useNavigate();
  const { status } = useQuickMatch();
  const [round, setRound] = useState(0);
  const [lastWpm, setLastWpm] = useState<number | null>(null);

  useEffect(() => {
    void startSearch();
  }, []);

  useEffect(() => {
    if (status === 'countdown' || status === 'racing') {
      navigate('/multiplayer/versus', { replace: true });
    }
  }, [status, navigate]);

  // Passing onFinish stops the test from saving the result or showing its own results panel.
  const roundDone = useCallback((result: TestResult) => {
    setLastWpm(Math.round(result.wpm));
    setRound((r) => r + 1);
  }, []);

  return (
    <ScreenLayout title="Quick Match">
      <div className="matchmaking">
        <section className="matchmaking__status" role="status">
          <h2 className="matchmaking__title">Finding Match...</h2>
          <p className="matchmaking__text">
            Practice while you wait. Esc cancels.
            {lastWpm !== null && ` Last round: ${lastWpm} WPM.`}
          </p>
        </section>
        <TypingTest key={round} durationMs={PRACTICE_MS} onFinish={roundDone} />
      </div>
    </ScreenLayout>
  );
}
