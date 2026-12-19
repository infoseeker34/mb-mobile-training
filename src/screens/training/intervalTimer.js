/**
 * Interval clock for rest-interval tasks (work / rest / rounds).
 *
 * Pure functions, no React or React Native. The player screen polls `clockAt` (about every 100 ms)
 * and shows what it returns. The phase is worked out from the start time on every call, never by
 * counting ticks, so the clock cannot drift: the error is the poll interval, not a sum of ticks.
 * Time is in milliseconds from a monotonic clock; every function takes `nowMs` and defaults to
 * `performance.now()` (monotonic on Hermes and in browsers).
 *
 * Typical use:
 *   const schedule = buildSchedule(task.intervals);          // [] for a plain task
 *   let state = startClock(schedule);                        // on Start
 *   const c = clockAt(state);                                // on every poll
 *   state = pause(state); state = resume(state);             // Pause / Resume (and app backgrounded)
 *   clockAt(state).trainedSeconds                            // on Finish
 */

export const GET_READY_SECONDS = 5;

const now = () => performance.now();

const phase = (kind, round, durationMs, startMs) => ({
  kind, // 'getReady' | 'work' | 'rest'
  round,
  durationMs,
  startMs, // offset from the start of the task, paused time excluded
  endMs: startMs + durationMs,
  nextPhase: null,
});

/**
 * @param {{workSeconds: number, restSeconds: number, rounds: number}|null|undefined} intervals
 *   (extra keys such as `summary` are ignored)
 * @param {number} [getReadySeconds=5]
 * @returns {Array<{kind: string, round: number, durationMs: number, startMs: number,
 *   endMs: number, nextPhase: object|null}>} getReady(round 1), work(1), rest(1), ... work(N);
 *   there is no rest after the last round. `nextPhase` is the following entry (or null for the
 *   last). Returns [] when there are no intervals (a plain task).
 */
export function buildSchedule(intervals, getReadySeconds = GET_READY_SECONDS) {
  if (!intervals) return [];
  const { workSeconds, restSeconds, rounds } = intervals;
  const phases = [];
  let at = 0;
  const add = (kind, round, seconds) => {
    const p = phase(kind, round, seconds * 1000, at);
    phases.push(p);
    at = p.endMs;
  };
  add('getReady', 1, getReadySeconds);
  for (let round = 1; round <= rounds; round += 1) {
    add('work', round, workSeconds);
    if (round < rounds) add('rest', round, restSeconds);
  }
  phases.forEach((p, i) => {
    const next = phases[i + 1];
    p.nextPhase = next ? { kind: next.kind, round: next.round, durationMs: next.durationMs } : null;
  });
  return phases;
}

/**
 * Start a clock. State is plain data (safe to keep in a ref or React state):
 * `{schedule, startedAt, pausedAt, pausedMs}`; `pausedAt` is null while running.
 */
export function startClock(schedule, nowMs = now()) {
  return { schedule, startedAt: nowMs, pausedAt: null, pausedMs: 0 };
}

/** Freeze the clock. Pausing a paused clock changes nothing. Returns a new state. */
export function pause(state, nowMs = now()) {
  if (state.pausedAt !== null) return state;
  return { ...state, pausedAt: nowMs };
}

/** Continue from the frozen moment. Resuming a running clock changes nothing. Returns a new state. */
export function resume(state, nowMs = now()) {
  if (state.pausedAt === null) return state;
  return { ...state, pausedAt: null, pausedMs: state.pausedMs + (nowMs - state.pausedAt) };
}

/**
 * Where the clock is at `nowMs`.
 * @returns {{
 *   phaseIndex: number,   // index into the schedule (last index once done)
 *   phase: object,        // the schedule entry: {kind, round, durationMs, startMs, endMs, nextPhase}
 *   round: number,
 *   remainingMs: number,  // left in this phase; 0 when done
 *   nextPhase: object|null, // {kind, round, durationMs} or null (last phase / done)
 *   done: boolean,
 *   paused: boolean,
 *   trainedSeconds: number, // whole seconds of work and rest; get-ready and paused time excluded
 * }}
 */
export function clockAt(state, nowMs = now()) {
  const { schedule, startedAt, pausedAt, pausedMs } = state;
  const effectiveNow = pausedAt !== null ? pausedAt : nowMs;
  const elapsed = Math.max(0, effectiveNow - startedAt - pausedMs);
  const total = schedule[schedule.length - 1].endMs;
  const done = elapsed >= total;
  let phaseIndex = schedule.length - 1;
  if (!done) phaseIndex = schedule.findIndex((p) => elapsed < p.endMs);
  const p = schedule[phaseIndex];
  const getReadyMs = schedule[0].kind === 'getReady' ? schedule[0].endMs : 0;
  const trainedMs = Math.min(Math.max(0, elapsed - getReadyMs), total - getReadyMs);
  return {
    phaseIndex,
    phase: p,
    round: p.round,
    remainingMs: done ? 0 : p.endMs - elapsed,
    nextPhase: done ? null : p.nextPhase,
    done,
    paused: pausedAt !== null,
    trainedSeconds: Math.floor(trainedMs / 1000),
  };
}
