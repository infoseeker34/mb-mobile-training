import React from 'react';
import { Platform } from 'react-native';
import { render, screen, fireEvent, act, cleanup } from '@testing-library/react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Speech from 'expo-speech';
import * as Haptics from 'expo-haptics';
import { useAudioPlayer } from 'expo-audio';
import ActiveTrainingScreen from '../ActiveTrainingScreen';
import apiClient from '../../../services/api/apiClient';
import { intervalPlan, intervalItem, plainItem } from '../__fixtures__/intervalPlan';
import { removeVibrate, restoreWebGlobals } from '../__fixtures__/webGlobals';

// Each sound file is a distinct token, so a test can tell which player a screen asked for.
jest.mock('../../../assets/sounds/tick.mp3', () => 'tick', { virtual: false });
jest.mock('../../../assets/sounds/go.mp3', () => 'go', { virtual: false });
jest.mock('../../../assets/sounds/rest.mp3', () => 'rest', { virtual: false });
jest.mock('../../../assets/sounds/beep.mp3', () => 'beep', { virtual: false });
jest.mock('@react-native-async-storage/async-storage', () =>
  require('@react-native-async-storage/async-storage/jest/async-storage-mock')
);
jest.mock('expo-speech', () => ({ speak: jest.fn(), stop: jest.fn(), getAvailableVoicesAsync: jest.fn() }));
jest.mock('expo-haptics', () => ({
  impactAsync: jest.fn().mockResolvedValue(undefined),
  ImpactFeedbackStyle: { Heavy: 'heavy' },
}));
jest.mock('expo-keep-awake', () => ({
  activateKeepAwakeAsync: jest.fn().mockResolvedValue(undefined),
  deactivateKeepAwake: jest.fn().mockResolvedValue(undefined),
}));
jest.mock('../../../contexts/BrandThemeContext', () => ({ useBrandColors: () => ({ primary: '#E46617' }) }));
jest.mock('../../../services/api/apiClient', () => ({ __esModule: true, default: { post: jest.fn() } }));
jest.mock('../../../services/api/planApi', () => ({ __esModule: true, default: { getProgramDetails: jest.fn() } }));
jest.mock('@expo/vector-icons', () => {
  const { Text } = require('react-native');
  return { Ionicons: ({ name }) => <Text>{`icon:${name}`}</Text> };
});

const START = { data: { status: 'success', data: { session: { sessionId: 's1' } } } };
let sounds;
const makePlayer = () => ({ volume: 1, seekTo: jest.fn(), play: jest.fn(), pause: jest.fn(), replace: jest.fn(), release: jest.fn() });
const plays = (name) => sounds[name].play.mock.calls.length;

const mount = async (planData) => {
  const view = render(
    <ActiveTrainingScreen route={{ params: { planData } }} navigation={{ goBack: jest.fn() }} />
  );
  await act(async () => {});
  return view;
};
const advance = (ms) => act(async () => { jest.advanceTimersByTime(ms); });
const startTimer = async () => {
  fireEvent.press(screen.getByLabelText('Start timer'));
  await advance(0);
  // The Start tap primes every player with a silent play; count only real cues from here.
  Object.values(sounds).forEach((p) => { p.play.mockClear(); p.pause.mockClear(); });
};

beforeEach(() => {
  jest.useFakeTimers();
  jest.spyOn(console, 'log').mockImplementation(() => {});
  jest.spyOn(console, 'error').mockImplementation(() => {});
  sounds = { tick: makePlayer(), go: makePlayer(), rest: makePlayer(), beep: makePlayer() };
  useAudioPlayer.mockImplementation((source) => sounds[source]);
  Speech.speak.mockClear();
  Speech.stop.mockClear();
  Speech.getAvailableVoicesAsync.mockResolvedValue([{ identifier: 'v' }]);
  Haptics.impactAsync.mockClear();
  AsyncStorage.clear();
  apiClient.post.mockReset();
  apiClient.post.mockImplementation((url) =>
    Promise.resolve(url.endsWith('/complete') ? { data: { status: 'success', data: { totalXP: 5 } } } : START)
  );
});
afterEach(() => {
  cleanup();
  jest.useRealTimers();
  jest.restoreAllMocks();
  Platform.OS = 'ios';
  restoreWebGlobals();
});

describe('interval cues on the screen', () => {
  it('AC-9: the go sound plays on the poll where work starts, within 100 ms of 5 s', async () => {
    await mount(intervalPlan());
    await startTimer();
    await advance(4900);
    expect(plays('go')).toBe(0);
    await advance(100);
    expect(plays('go')).toBe(1);
  });

  it('AC-1: ticks at 3, 2 and 1 s left in get ready, and again in work', async () => {
    await mount(intervalPlan());
    await startTimer();
    await advance(2000);
    expect(plays('tick')).toBe(1);
    await advance(2000);
    expect(plays('tick')).toBe(3);
    await advance(1000 + 26000); // work reaches 4 s left
    expect(plays('tick')).toBe(3);
    await advance(1000);
    expect(plays('tick')).toBe(4);
  });

  it('AC-2: the rest sound plays when rest starts, the go sound for each work start', async () => {
    await mount(intervalPlan());
    await startTimer();
    await advance(5000 + 30000);
    expect([plays('go'), plays('rest')]).toEqual([1, 1]);
    await advance(30000);
    expect([plays('go'), plays('rest')]).toEqual([2, 1]);
  });

  it('AC-3: when the last work ends the complete sound plays, not the rest sound', async () => {
    await mount(intervalPlan([intervalItem()]));
    await startTimer();
    await advance(5000 + 5 * 30000 - 100);
    const beepBefore = plays('beep');
    expect(plays('rest')).toBe(2);
    await advance(200);
    expect(plays('rest')).toBe(2);
    expect(plays('beep')).toBe(beepBefore + 1);
  });

  it('AC-4: voice says "Round 1, go" after the go sound and "Rest" at rest', async () => {
    await mount(intervalPlan());
    await startTimer();
    await advance(5000 + 500);
    expect(Speech.speak).toHaveBeenLastCalledWith('Round 1, go', expect.any(Object));
    await advance(30000);
    expect(Speech.speak).toHaveBeenLastCalledWith('Rest', expect.any(Object));
  });

  it('AC-7: each work and rest start buzzes once (get ready does not)', async () => {
    await mount(intervalPlan());
    await startTimer();
    expect(Haptics.impactAsync).not.toHaveBeenCalled();
    await advance(5000 + 30000);
    expect(Haptics.impactAsync).toHaveBeenCalledTimes(2);
  });

  it('AC-8: the Start tap primes every player and speech, before any phase change', async () => {
    await mount(intervalPlan());
    fireEvent.press(screen.getByLabelText('Start timer'));
    ['tick', 'go', 'rest', 'beep'].forEach((n) => {
      expect(sounds[n].play).toHaveBeenCalled();
      expect(sounds[n].pause).toHaveBeenCalled();
      expect(sounds[n].volume).toBe(1);
    });
    expect(Speech.speak).toHaveBeenCalledWith('', expect.any(Object));
  });

  it('AC-10: the 30 s warning and last-10 s beeps do not play for an interval task', async () => {
    await mount(intervalPlan([intervalItem({ intervals: { workSeconds: 60, restSeconds: 30, rounds: 2, totalSeconds: 150 } })]));
    await startTimer();
    const before = plays('beep');
    await advance(5000 + 55000); // last 10 s of work 1 and more
    expect(plays('beep')).toBe(before);
  });

  it('AC-10: a plain task keeps its 30 s warning beep and has no cue sounds, voice toggle or buzz', async () => {
    await mount(intervalPlan([plainItem({ timeTarget: 1, durationSeconds: 60 })]));
    await startTimer();
    const before = plays('beep');
    await advance(31000);
    expect(plays('beep')).toBeGreaterThan(before);
    expect([plays('tick'), plays('go'), plays('rest')]).toEqual([0, 0, 0]);
    expect(Haptics.impactAsync).not.toHaveBeenCalled();
    expect(Speech.speak).not.toHaveBeenCalledWith(expect.stringMatching(/\S/), expect.anything());
    expect(screen.queryByLabelText('Voice cues')).toBeNull();
  });
});

describe('pausing', () => {
  it('a pause and resume in the last 3 s of a phase does not repeat the tick', async () => {
    await mount(intervalPlan());
    await startTimer();
    await advance(2000); // 3 s left: one tick
    expect(plays('tick')).toBe(1);
    fireEvent.press(screen.getByLabelText('Pause intervals'));
    await advance(500);
    fireEvent.press(screen.getByLabelText('Resume intervals'));
    await advance(100);
    expect(plays('tick')).toBe(1);
    await advance(1000); // 2 s left: the next tick
    expect(plays('tick')).toBe(2);
  });

  it('AC-4: pausing (button or leaving the app) drops a spoken cue that has not started and stops speech', async () => {
    await mount(intervalPlan());
    await startTimer();
    await advance(5000 + 100); // go sound played, "Round 1, go" waits 300 ms
    Speech.stop.mockClear();
    Speech.speak.mockClear();
    fireEvent.press(screen.getByLabelText('Pause intervals'));
    await advance(1000);
    expect(Speech.stop).toHaveBeenCalled();
    expect(Speech.speak).not.toHaveBeenCalled();
  });
});

describe('Voice toggle', () => {
  it('AC-5/AC-12: shown only for an interval task, as a switch labelled "Voice cues", on by default', async () => {
    await mount(intervalPlan());
    const toggle = screen.getByLabelText('Voice cues');
    expect(toggle.props.accessibilityRole).toBe('switch');
    expect(toggle.props.accessibilityState).toEqual(expect.objectContaining({ checked: true }));
    expect(screen.getByText('Voice on')).toBeOnTheScreen();
  });

  it('AC-5: not shown on a plain task', async () => {
    await mount(intervalPlan([plainItem()]));
    expect(screen.queryByLabelText('Voice cues')).toBeNull();
  });

  it('AC-5/AC-6: pressing it turns voice off, stops speech, stores the choice, and sounds continue', async () => {
    await mount(intervalPlan());
    await startTimer();
    Speech.stop.mockClear();
    await act(async () => { fireEvent.press(screen.getByLabelText('Voice cues')); });
    expect(screen.getByText('Voice off')).toBeOnTheScreen();
    expect(screen.getByLabelText('Voice cues').props.accessibilityState).toEqual(expect.objectContaining({ checked: false }));
    expect(Speech.stop).toHaveBeenCalled();
    expect(await AsyncStorage.getItem('training.voiceCues')).toBe('false');
    Speech.speak.mockClear();
    await advance(5000 + 500);
    expect(plays('go')).toBe(1);
    expect(Speech.speak).not.toHaveBeenCalled();
  });

  it('AC-6: a stored off shows "Voice off" in the next session', async () => {
    await AsyncStorage.setItem('training.voiceCues', 'false');
    await mount(intervalPlan());
    expect(screen.getByText('Voice off')).toBeOnTheScreen();
  });

  it('AC-11: with no voices the toggle is not shown but sounds still play', async () => {
    Speech.getAvailableVoicesAsync.mockResolvedValue([]);
    await mount(intervalPlan());
    expect(screen.queryByLabelText('Voice cues')).toBeNull();
    await startTimer();
    await advance(5100);
    expect(plays('go')).toBe(1);
  });
});

describe('web without speech or vibration (AC-T2)', () => {
  it('AC-T2: a full interval task completes with no thrown error and no toggle', async () => {
    Platform.OS = 'web';
    delete global.speechSynthesis;
    removeVibrate();
    await mount(intervalPlan([intervalItem()]));
    expect(screen.queryByLabelText('Voice cues')).toBeNull();
    await startTimer();
    await advance(5000 + 5 * 30000 + 2000);
    await advance(5000);
    expect(screen.getByText('Session done.')).toBeOnTheScreen();
    expect(Haptics.impactAsync).not.toHaveBeenCalled();
  });
});
