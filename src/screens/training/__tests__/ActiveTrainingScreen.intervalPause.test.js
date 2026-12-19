import React from 'react';
import { AccessibilityInfo, AppState } from 'react-native';
import { render, screen, fireEvent, act, cleanup } from '@testing-library/react-native';
import ActiveTrainingScreen from '../ActiveTrainingScreen';
import apiClient from '../../../services/api/apiClient';
import { intervalPlan, intervalItem, plainItem } from '../__fixtures__/intervalPlan';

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

// What POST /sessions/start returns: the snapshot records carry the exact duration for interval items.
const record = (over = {}) => ({
  planTaskId: 'pt-int', taskId: 't-int', timeTarget: 3, xpRate: 10,
  durationSeconds: 150, intervals: { workSeconds: 30, restSeconds: 30, rounds: 3 }, ...over,
});
const startResponse = (records) => ({
  data: { status: 'success', data: { session: { sessionId: 's1', performanceData: records } } },
});
let startReply;
let completeReply;
let appStateListener;

const mount = async (planData) => {
  render(<ActiveTrainingScreen route={{ params: { planData } }} navigation={{ goBack: jest.fn() }} />);
  await act(async () => {});
};
const advance = (ms) => act(async () => { jest.advanceTimersByTime(ms); });
const text = (t) => screen.queryByText(t);
const setAppState = (state) => act(async () => { appStateListener(state); });
// The onPress of the button holding `label`, captured once: calling it twice is two taps that
// land before React re-renders (a fast double tap).
const handlerOf = (label) => {
  let node = screen.getByText(label);
  while (node && !node.props.onPress) node = node.parent;
  return node.props.onPress;
};
const completes = () => apiClient.post.mock.calls.filter(([u]) => u.endsWith('/complete'));
const sentPerformance = () => completes()[0][1].performanceData;
const startIntervals = async (plan = intervalPlan([intervalItem()])) => {
  await mount(plan);
  fireEvent.press(screen.getByLabelText('Start timer'));
  await advance(0);
};

beforeEach(() => {
  jest.useFakeTimers();
  jest.spyOn(console, 'log').mockImplementation(() => {});
  jest.spyOn(console, 'error').mockImplementation(() => {});
  AccessibilityInfo.announceForAccessibility.mockClear?.();
  appStateListener = null;
  jest.spyOn(AppState, 'addEventListener').mockImplementation((type, fn) => {
    if (type === 'change') {
      const previous = appStateListener;
      appStateListener = (s) => { previous?.(s); fn(s); };
    }
    return { remove: jest.fn() };
  });
  startReply = startResponse([record()]);
  completeReply = { data: { status: 'success', data: { totalXP: 5 } } };
  apiClient.post.mockReset();
  apiClient.post.mockImplementation((url) =>
    Promise.resolve(url.endsWith('/complete') ? completeReply : startReply)
  );
});
afterEach(() => {
  cleanup();
  jest.useRealTimers();
  jest.restoreAllMocks();
});

describe('pause and resume', () => {
  it('AC-1: Pause freezes countdown, phase and round and shows "Paused"; Resume continues the same second', async () => {
    await startIntervals();
    await advance(5000 + 10000); // 10 s into round 1 work
    expect(text('0:20')).toBeOnTheScreen();
    fireEvent.press(screen.getByLabelText('Pause intervals'));
    await advance(60000);
    expect(text('0:20')).toBeOnTheScreen();
    expect(text('WORK')).toBeOnTheScreen();
    expect(text('Round 1 of 3')).toBeOnTheScreen();
    expect(text('Paused')).toBeOnTheScreen();
    fireEvent.press(screen.getByLabelText('Resume intervals'));
    expect(text('Paused')).toBeNull();
    await advance(1000);
    expect(text('0:19')).toBeOnTheScreen();
  });

  it('AC-2: pause and resume continue get-ready where it stopped', async () => {
    await startIntervals();
    await advance(2000);
    expect(text('0:03')).toBeOnTheScreen();
    fireEvent.press(screen.getByLabelText('Pause intervals'));
    await advance(20000);
    expect(text('GET READY')).toBeOnTheScreen();
    expect(text('0:03')).toBeOnTheScreen();
    fireEvent.press(screen.getByLabelText('Resume intervals'));
    await advance(3000);
    expect(text('WORK')).toBeOnTheScreen();
  });

  it('AC-11: the button reads "Pause intervals" / "Resume intervals" and pausing announces "Paused"', async () => {
    await startIntervals();
    expect(screen.getByLabelText('Pause intervals')).toBeOnTheScreen();
    expect(screen.queryByLabelText('Pause timer')).toBeNull();
    fireEvent.press(screen.getByLabelText('Pause intervals'));
    expect(AccessibilityInfo.announceForAccessibility).toHaveBeenCalledWith('Paused');
    expect(screen.getByLabelText('Resume intervals')).toBeOnTheScreen();
    expect(screen.queryByLabelText('Resume timer')).toBeNull();
  });

  it('AC-11: Start keeps its label before the task starts', async () => {
    await mount(intervalPlan([intervalItem()]));
    expect(screen.getByLabelText('Start timer')).toBeOnTheScreen();
  });
});

describe('leaving the app', () => {
  it('AC-7: leaving the app pauses in the same phase and second, and returning does not resume', async () => {
    await startIntervals();
    await advance(5000 + 10000);
    await setAppState('background');
    await advance(120000);
    await setAppState('active');
    expect(text('Paused')).toBeOnTheScreen();
    expect(text('WORK')).toBeOnTheScreen();
    expect(text('0:20')).toBeOnTheScreen();
    expect(screen.getByLabelText('Resume intervals')).toBeOnTheScreen();
    fireEvent.press(screen.getByLabelText('Resume intervals'));
    await advance(1000);
    expect(text('0:19')).toBeOnTheScreen();
  });

  it('AC-7: the inactive state (lock, control centre) pauses too, and announces "Paused"', async () => {
    await startIntervals();
    await advance(5000 + 3000);
    await setAppState('inactive');
    expect(text('Paused')).toBeOnTheScreen();
    expect(AccessibilityInfo.announceForAccessibility).toHaveBeenCalledWith('Paused');
  });

  it('AC-7: leaving during get-ready pauses get-ready', async () => {
    await startIntervals();
    await advance(2000);
    await setAppState('background');
    await advance(30000);
    await setAppState('active');
    expect(text('GET READY')).toBeOnTheScreen();
    expect(text('0:03')).toBeOnTheScreen();
    expect(text('Paused')).toBeOnTheScreen();
  });

  it('AC-7: an already paused task stays paused and one Resume tap resumes it', async () => {
    await startIntervals();
    await advance(8000);
    fireEvent.press(screen.getByLabelText('Pause intervals'));
    await setAppState('background');
    await setAppState('active');
    fireEvent.press(screen.getByLabelText('Resume intervals'));
    expect(text('Paused')).toBeNull();
  });

  it('AC-7: leaving before the task has started changes nothing', async () => {
    await mount(intervalPlan([intervalItem()]));
    await setAppState('background');
    await setAppState('active');
    expect(screen.getByLabelText('Start timer')).toBeOnTheScreen();
    fireEvent.press(screen.getByLabelText('Start timer'));
    await advance(0);
    expect(text('GET READY')).toBeOnTheScreen();
    expect(text('Paused')).toBeNull();
  });

  it('AC-7: a plain task keeps today\'s behaviour: leaving the app does not pause it', async () => {
    await mount(intervalPlan([plainItem()]));
    fireEvent.press(screen.getByLabelText('Start timer'));
    await advance(3000);
    await setAppState('background');
    await setAppState('active');
    expect(screen.getByLabelText('Pause timer')).toBeOnTheScreen();
    expect(text('Paused')).toBeNull();
    await advance(2000);
    expect(text('1:55')).toBeOnTheScreen();
  });
});

describe('finishing: time trained and fair steam', () => {
  it('AC-3: all rounds complete sends the full total (2.5 min) and the summary shows steam with the time bonus', async () => {
    await startIntervals();
    await advance(5000 + 5 * 30000 + 3000);
    expect(text('Session done.')).toBeOnTheScreen();
    expect(completes()).toHaveLength(1);
    expect(sentPerformance()[0]).toMatchObject({ completed: true, skipped: false, timeSpent: 2.5 });
    expect(text('+27')).toBeOnTheScreen();
  });

  it('AC-4: Finish 75 s into the rounds (round 2 work) sends 1.25 min and the steam for it', async () => {
    await startIntervals();
    await advance(5000 + 75000);
    expect(text('WORK')).toBeOnTheScreen();
    expect(text('Round 2 of 3')).toBeOnTheScreen();
    fireEvent.press(screen.getByText('Finish'));
    await advance(100);
    expect(sentPerformance()[0]).toMatchObject({ completed: true, timeSpent: 1.25 });
    expect(text('+12')).toBeOnTheScreen();
  });

  it('AC-5: get-ready and paused time are not counted', async () => {
    await startIntervals();
    await advance(5000 + 10000);
    fireEvent.press(screen.getByLabelText('Pause intervals'));
    await advance(45000);
    fireEvent.press(screen.getByLabelText('Resume intervals'));
    await advance(5000);
    fireEvent.press(screen.getByText('Finish'));
    await advance(100);
    expect(sentPerformance()[0].timeSpent).toBe(0.25); // 15 s
  });

  it('AC-5: Finish during get-ready records no time (nothing trained)', async () => {
    await startIntervals();
    await advance(3000);
    fireEvent.press(screen.getByText('Finish'));
    await advance(100);
    expect(sentPerformance()[0].timeSpent).toBe(0);
  });

  it('AC-5: time away from the app does not count', async () => {
    await startIntervals();
    await advance(5000 + 20000);
    await setAppState('background');
    await advance(300000);
    await setAppState('active');
    fireEvent.press(screen.getByLabelText('Resume intervals'));
    fireEvent.press(screen.getByText('Finish'));
    await advance(100);
    expect(sentPerformance()[0].timeSpent).toBeCloseTo(20 / 60, 5);
  });

  it('AC-5: totalTime counts trained time, not get-ready or time paused', async () => {
    await startIntervals();
    await advance(5000 + 70000);
    fireEvent.press(screen.getByLabelText('Pause intervals'));
    await advance(600000);
    fireEvent.press(screen.getByLabelText('Resume intervals'));
    fireEvent.press(screen.getByText('Finish'));
    await advance(100);
    expect(completes()[0][1].totalTime).toBe(2); // 70 s trained, rounded up to whole minutes
  });

  it('AC-9: the steam uses the exact duration from the session-start record, not timeTarget', async () => {
    startReply = startResponse([record({ durationSeconds: 100 })]);
    await startIntervals(intervalPlan([intervalItem({ durationSeconds: 150 })]));
    await advance(5000 + 100000);
    fireEvent.press(screen.getByText('Finish'));
    await advance(100);
    // 100 s is the whole duration of that record: 16 + 1 bonus
    expect(text('+17')).toBeOnTheScreen();
  });

  it('AC-9: a record without durationSeconds keeps the whole-minute rule', async () => {
    startReply = startResponse([{ planTaskId: 'pt-int', taskId: 't-int', timeTarget: 3, xpRate: 10 }]);
    await startIntervals();
    await advance(5000 + 100000);
    fireEvent.press(screen.getByText('Finish'));
    await advance(100);
    // 100 s of a 3 min target: 16, no bonus
    expect(text('+16')).toBeOnTheScreen();
  });

  it('AC-9: the server\'s total wins once it arrives', async () => {
    completeReply = { data: { status: 'success', data: { session: { totalXP: 31 } } } };
    await startIntervals();
    await advance(5000 + 75000);
    fireEvent.press(screen.getByText('Finish'));
    await advance(100);
    expect(text('+31')).toBeOnTheScreen();
  });

  it('AC-10: a repeated completion of the same session sends one request and does not change the steam shown', async () => {
    completeReply = { data: { status: 'success', data: { session: { totalXP: 27 } } } };
    await startIntervals();
    await advance(5000 + 5 * 30000 + 3000);
    expect(text('+27')).toBeOnTheScreen();
    // The same session finishing again (e.g. the screen re-rendering after completion) is replayed
    // by the server; the app does not send it again and keeps the steam it shows.
    completeReply = { data: { status: 'success', data: { session: { totalXP: 0 } } } };
    await advance(5000);
    expect(completes()).toHaveLength(1);
    expect(text('+27')).toBeOnTheScreen();
  });

  it('Regression: a plain task still records minutes from the countdown and has no interval fields', async () => {
    await mount(intervalPlan([plainItem()]));
    fireEvent.press(screen.getByLabelText('Start timer'));
    await advance(60000);
    fireEvent.press(screen.getByText('Finish'));
    await advance(100);
    expect(sentPerformance()[0]).toMatchObject({ completed: true, timeSpent: 1 });
  });
});

describe('skip and double taps', () => {
  it('AC-6: Skip at any point earns no steam and is recorded as skipped', async () => {
    await startIntervals(intervalPlan([intervalItem(), plainItem()]));
    await advance(5000 + 40000);
    fireEvent.press(screen.getByText('Skip'));
    await advance(100);
    expect(text('Task 2/2')).toBeOnTheScreen();
    await advance(500); // past the double-tap guard (IT P5.4)
    fireEvent.press(screen.getByText('Skip'));
    await advance(100);
    expect(sentPerformance()[0]).toMatchObject({ completed: false, skipped: true });
    expect(text('+0')).toBeOnTheScreen();
  });

  it('AC-6: Skip while paused ends the task and the next task starts clean', async () => {
    await startIntervals(intervalPlan([intervalItem(), plainItem()]));
    await advance(5000 + 10000);
    fireEvent.press(screen.getByLabelText('Pause intervals'));
    fireEvent.press(screen.getByText('Skip'));
    await advance(100);
    expect(text('Task 2/2')).toBeOnTheScreen();
    expect(text('Paused')).toBeNull();
    expect(screen.getByLabelText('Start timer')).toBeOnTheScreen();
  });

  it('AC-8: Finish tapped twice ends the task once', async () => {
    await startIntervals(intervalPlan([intervalItem(), plainItem()]));
    await advance(5000 + 40000);
    const finish = handlerOf('Finish');
    act(() => { finish(); finish(); });
    await advance(100);
    expect(text('Task 2/2')).toBeOnTheScreen();
    expect(text('Task 3/2')).toBeNull();
  });

  it('AC-8: Skip tapped twice skips once', async () => {
    await startIntervals(intervalPlan([intervalItem(), plainItem()]));
    await advance(5000 + 10000);
    const skip = handlerOf('Skip');
    act(() => { skip(); skip(); });
    await advance(100);
    expect(text('Task 2/2')).toBeOnTheScreen();
  });

  it('AC-8: Finish at the moment the task ends on its own sends one completion with the full total', async () => {
    await startIntervals();
    await advance(5000 + 5 * 30000 - 20);
    fireEvent.press(screen.getByText('Finish'));
    await advance(300);
    expect(completes()).toHaveLength(1);
    expect(sentPerformance()[0].timeSpent).toBeCloseTo(2.5, 1);
  });
});
