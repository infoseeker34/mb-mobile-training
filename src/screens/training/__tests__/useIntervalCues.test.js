import { Platform } from 'react-native';
import { renderHook, act } from '@testing-library/react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Speech from 'expo-speech';
import * as Haptics from 'expo-haptics';
import useIntervalCues from '../useIntervalCues';
import { vibrate } from '../vibrate';
import { setVibrate, removeVibrate, restoreWebGlobals } from '../__fixtures__/webGlobals';

jest.mock('@react-native-async-storage/async-storage', () =>
  require('@react-native-async-storage/async-storage/jest/async-storage-mock')
);
jest.mock('expo-speech', () => ({
  speak: jest.fn(),
  stop: jest.fn(),
  getAvailableVoicesAsync: jest.fn(),
}));

// expo-speech's web functions are async: with no speechSynthesis they reject, they don't throw.
const rejectLikeWeb = () => Promise.reject(new TypeError("Cannot read properties of undefined (reading 'speak')"));
const unhandled = [];
const onUnhandled = (reason) => unhandled.push(reason);
const flushRejections = async () => { await new Promise((r) => setImmediate(r)); };
jest.mock('expo-haptics', () => ({
  impactAsync: jest.fn().mockResolvedValue(undefined),
  ImpactFeedbackStyle: { Heavy: 'heavy' },
}));

const log = [];
const makePlayer = (name) => ({
  name,
  volume: 1,
  seekTo: jest.fn(),
  pause: jest.fn(() => log.push(`${name}.pause`)),
  play: jest.fn(function play() { log.push(`${name}.play@${this.volume}`); }),
});
let players;

const clockOf = (kind, round, remainingMs) => ({ phase: { kind, round }, round, remainingMs });
const mountCues = async ({ voices = [{ identifier: 'v' }] } = {}) => {
  Speech.getAvailableVoicesAsync.mockResolvedValue(voices);
  const view = renderHook(() => useIntervalCues(players));
  await act(async () => {});
  return view;
};
const advance = (ms) => act(async () => { jest.advanceTimersByTime(ms); });
const played = (name) => players[name].play.mock.calls.length;

beforeEach(() => {
  jest.useFakeTimers();
  log.length = 0;
  players = { tick: makePlayer('tick'), go: makePlayer('go'), rest: makePlayer('rest'), complete: makePlayer('complete') };
  Speech.speak.mockReset().mockImplementation(() => log.push('speak'));
  Speech.stop.mockReset().mockImplementation(() => log.push('stop'));
  Haptics.impactAsync.mockClear();
  AsyncStorage.clear();
  Platform.OS = 'ios';
});
afterEach(() => {
  jest.useRealTimers();
  restoreWebGlobals();
});

describe('ticks (AC-1)', () => {
  it.each(['getReady', 'work', 'rest'])('AC-1: a tick at 3, 2 and 1 s left in a %s phase, none at 4 s', async (kind) => {
    const { result } = await mountCues();
    [4000, 3000, 2000, 1000].forEach((ms) => result.current.onSecondChange(clockOf(kind, 1, ms)));
    expect(played('tick')).toBe(3);
  });

  it('AC-1: a tick seeks to the start so it can repeat each second', async () => {
    const { result } = await mountCues();
    result.current.onSecondChange(clockOf('work', 1, 2500));
    expect(players.tick.seekTo).toHaveBeenCalledWith(0);
  });
});

describe('go and rest sounds (AC-2, AC-3)', () => {
  it('AC-2: work start plays go only; rest start plays rest only; neither plays the tick', async () => {
    const { result } = await mountCues();
    result.current.onPhaseChange(clockOf('work', 1, 30000));
    expect([played('go'), played('rest'), played('tick')]).toEqual([1, 0, 0]);
    result.current.onPhaseChange(clockOf('rest', 1, 30000));
    expect([played('go'), played('rest'), played('tick')]).toEqual([1, 1, 0]);
  });

  it('AC-2: get ready makes no go or rest sound, and a zero-length get ready is silent', async () => {
    const { result } = await mountCues();
    result.current.onPhaseChange(clockOf('getReady', 1, 5000));
    result.current.onPhaseChange(clockOf('getReady', 1, 0));
    expect([played('go'), played('rest'), played('complete')]).toEqual([0, 0, 0]);
    expect(Haptics.impactAsync).not.toHaveBeenCalled();
  });

  it('AC-3: the end of the last work phase plays no rest or go sound, and drops a waiting utterance', async () => {
    const { result } = await mountCues();
    result.current.onPhaseChange(clockOf('work', 3, 30000));
    result.current.onDone();
    await advance(1000);
    expect([played('rest'), played('go')]).toEqual([0, 1]);
    expect(Speech.speak).not.toHaveBeenCalled();
  });
});

describe('voice (AC-4, AC-12)', () => {
  it('AC-4: work start says "Round 2, go" after the sound, and stops speech first', async () => {
    const { result } = await mountCues();
    result.current.onPhaseChange(clockOf('work', 2, 30000));
    await advance(1000);
    expect(log.filter((l) => !l.startsWith('go.pause'))).toEqual(['go.play@1', 'stop', 'speak']);
    expect(Speech.speak).toHaveBeenCalledWith('Round 2, go', expect.any(Object));
  });

  it('AC-4: rest start says "Rest"', async () => {
    const { result } = await mountCues();
    result.current.onPhaseChange(clockOf('rest', 1, 30000));
    await advance(1000);
    expect(Speech.speak).toHaveBeenCalledWith('Rest', expect.any(Object));
  });

  it('AC-4: no utterance starts within 1 s of the next tick (a 4 s rest is silent)', async () => {
    const { result } = await mountCues();
    result.current.onPhaseChange(clockOf('rest', 1, 4000));
    await advance(2000);
    expect(Speech.speak).not.toHaveBeenCalled();
    expect(played('rest')).toBe(1);
  });

  it('AC-4: a new phase cancels an utterance that has not started yet', async () => {
    const { result } = await mountCues();
    result.current.onPhaseChange(clockOf('work', 1, 30000));
    result.current.onPhaseChange(clockOf('rest', 1, 30000));
    await advance(1000);
    expect(Speech.speak).toHaveBeenCalledTimes(1);
    expect(Speech.speak).toHaveBeenCalledWith('Rest', expect.any(Object));
  });

  it('AC-12: with voice off no utterance is spoken, sound and buzz still happen', async () => {
    const { result } = await mountCues();
    await act(async () => { result.current.toggleVoice(); });
    Speech.speak.mockClear();
    result.current.onPhaseChange(clockOf('work', 1, 30000));
    await advance(1000);
    expect(Speech.speak).not.toHaveBeenCalled();
    expect(played('go')).toBe(1);
    expect(Haptics.impactAsync).toHaveBeenCalledTimes(1);
  });
});

describe('voice toggle and preference (AC-5, AC-6)', () => {
  it('AC-6: defaults to on and stores the choice under training.voiceCues', async () => {
    const { result } = await mountCues();
    expect(result.current.voiceOn).toBe(true);
    await act(async () => { result.current.toggleVoice(); });
    expect(result.current.voiceOn).toBe(false);
    expect(await AsyncStorage.getItem('training.voiceCues')).toBe('false');
  });

  it('AC-6: a stored off holds in the next session', async () => {
    await AsyncStorage.setItem('training.voiceCues', 'false');
    const { result } = await mountCues();
    expect(result.current.voiceOn).toBe(false);
  });

  it('AC-5: switching voice off stops speech at once', async () => {
    const { result } = await mountCues();
    Speech.stop.mockClear();
    await act(async () => { result.current.toggleVoice(); });
    expect(Speech.stop).toHaveBeenCalled();
  });

  it('AC-6: an unreadable store leaves voice on and does not throw', async () => {
    jest.spyOn(AsyncStorage, 'getItem').mockRejectedValueOnce(new Error('disk'));
    const { result } = await mountCues();
    expect(result.current.voiceOn).toBe(true);
  });
});

describe('speech availability (AC-11)', () => {
  it('AC-11: native with voices -> available', async () => {
    const { result } = await mountCues({ voices: [{ identifier: 'v' }] });
    expect(result.current.speechAvailable).toBe(true);
  });

  it('AC-11: native with no voices -> unavailable, sounds still play, nothing spoken', async () => {
    const { result } = await mountCues({ voices: [] });
    expect(result.current.speechAvailable).toBe(false);
    result.current.onPhaseChange(clockOf('work', 1, 30000));
    await advance(1000);
    expect(played('go')).toBe(1);
    expect(Speech.speak).not.toHaveBeenCalled();
  });

  it('AC-11: web without speechSynthesis -> unavailable', async () => {
    Platform.OS = 'web';
    delete global.speechSynthesis;
    const { result } = await mountCues();
    expect(result.current.speechAvailable).toBe(false);
  });

  it('AC-11: web with speechSynthesis -> available', async () => {
    Platform.OS = 'web';
    global.speechSynthesis = {};
    const { result } = await mountCues();
    expect(result.current.speechAvailable).toBe(true);
  });

  it('AC-11: a failing voice lookup counts as unavailable', async () => {
    Speech.getAvailableVoicesAsync.mockRejectedValueOnce(new Error('no tts'));
    const view = renderHook(() => useIntervalCues(players));
    await act(async () => {});
    expect(view.result.current.speechAvailable).toBe(false);
  });
});

describe('vibration (AC-7)', () => {
  it('AC-7: each work and rest start buzzes through expo-haptics on native', async () => {
    const { result } = await mountCues();
    result.current.onPhaseChange(clockOf('work', 1, 30000));
    result.current.onPhaseChange(clockOf('rest', 1, 30000));
    expect(Haptics.impactAsync).toHaveBeenCalledTimes(2);
  });

  it('AC-7: on web it uses navigator.vibrate where it exists', () => {
    Platform.OS = 'web';
    const buzz = jest.fn();
    setVibrate(buzz);
    vibrate();
    expect(buzz).toHaveBeenCalledWith(150);
    expect(Haptics.impactAsync).not.toHaveBeenCalled();
  });

  it('AC-7: on web without navigator.vibrate (iPhone Safari) nothing happens and nothing throws', () => {
    Platform.OS = 'web';
    removeVibrate();
    expect(() => vibrate()).not.toThrow();
    expect(Haptics.impactAsync).not.toHaveBeenCalled();
  });

  it('AC-7: a haptics failure is swallowed', () => {
    Haptics.impactAsync.mockRejectedValueOnce(new Error('no engine'));
    expect(() => vibrate()).not.toThrow();
  });
});

describe('priming (AC-8)', () => {
  it('AC-8: prime plays every player silently, pauses it, restores volume, and primes speech', async () => {
    const { result } = await mountCues();
    act(() => { result.current.prime(); });
    Object.values(players).forEach((p) => {
      expect(p.play).toHaveBeenCalledTimes(1);
      expect(p.pause).toHaveBeenCalledTimes(1);
      expect(p.volume).toBe(1);
    });
    expect(log.filter((l) => l.endsWith('.play@0'))).toHaveLength(4);
    expect(Speech.speak).toHaveBeenCalledWith('', expect.any(Object));
  });

  it('AC-8: a player that throws does not stop the others from being primed', async () => {
    players.tick.play.mockImplementation(() => { throw new Error('not loaded'); });
    const { result } = await mountCues();
    expect(() => act(() => { result.current.prime(); })).not.toThrow();
    expect(players.rest.play).toHaveBeenCalled();
  });
});

describe('speech that rejects like the web build (AC-T2)', () => {
  beforeEach(() => {
    unhandled.length = 0;
    process.on('unhandledRejection', onUnhandled);
    Speech.speak.mockImplementation(rejectLikeWeb);
    Speech.stop.mockImplementation(rejectLikeWeb);
    Speech.getAvailableVoicesAsync.mockImplementation(rejectLikeWeb);
  });
  afterEach(() => process.off('unhandledRejection', onUnhandled));

  it('AC-T2: where speech is unavailable, mount, prime, a phase change and unmount never call expo-speech or reject', async () => {
    jest.useRealTimers();
    Platform.OS = 'web';
    delete global.speechSynthesis;
    Speech.speak.mockClear();
    Speech.stop.mockClear();
    const view = renderHook(() => useIntervalCues(players));
    await act(async () => {});
    act(() => { view.result.current.prime(); });
    view.result.current.onPhaseChange(clockOf('work', 1, 30000));
    view.result.current.stopSpeech();
    view.unmount();
    await flushRejections();
    expect(Speech.speak).not.toHaveBeenCalled();
    expect(Speech.stop).not.toHaveBeenCalled();
    expect(unhandled).toEqual([]);
  });

  it('AC-T2: where speech exists but rejects, every call is caught', async () => {
    jest.useRealTimers();
    Speech.getAvailableVoicesAsync.mockResolvedValue([{ identifier: 'v' }]);
    const view = renderHook(() => useIntervalCues(players));
    await act(async () => {});
    act(() => { view.result.current.prime(); });
    view.result.current.onPhaseChange(clockOf('work', 1, 30000));
    await new Promise((r) => setTimeout(r, 400));
    view.result.current.toggleVoice();
    view.unmount();
    await flushRejections();
    expect(Speech.speak).toHaveBeenCalled();
    expect(unhandled).toEqual([]);
  });
});

describe('missing capabilities never throw (AC-T2)', () => {
  it('AC-T2: web with speechSynthesis and navigator.vibrate removed, a full run of events', async () => {
    Platform.OS = 'web';
    delete global.speechSynthesis;
    removeVibrate();
    Speech.speak.mockImplementation(() => { throw new Error('no speechSynthesis'); });
    const { result } = await mountCues();
    expect(() => {
      act(() => { result.current.prime(); });
      result.current.onPhaseChange(clockOf('getReady', 1, 5000));
      result.current.onSecondChange(clockOf('getReady', 1, 3000));
      result.current.onPhaseChange(clockOf('work', 1, 30000));
      result.current.onPhaseChange(clockOf('rest', 1, 30000));
      result.current.onDone();
    }).not.toThrow();
    await advance(2000);
  });
});
