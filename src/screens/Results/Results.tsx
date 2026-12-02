import { useEffect, useState } from 'react';
import { Navigate, useLocation, useNavigate } from 'react-router';
import { ScreenLayout } from '../../components/ScreenLayout/ScreenLayout';
import { ResultsPanel, type SaveStatus } from '../../features/typing/components/ResultsPanel';
import type { Board } from '../../features/typing/models/Board';
import { supabaseStatsSink } from '../../features/typing/stats/supabaseStatsSink';
import type { TestResult } from '../../features/typing/stats/types';
import { isHighScore, usePreviousBest } from '../../features/typing/stats/usePreviousBest';
import { fetchImprovements, type Improvement } from '../../features/typing/stats/improvements';
import type { LifetimeBigram } from '../../features/typing/stats/bigramLists';
import { fetchBigramHistory } from '../../features/typing/stats/bigramHistory';

/** `board` is optional: without it the Word Bank box is hidden. */
export type ResultsLocationState = {
  result: TestResult;
  board?: Board;
  /** The Time Attack length that was played (P48), shown with the results. */
  lengthSeconds?: number;
  /** The player's bigram averages from before this match, for the Bigrams comparison. */
  lifetimeBigrams?: Record<string, LifetimeBigram>;
};

export default function Results() {
  const navigate = useNavigate();
  const location = useLocation();
  const state = location.state as ResultsLocationState | null;
  const result = state?.result;
  const [improvements, setImprovements] = useState<Improvement[]>([]);

  // save the result and track whether it worked.
  const [save, setSave] = useState<{
    result: TestResult;
    status: SaveStatus;
  } | null>(null);

  useEffect(() => {
    if (!result) return;
    supabaseStatsSink.saveResult(result).then(
      () => {
        setSave({ result, status: 'saved' });
        fetchImprovements(result.completedAt).then(setImprovements, console.error);
      },
      (error: unknown) => {
        console.error('[stats] failed to save result', error);
        setSave({ result, status: 'error' });
      },
    );
  }, [result]);

  const saveStatus: SaveStatus = save && save?.result === result ? save.status : 'saving';

  // Best earlier Time Attack WPM, for the "New high score!" celebration.
  // TODO(server): compare per length once results are saved with their length (see timeAttackLength.ts).
  const previousBest = usePreviousBest(result);

  // Opened directly (no test was just played): send them to take one.
  if (!result) return <Navigate to="/solo/time-attack" replace />;

  return (
    <ScreenLayout title="Results" showBack={false}>
      <ResultsPanel
        result={result}
        board={state?.board}
        saveStatus={saveStatus}
        improvements={improvements}
        onRestart={() => navigate('/solo/time-attack', { replace: true })}
        onMenu={() => navigate('/solo')}
        highScore={result ? isHighScore(result.wpm, previousBest) : false}
        lengthSeconds={state?.lengthSeconds}
        lifetimeBigrams={state?.lifetimeBigrams}
        loadBigramHistory={fetchBigramHistory}
      />
    </ScreenLayout>
  );
}
