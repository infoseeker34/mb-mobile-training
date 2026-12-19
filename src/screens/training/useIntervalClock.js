/**
 * Runs an interval clock for the player screen (IT P3.3).
 *
 * Polls `clockAt` every 100 ms but sets React state only when what the player sees changes: the
 * phase, the whole second shown, `paused` or `done`. The other cards plug in here:
 *  - `onPhaseChange(clock)` fires once for each phase, including the first (sounds, voice: P3.5);
 *  - `onSecondChange(clock)` fires when the shown second changes (ticks: P3.5);
 *  - `onDone(clock)` fires once when the last phase ends (the screen completes the task);
 *  - `pause()` / `resume()` freeze the clock (Pause button, app in background: P3.4);
 *  - `trainedSeconds()` is the whole seconds of work and rest so far (Finish: P3.4).
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import { buildSchedule, startClock, pause as pauseClock, resume as resumeClock, clockAt } from './intervalTimer';

export const POLL_MS = 100;

const shownKey = (c) => `${c.phaseIndex}|${Math.ceil(c.remainingMs / 1000)}|${c.paused}|${c.done}`;

export default function useIntervalClock({ onDone, onPhaseChange, onSecondChange } = {}) {
  const [clock, setClock] = useState(null);
  const stateRef = useRef(null);
  const pollRef = useRef(null);
  const lastKeyRef = useRef(null);
  const lastPhaseRef = useRef(null);
  const lastSecondRef = useRef(null);
  const callbacks = useRef({});
  callbacks.current = { onDone, onPhaseChange, onSecondChange };

  const clearPoll = () => {
    if (pollRef.current) clearInterval(pollRef.current);
    pollRef.current = null;
  };

  const poll = useCallback(() => {
    const state = stateRef.current;
    if (!state) return;
    const c = clockAt(state);
    const key = shownKey(c);
    if (key === lastKeyRef.current) return;
    const previousKey = lastKeyRef.current;
    lastKeyRef.current = key;
    setClock(c);
    const second = Math.ceil(c.remainingMs / 1000);
    const secondChanged = lastSecondRef.current !== second;
    lastSecondRef.current = second;
    if (lastPhaseRef.current !== c.phaseIndex) {
      lastPhaseRef.current = c.phaseIndex;
      callbacks.current.onPhaseChange?.(c);
    } else if (previousKey && !c.done && secondChanged) {
      // not on a pause or resume: the shown second is the same, so no second tick
      callbacks.current.onSecondChange?.(c);
    }
    if (c.done) {
      clearPoll();
      callbacks.current.onDone?.(c);
    }
  }, []);

  const stop = useCallback(() => {
    clearPoll();
    stateRef.current = null;
    lastKeyRef.current = null;
    lastPhaseRef.current = null;
    lastSecondRef.current = null;
    setClock(null);
  }, []);

  /** Start a clock for `intervals`. Does nothing for a plain task (no schedule). */
  const start = useCallback((intervals) => {
    const schedule = buildSchedule(intervals);
    if (schedule.length === 0) return false;
    clearPoll();
    stateRef.current = startClock(schedule);
    lastKeyRef.current = null;
    lastPhaseRef.current = null;
    lastSecondRef.current = null;
    poll();
    pollRef.current = setInterval(poll, POLL_MS);
    return true;
  }, [poll]);

  const pause = useCallback(() => {
    if (!stateRef.current) return;
    stateRef.current = pauseClock(stateRef.current);
    poll();
  }, [poll]);

  const resume = useCallback(() => {
    if (!stateRef.current) return;
    stateRef.current = resumeClock(stateRef.current);
    poll();
  }, [poll]);

  const trainedSeconds = useCallback(
    () => (stateRef.current ? clockAt(stateRef.current).trainedSeconds : null),
    []
  );

  useEffect(() => clearPoll, []);

  return { clock, start, stop, pause, resume, trainedSeconds };
}
