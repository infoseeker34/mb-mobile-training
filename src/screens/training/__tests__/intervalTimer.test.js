import fs from 'fs';
import path from 'path';
import { buildSchedule, startClock, clockAt, pause, resume } from '../intervalTimer';

const CFG = { workSeconds: 30, restSeconds: 30, rounds: 3 };
const T0 = 1000; // an arbitrary monotonic start, in ms

describe('buildSchedule', () => {
  it('AC-1: starts with a 5 s get-ready for round 1 whose next phase is work 30 s', () => {
    const s = buildSchedule(CFG);
    expect(s[0]).toMatchObject({ kind: 'getReady', round: 1, durationMs: 5000, startMs: 0, endMs: 5000 });
    expect(s[0].nextPhase).toMatchObject({ kind: 'work', round: 1, durationMs: 30000 });
  });

  it('AC-1: get-ready length can be overridden', () => {
    expect(buildSchedule(CFG, 3)[0].durationMs).toBe(3000);
  });

  it('AC-2: runs get-ready, work 1, rest 1, work 2, rest 2, work 3 with no rest after the last round', () => {
    const s = buildSchedule(CFG);
    expect(s.map((p) => [p.kind, p.round])).toEqual([
      ['getReady', 1], ['work', 1], ['rest', 1], ['work', 2], ['rest', 2], ['work', 3],
    ]);
    expect(s[s.length - 1].nextPhase).toBeNull();
    expect(s[4].nextPhase).toMatchObject({ kind: 'work', round: 3 });
  });

  it('AC-2: a single round has get-ready then work only', () => {
    const s = buildSchedule({ workSeconds: 20, restSeconds: 10, rounds: 1 });
    expect(s.map((p) => p.kind)).toEqual(['getReady', 'work']);
  });

  it('phases are contiguous', () => {
    const s = buildSchedule(CFG);
    s.slice(1).forEach((p, i) => expect(p.startMs).toBe(s[i].endMs));
  });
});

describe('clockAt', () => {
  const schedule = buildSchedule(CFG);

  it('reports get-ready, then work, rest and done at the right moments', () => {
    const st = startClock(schedule, T0);
    expect(clockAt(st, T0)).toMatchObject({ phaseIndex: 0, round: 1, remainingMs: 5000, done: false });
    expect(clockAt(st, T0 + 5000)).toMatchObject({ phaseIndex: 1, round: 1, remainingMs: 30000 });
    expect(clockAt(st, T0 + 36000).phase).toMatchObject({ kind: 'rest', round: 1 });
    const end = T0 + 5000 + 30000 * 3 + 30000 * 2;
    expect(clockAt(st, end - 1)).toMatchObject({ done: false, nextPhase: null });
    expect(clockAt(st, end)).toMatchObject({ done: true, remainingMs: 0, trainedSeconds: 150 });
    expect(clockAt(st, end + 60000)).toMatchObject({ done: true, trainedSeconds: 150 });
  });

  it('AC-3: 10-round 30/30, polled every 100 ms with +-40 ms jitter, stays on time', () => {
    const sched = buildSchedule({ workSeconds: 30, restSeconds: 30, rounds: 10 });
    const st = startClock(sched, T0);
    const planned = 5000 + 10 * 30000 + 9 * 30000;
    let seed = 12345;
    const rand = () => ((seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648);
    const firstSeen = new Map();
    let t = T0;
    let doneAt = null;
    while (doneAt === null && t < T0 + planned + 10000) {
      t += 100 + Math.round((rand() * 2 - 1) * 40);
      const c = clockAt(st, t);
      if (!firstSeen.has(c.phaseIndex)) firstSeen.set(c.phaseIndex, t - T0);
      if (c.done) doneAt = t - T0;
    }
    expect(doneAt).not.toBeNull();
    expect(doneAt - planned).toBeLessThanOrEqual(1000);
    expect(doneAt).toBeGreaterThanOrEqual(planned);
    sched.forEach((p, i) => {
      if (i === 0) return;
      const seen = firstSeen.get(i);
      expect(seen).toBeDefined();
      expect(seen - p.startMs).toBeGreaterThanOrEqual(0);
      expect(seen - p.startMs).toBeLessThanOrEqual(150);
    });
  });

  it('is never ahead of the clock before start', () => {
    const st = startClock(schedule, T0);
    expect(clockAt(st, T0 - 50)).toMatchObject({ phaseIndex: 0, remainingMs: 5000, trainedSeconds: 0 });
  });
});

describe('pause and resume', () => {
  const schedule = buildSchedule(CFG);

  it('AC-4: pausing in work freezes phase, round and remaining; resume continues from the same second', () => {
    const st = startClock(schedule, T0);
    const at = T0 + 5000 + 12000; // 12 s into work 1
    const before = clockAt(st, at);
    const paused = pause(st, at);
    const later = clockAt(paused, at + 60000);
    expect(later).toMatchObject({
      phaseIndex: before.phaseIndex, round: 1, remainingMs: before.remainingMs, paused: true,
    });
    const resumed = resume(paused, at + 60000);
    expect(clockAt(resumed, at + 60000)).toMatchObject({ phaseIndex: 1, remainingMs: 18000, paused: false });
    expect(clockAt(resumed, at + 60000 + 3000).remainingMs).toBe(15000);
  });

  it('AC-4: pausing in rest freezes the rest phase', () => {
    const st = startClock(schedule, T0);
    const at = T0 + 5000 + 30000 + 10000; // 10 s into rest 1
    const paused = pause(st, at);
    const c = clockAt(paused, at + 99999);
    expect(c.phase).toMatchObject({ kind: 'rest', round: 1 });
    expect(c.remainingMs).toBe(20000);
    const r = clockAt(resume(paused, at + 99999), at + 99999 + 20000);
    expect(r.phase).toMatchObject({ kind: 'work', round: 2 });
  });

  it('AC-5: pausing and resuming during get-ready continues get-ready where it stopped', () => {
    const st = startClock(schedule, T0);
    const paused = pause(st, T0 + 2000);
    expect(clockAt(paused, T0 + 50000)).toMatchObject({ phaseIndex: 0, remainingMs: 3000, paused: true });
    const resumed = resume(paused, T0 + 50000);
    expect(clockAt(resumed, T0 + 50000)).toMatchObject({ phaseIndex: 0, remainingMs: 3000 });
    expect(clockAt(resumed, T0 + 53000)).toMatchObject({ phaseIndex: 1, remainingMs: 30000 });
  });

  it('pause and resume are idempotent and do not mutate their input', () => {
    const st = startClock(schedule, T0);
    const frozen = JSON.stringify(st);
    const p1 = pause(st, T0 + 1000);
    expect(JSON.stringify(st)).toBe(frozen);
    expect(pause(p1, T0 + 9000)).toEqual(p1);
    expect(resume(st, T0 + 9000)).toEqual(st);
  });

  it('several pauses add up', () => {
    let st = startClock(schedule, T0);
    st = resume(pause(st, T0 + 1000), T0 + 11000);
    st = resume(pause(st, T0 + 12000), T0 + 22000);
    // 20 s paused in total, so 22 s of wall time is 2 s of active time
    expect(clockAt(st, T0 + 22000).remainingMs).toBe(3000);
  });
});

describe('trainedSeconds', () => {
  const schedule = buildSchedule(CFG);

  it('AC-6: excludes get-ready and paused time', () => {
    let st = startClock(schedule, T0);
    const workStart = T0 + 5000;
    st = pause(st, workStart + 30000);
    st = resume(st, workStart + 30000 + 20000); // a 20 s pause
    const finish = workStart + 20000 + 75000; // 75 s of active time after get-ready ended
    expect(clockAt(st, finish).trainedSeconds).toBe(75);
  });

  it('AC-6: is 0 during get-ready and while paused counts nothing extra', () => {
    const st = startClock(schedule, T0);
    expect(clockAt(st, T0 + 4999).trainedSeconds).toBe(0);
    const paused = pause(st, T0 + 5000 + 10500);
    expect(clockAt(paused, T0 + 999999).trainedSeconds).toBe(10);
  });

  it('counts rest as trained time and is capped at the planned total', () => {
    const st = startClock(schedule, T0);
    expect(clockAt(st, T0 + 5000 + 45000).trainedSeconds).toBe(45);
    expect(clockAt(st, T0 + 5000 + 999999).trainedSeconds).toBe(150);
  });
});

describe('AC-T1: pure module', () => {
  it('imports no React or React Native', () => {
    const src = fs.readFileSync(path.join(__dirname, '..', 'intervalTimer.js'), 'utf8');
    expect(src).not.toMatch(/from\s+['"]react/);
    expect(src).not.toMatch(/require\(\s*['"]react/);
  });

  it('takes now as an argument and defaults to performance.now()', () => {
    const spy = jest.spyOn(performance, 'now').mockReturnValue(5000);
    const st = startClock(buildSchedule(CFG));
    expect(st.startedAt).toBe(5000);
    spy.mockReturnValue(8000);
    expect(clockAt(st).remainingMs).toBe(2000);
    expect(pause(st).pausedAt).toBe(8000);
    spy.mockRestore();
  });
});

describe('plain tasks are unaffected', () => {
  it('buildSchedule returns an empty schedule when there are no intervals, so callers keep the plain path', () => {
    expect(buildSchedule(null)).toEqual([]);
    expect(buildSchedule(undefined)).toEqual([]);
  });
});
