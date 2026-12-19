import { renderHook, act } from '@testing-library/react-native';
import useIntervalClock from '../useIntervalClock';

const INTERVALS = { workSeconds: 30, restSeconds: 30, rounds: 3 };
const advance = (ms) => act(async () => { jest.advanceTimersByTime(ms); });

let now;
beforeEach(() => {
  jest.useFakeTimers();
  now = 1000;
  jest.spyOn(performance, 'now').mockImplementation(() => now);
});
afterEach(() => jest.useRealTimers());
// jest's fake timers move setInterval; the clock reads performance.now, so move both
const tick = async (ms) => {
  for (let t = 0; t < ms; t += 100) {
    now += 100;
    await advance(100);
  }
};

describe('useIntervalClock', () => {
  it('AC-6: polls every 100 ms but changes state only when the shown second or phase changes', async () => {
    let renders = 0;
    const { result } = renderHook(() => { renders += 1; return useIntervalClock(); });
    act(() => { result.current.start(INTERVALS); });
    const afterStart = renders;
    await tick(3000);
    // 30 polls, 3 second changes
    expect(renders - afterStart).toBe(3);
  });

  it('reports each phase once, then done once', async () => {
    const onPhaseChange = jest.fn();
    const onDone = jest.fn();
    const { result } = renderHook(() => useIntervalClock({ onPhaseChange, onDone }));
    act(() => { result.current.start(INTERVALS); });
    await tick(5000 + 5 * 30000 + 1000);
    expect(onPhaseChange.mock.calls.map(([c]) => `${c.phase.kind}${c.round}`))
      .toEqual(['getReady1', 'work1', 'rest1', 'work2', 'rest2', 'work3']);
    expect(onDone).toHaveBeenCalledTimes(1);
  });

  it('start does nothing for a plain task', () => {
    const { result } = renderHook(() => useIntervalClock());
    let started;
    act(() => { started = result.current.start(null); });
    expect(started).toBe(false);
    expect(result.current.clock).toBeNull();
  });
});
