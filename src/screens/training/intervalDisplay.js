/**
 * Words and numbers for interval tasks (IT P3.3). Pure, no React.
 * Wording follows the server's formatIntervalSummary: "30 s", "1 min", "1 min 30 s".
 */

/** The task's intervals if it has usable ones, else null (a plain task, including old servers). */
export function intervalsOf(task) {
  const i = task?.intervals;
  if (!i || typeof i !== 'object') return null;
  const { workSeconds, restSeconds, rounds } = i;
  const ok = Number.isFinite(workSeconds) && workSeconds > 0
    && Number.isFinite(restSeconds) && restSeconds >= 0
    && Number.isInteger(rounds) && rounds > 0;
  return ok ? i : null;
}

/** m:ss, for the countdown and the total. */
export const formatClock = (seconds) => {
  const s = Math.max(0, Math.floor(seconds));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
};

/** "30 s", "1 min", "1 min 30 s". */
export function formatSpan(seconds) {
  if (seconds < 60) return `${seconds} s`;
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return s ? `${m} min ${s} s` : `${m} min`;
}

/** The server's summary, or built from the numbers when an older payload lacks it. */
export const summaryOf = (i) => i.summary || `${i.rounds} × ${formatSpan(i.workSeconds)}, ${formatSpan(i.restSeconds)} rest`;

/** Total time as m:ss; falls back to rounds × work + (rounds - 1) × rest. */
export const totalClockOf = (i) =>
  formatClock(i.totalSeconds ?? i.rounds * i.workSeconds + (i.rounds - 1) * i.restSeconds);

/** "2:30 · 3 × 30 s, 30 s rest", for plan details. */
export const intervalMeta = (i) => `${totalClockOf(i)} · ${summaryOf(i)}`;

/** A reps line that only repeats the intervals (the server's fallback for old builds) is hidden. */
export const visibleReps = (task) => {
  const i = intervalsOf(task);
  return task?.reps && !(i && task.reps === summaryOf(i)) ? task.reps : null;
};

export const PHASE_WORD = { getReady: 'GET READY', work: 'WORK', rest: 'REST' };

/** Spoken once on a phase change (AC-12). */
export function announcementFor(kind, round, rounds) {
  if (kind === 'work') return `Work, round ${round} of ${rounds}`;
  if (kind === 'rest') return 'Rest';
  return 'Get ready';
}

/**
 * The "Next: ..." line. `nextPhase` is the clock's {kind, round, durationMs} or null after the last
 * work phase; then it names the next task or "Finish session".
 */
export function nextLine(nextPhase, nextTaskName) {
  if (!nextPhase) return `Next: ${nextTaskName || 'Finish session'}`;
  const span = formatSpan(Math.round(nextPhase.durationMs / 1000));
  if (nextPhase.kind === 'work') {
    return nextPhase.round > 1 ? `Next: Round ${nextPhase.round} · Work ${span}` : `Next: Work ${span}`;
  }
  return `Next: Rest ${span}`;
}
