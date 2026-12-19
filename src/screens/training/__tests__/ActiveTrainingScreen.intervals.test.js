import React from 'react';
import { AccessibilityInfo, Platform } from 'react-native';
import { render, screen, fireEvent, act, cleanup } from '@testing-library/react-native';
import ActiveTrainingScreen from '../ActiveTrainingScreen';
import apiClient from '../../../services/api/apiClient';
import Colors from '../../../constants/Colors';
import { contrastRatio } from '../../../services/utils/contrast';
import { intervalPlan, intervalItem, plainItem, INTERVALS_3x30 } from '../__fixtures__/intervalPlan';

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

const mount = async (planData) => {
  const view = render(
    <ActiveTrainingScreen route={{ params: { planData } }} navigation={{ goBack: jest.fn() }} />
  );
  await act(async () => {});
  return view;
};
const advance = (ms) => act(async () => { jest.advanceTimersByTime(ms); });
const text = (t) => screen.queryByText(t);
const flat = (style) => Object.assign({}, ...[].concat(style).flat(Infinity).filter(Boolean));

beforeEach(() => {
  jest.useFakeTimers();
  jest.spyOn(console, 'log').mockImplementation(() => {});
  jest.spyOn(console, 'error').mockImplementation(() => {});
  apiClient.post.mockReset();
  apiClient.post.mockImplementation((url) =>
    Promise.resolve(url.endsWith('/complete') ? { data: { status: 'success', data: { totalXP: 5 } } } : START)
  );
});
afterEach(() => {
  cleanup();
  jest.useRealTimers();
  jest.restoreAllMocks();
});

describe('interval task before Start', () => {
  it('AC-1: shows the summary and 2:30 instead of "3 min", with the hint', async () => {
    await mount(intervalPlan());
    expect(text('3 × 30 s, 30 s rest')).toBeOnTheScreen();
    expect(text('2:30')).toBeOnTheScreen();
    expect(text('3 min')).toBeNull();
    expect(text('Start the timer to earn steam for this task.')).toBeOnTheScreen();
  });

  it('AC-T1: a reps line equal to intervals.summary is not shown twice; other reps still show', async () => {
    const first = await mount(intervalPlan([intervalItem()]));
    expect(screen.getAllByText('3 × 30 s, 30 s rest')).toHaveLength(1);
    first.unmount();
    await mount(intervalPlan([intervalItem({ reps: '10 each foot' })]));
    expect(text('10 each foot')).toBeOnTheScreen();
  });
});

describe('interval task running', () => {
  const start = async () => {
    await mount(intervalPlan());
    fireEvent.press(screen.getByLabelText('Start timer'));
    await advance(0);
  };

  it('AC-2: Start shows GET READY counting down 5 s, Round 1 of 3 and Next: Work 30 s', async () => {
    await start();
    expect(text('GET READY')).toBeOnTheScreen();
    expect(text('0:05')).toBeOnTheScreen();
    expect(text('Round 1 of 3')).toBeOnTheScreen();
    expect(text('Next: Work 30 s')).toBeOnTheScreen();
    await advance(2000);
    expect(text('0:03')).toBeOnTheScreen();
  });

  it('AC-3: work phase shows WORK, the round, m:ss and Next: Rest 30 s', async () => {
    await start();
    await advance(5000 + 30000 + 30000 + 1000); // get ready, work 1, rest 1, 1 s into work 2
    expect(text('WORK')).toBeOnTheScreen();
    expect(text('Round 2 of 3')).toBeOnTheScreen();
    expect(text('0:29')).toBeOnTheScreen();
    expect(text('Next: Rest 30 s')).toBeOnTheScreen();
  });

  it('AC-4: rest phase shows REST, the same round and Next: Round 3 · Work 30 s', async () => {
    await start();
    await advance(5000 + 30000 + 30000 + 30000 + 2000); // 2 s into rest 2
    expect(text('REST')).toBeOnTheScreen();
    expect(text('Round 2 of 3')).toBeOnTheScreen();
    expect(text('0:28')).toBeOnTheScreen();
    expect(text('Next: Round 3 · Work 30 s')).toBeOnTheScreen();
  });

  it('AC-5: the last work names the next task, or Finish session for the last task', async () => {
    await start();
    await advance(5000 + 4 * 30000 + 1000); // work 3
    expect(text('Round 3 of 3')).toBeOnTheScreen();
    expect(text('Next: Form Shooting')).toBeOnTheScreen();
    expect(text('Next: Rest 30 s')).toBeNull();
  });

  it('AC-5: Next: Finish session on the last task', async () => {
    await mount(intervalPlan([intervalItem()]));
    fireEvent.press(screen.getByLabelText('Start timer'));
    await advance(5000 + 4 * 30000 + 1000);
    expect(text('Next: Finish session')).toBeOnTheScreen();
  });

  it('AC-6: the next phase starts at once, with no gap, and 1 s changes show at once', async () => {
    await start();
    await advance(5000 - 100);
    expect(text('GET READY')).toBeOnTheScreen();
    await advance(100);
    expect(text('WORK')).toBeOnTheScreen();
    expect(text('0:30')).toBeOnTheScreen();
  });

  it('AC-7: when the last work ends the task completes through the end path and the session moves on', async () => {
    await start();
    await advance(5000 + 5 * 30000 + 100);
    await advance(1500);
    expect(text('Task 2/2')).toBeOnTheScreen();
    expect(text('GET READY')).toBeNull();
  });

  it('AC-7: finishing the last task ends the session once', async () => {
    await mount(intervalPlan([intervalItem()]));
    fireEvent.press(screen.getByLabelText('Start timer'));
    await advance(5000 + 5 * 30000 + 2000);
    await advance(5000);
    expect(text('Session done.')).toBeOnTheScreen();
    const completes = apiClient.post.mock.calls.filter(([u]) => u.endsWith('/complete'));
    expect(completes).toHaveLength(1);
  });

  it('AC-9: the old countdown does not run for an interval task', async () => {
    await start();
    expect(text('Time Remaining')).toBeNull();
  });

  it('Pause button freezes the interval clock and Resume continues it', async () => {
    await start();
    await advance(2000);
    fireEvent.press(screen.getByLabelText('Pause intervals'));
    await advance(10000);
    expect(text('0:03')).toBeOnTheScreen();
    fireEvent.press(screen.getByLabelText('Resume intervals'));
    await advance(1000);
    expect(text('0:02')).toBeOnTheScreen();
  });
});

describe('colours (decided Q1 (a))', () => {
  const panel = () => flat(screen.getByTestId('interval-panel').props.style);
  const word = () => flat(screen.getByTestId('interval-phase').props.style);
  const start = async () => {
    await mount(intervalPlan());
    fireEvent.press(screen.getByLabelText('Start timer'));
    await advance(0);
  };

  it('AC-11: WORK is Firebox Orange with Coal Black text', async () => {
    await start();
    await advance(5100);
    expect(panel().backgroundColor).toBe(Colors.palette.fireboxOrange);
    expect(word().color).toBe(Colors.palette.coalBlack);
  });

  it('AC-11: REST is Iron with Steam White text', async () => {
    await start();
    await advance(35100);
    expect(text('REST')).toBeOnTheScreen();
    expect(panel().backgroundColor).toBe(Colors.palette.iron);
    expect(word().color).toBe(Colors.palette.steamWhite);
  });

  it('AC-11: GET READY is Iron with an orange outline', async () => {
    await start();
    expect(panel().backgroundColor).toBe(Colors.palette.iron);
    expect(panel().borderColor).toBe(Colors.palette.fireboxOrange);
    expect(panel().borderWidth).toBeGreaterThan(0);
    expect(word().color).toBe(Colors.palette.steamWhite);
  });

  it.each([
    ['work', 'work', 'onWork'],
    ['rest', 'rest', 'onRest'],
    ['getReady', 'getReady', 'onGetReady'],
  ])('AC-11: %s text meets 4.5:1 on its panel', (_n, bg, fg) => {
    expect(contrastRatio(Colors[fg], Colors[bg])).toBeGreaterThanOrEqual(4.5);
  });
});

describe('accessibility', () => {
  const start = async () => {
    await mount(intervalPlan());
    fireEvent.press(screen.getByLabelText('Start timer'));
    await advance(0);
  };

  it('AC-12: the phase line is a polite live region and the countdown is not', async () => {
    await start();
    expect(screen.getByTestId('interval-phase').props.accessibilityLiveRegion).toBe('polite');
    expect(screen.getByTestId('interval-countdown').props.accessibilityLiveRegion).toBeUndefined();
  });

  describe('on iOS', () => {
    const original = Platform.OS;
    beforeEach(() => {
      Platform.OS = 'ios';
      // React Native's jest setup already mocks it, so the same fn is reused: clear earlier calls.
      jest.spyOn(AccessibilityInfo, 'announceForAccessibility').mockClear();
    });
    afterEach(() => { Platform.OS = original; });

    it('AC-12: each phase change is announced once; seconds are not', async () => {
      await start();
      const spy = AccessibilityInfo.announceForAccessibility;
      expect(spy.mock.calls.map(([t]) => t)).toEqual(['Get ready']);
      await advance(3000);
      expect(spy).toHaveBeenCalledTimes(1);
      await advance(2000);
      expect(spy.mock.calls.map(([t]) => t)).toEqual(['Get ready', 'Work, round 1 of 3']);
      await advance(30000);
      expect(spy.mock.calls.map(([t]) => t).pop()).toBe('Rest');
      await advance(30000);
      expect(spy.mock.calls.map(([t]) => t).pop()).toBe('Work, round 2 of 3');
    });
  });
});

describe('plain tasks are unchanged (regression)', () => {
  it('AC-9: a plain task shows "<n> min", counts down in seconds and shows no interval panel', async () => {
    await mount(intervalPlan([plainItem()]));
    expect(text('2 min')).toBeOnTheScreen();
    fireEvent.press(screen.getByLabelText('Start timer'));
    await advance(1000);
    expect(text('Time Remaining')).toBeOnTheScreen();
    expect(text('1:59')).toBeOnTheScreen();
    expect(screen.queryByTestId('interval-panel')).toBeNull();
    expect(text('GET READY')).toBeNull();
  });

  it('AC-9: a task with intervals null or missing is plain', async () => {
    const { intervals, ...noKey } = plainItem();
    await mount(intervalPlan([noKey]));
    expect(text('2 min')).toBeOnTheScreen();
    expect(INTERVALS_3x30.rounds).toBe(3);
  });
});
