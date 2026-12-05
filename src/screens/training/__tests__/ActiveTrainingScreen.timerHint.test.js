import React from 'react';
import { StyleSheet } from 'react-native';
import { render, screen, fireEvent, act, within } from '@testing-library/react-native';
import ActiveTrainingScreen from '../ActiveTrainingScreen';
import TrainingScreen from '../TrainingScreen';
import apiClient from '../../../services/api/apiClient';
import planApi from '../../../services/api/planApi';

jest.mock('../../../contexts/BrandThemeContext', () => ({ useBrandColors: () => ({ primary: '#E46617' }) }));
jest.mock('../../../services/api/apiClient', () => ({
  __esModule: true,
  default: { post: jest.fn() },
}));
jest.mock('../../../services/api/planApi', () => ({
  __esModule: true,
  default: { getProgramDetails: jest.fn(), browsePrograms: jest.fn() },
}));
jest.mock('../../../services/api/sessionApi', () => ({
  __esModule: true,
  default: { getSessionHistory: jest.fn() },
}));
jest.mock('../../../services/api/progressApi', () => ({
  __esModule: true,
  default: { getPlayerProgress: jest.fn(), getStreakData: jest.fn() },
}));
jest.mock('../../../services/api/teamApi', () => ({
  __esModule: true,
  default: { getTeams: jest.fn() },
}));
jest.mock('../../../services/api/assignmentApi', () => ({
  __esModule: true,
  default: { createAssignment: jest.fn(), checkProgramAssignment: jest.fn() },
}));
jest.mock('../../../contexts/AuthContext', () => ({
  useAuth: () => ({ user: { userId: 'user-me', role: 'player' } }),
}));
jest.mock('expo-linear-gradient', () => ({ LinearGradient: 'LinearGradient' }));
jest.mock('@expo/vector-icons', () => {
  const { Text } = require('react-native');
  return { Ionicons: ({ name }) => <Text>{`icon:${name}`}</Text> };
});

const item = (over = {}) => ({
  taskId: 't1',
  planTaskId: 'pt1',
  name: 'Form Shooting',
  timeTarget: 2,
  xpPerMinute: 10,
  primaryVideoUrl: null,
  ...over,
});
const makePlan = (tasks, over = {}) => ({ programId: 'plan-1', name: 'Plan', difficulty: 'medium', tasks, ...over });
const START = { data: { status: 'success', data: { session: { sessionId: 's1' } } } };

let completeResult;
const completeCalls = () => apiClient.post.mock.calls.filter(([url]) => url.endsWith('/complete'));
const completeBody = () => completeCalls()[0][1];

const deferred = () => {
  let resolve, reject;
  const promise = new Promise((res, rej) => { resolve = res; reject = rej; });
  return { promise, resolve, reject };
};

const mount = async (planData, extra = {}) => {
  const view = render(
    <ActiveTrainingScreen route={{ params: { planData, ...extra } }} navigation={{ goBack: jest.fn() }} />
  );
  await act(async () => {});
  return view;
};

const tick = (seconds) => {
  for (let i = 0; i < seconds; i++) act(() => { jest.advanceTimersByTime(1000); });
};
const press = (text) => fireEvent.press(screen.getByText(text));
const play = () => press('icon:play');
const flush = () => act(async () => { jest.advanceTimersByTime(2000); });

// Train the current item for `seconds`, then Finish (or Skip) it.
const train = (seconds, button = 'Finish') => {
  play();
  tick(seconds);
  press(button);
};

beforeEach(() => {
  jest.useFakeTimers();
  jest.spyOn(console, 'log').mockImplementation(() => {});
  jest.spyOn(console, 'error').mockImplementation(() => {});
  completeResult = Promise.resolve({ data: { status: 'success', data: { session: { sessionId: 's1' } } } });
  apiClient.post.mockReset();
  apiClient.post.mockImplementation((url) => (url.endsWith('/complete') ? (typeof completeResult === 'function' ? completeResult() : completeResult) : Promise.resolve(START)));
  planApi.getProgramDetails.mockReset();
});
afterEach(() => {
  jest.useRealTimers();
  jest.restoreAllMocks();
});

const HINT = 'Start the timer to earn steam for this task.';
const two = () => makePlan([item({ timeTarget: 2 }), item({ taskId: 't2', planTaskId: 'pt2', name: 'Free Throws', timeTarget: 2 })]);

describe('timer hint', () => {
  it('AC-1: an item whose timer has not started shows the hint inside the target view', async () => {
    await mount(two());
    const hint = screen.getByText(HINT);
    expect(hint.props.accessibilityRole).toBe('text');
    // The nearest view holding both the target and the hint is the timer's info view, not the whole screen.
    let node = hint.parent;
    while (!within(node).queryByText('Target')) node = node.parent;
    expect(within(node).queryByText('Finish')).toBeNull();
    expect(within(node).getByText('2 min')).toBeOnTheScreen();
  });

  it('AC-2: pressing play hides the hint, and it stays hidden while running and paused', async () => {
    await mount(two());
    play();
    expect(screen.queryByText(HINT)).toBeNull();
    tick(5);
    press('icon:pause');
    expect(screen.queryByText(HINT)).toBeNull();
    press('icon:play');
    expect(screen.queryByText(HINT)).toBeNull();
  });

  it.each(['Finish', 'Skip'])('AC-2: after %s the next item shows the hint again', async (button) => {
    await mount(two());
    train(10, button);
    expect(screen.getAllByText('Free Throws').length).toBeGreaterThan(0);
    expect(screen.getByText(HINT)).toBeOnTheScreen();
  });

  it('AC-2: after auto-finish the next item shows the hint again', async () => {
    await mount(two());
    play();
    tick(120);
    await flush();
    expect(screen.getAllByText('Free Throws').length).toBeGreaterThan(0);
    expect(screen.getByText(HINT)).toBeOnTheScreen();
  });

  it('AC-3: Finish without starting the timer completes at once with timeSpent 0', async () => {
    await mount(makePlan([item({ timeTarget: 10 })]));
    press('Finish');
    await flush();
    expect(completeBody().performanceData[0]).toMatchObject({ completed: true, skipped: false, timeSpent: 0 });
    expect(screen.getByText('STEAM EARNED')).toBeOnTheScreen();
  });
});

describe('timer button accessibility', () => {
  it('AC-4: labelled Start, Pause, Resume with role button', async () => {
    await mount(two());
    expect(screen.getByLabelText('Start timer').props.accessibilityRole).toBe('button');
    play();
    expect(screen.getByLabelText('Pause timer').props.accessibilityRole).toBe('button');
    press('icon:pause');
    expect(screen.getByLabelText('Resume timer').props.accessibilityRole).toBe('button');
    press('icon:play');
    expect(screen.getByLabelText('Pause timer')).toBeOnTheScreen();
  });
});

describe('summary skipped box', () => {
  it('AC-6: has a readable Iron background and Steam White text (was light amber before the Full Steam reskin)', async () => {
    await mount(makePlan([item()]));
    press('Skip');
    await flush();
    const text = screen.getByText('1 task skipped');
    expect(StyleSheet.flatten(text.props.style).color).toBe('#E4DCD5');
    let box = text.parent;
    while (!StyleSheet.flatten(box.props.style)?.backgroundColor) box = box.parent;
    expect(StyleSheet.flatten(box.props.style).backgroundColor).toBe('#272826');
  });
});
