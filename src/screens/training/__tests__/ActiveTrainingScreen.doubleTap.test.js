import React from 'react';
import { render, screen, fireEvent, act, cleanup } from '@testing-library/react-native';
import ActiveTrainingScreen from '../ActiveTrainingScreen';
import apiClient from '../../../services/api/apiClient';
import { intervalPlan, intervalItem } from '../__fixtures__/intervalPlan';

jest.mock('../../../services/api/apiClient', () => ({ __esModule: true, default: { post: jest.fn() } }));
jest.mock('../../../services/api/planApi', () => ({ __esModule: true, default: { getProgramDetails: jest.fn() } }));
jest.mock('@expo/vector-icons', () => {
  const { Text } = require('react-native');
  return { Ionicons: ({ name }) => <Text>{`icon:${name}`}</Text> };
});

const START = { data: { status: 'success', data: { session: { sessionId: 's1' } } } };
const item = (n, over = {}) => ({
  taskId: `t${n}`, planTaskId: `pt${n}`, name: `Drill ${n}`, timeTarget: 2, xpPerMinute: 10, primaryVideoUrl: null, ...over,
});
const plan = (tasks) => ({ programId: 'plan-1', name: 'Plan', difficulty: 'medium', tasks });
const three = () => plan([item(1), item(2), item(3)]);

const mount = async (planData) => {
  render(<ActiveTrainingScreen route={{ params: { planData } }} navigation={{ goBack: jest.fn() }} />);
  await act(async () => {});
};
const press = (label) => fireEvent.press(screen.getByText(label));
const advance = (ms) => act(async () => { jest.advanceTimersByTime(ms); });
const completeCalls = () => apiClient.post.mock.calls.filter(([url]) => url.endsWith('/complete'));
const rows = () => completeCalls()[0][1].performanceData.map((r) => [r.planTaskId, r.completed, r.skipped]);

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

// Finish the plan with the remaining taps, long after any guard window.
const finishRest = async (buttons) => {
  for (const b of buttons) { await advance(1000); press(b); }
  await advance(2000);
};

describe('double tap on Finish or Skip', () => {
  it.each([
    ['AC-1: Finish twice', 'Finish', 'Finish'],
    ['AC-2: Skip twice', 'Skip', 'Skip'],
    ['AC-2: Finish then Skip', 'Finish', 'Skip'],
    ['AC-2: Skip then Finish', 'Skip', 'Finish'],
  ])('%s ends only task 1', async (_n, first, second) => {
    await mount(three());
    press(first);
    await advance(100);
    press(second);
    expect(screen.queryAllByText('Drill 2').length).toBeGreaterThan(0);
    await finishRest(['Finish', 'Finish']);
    expect(completeCalls()).toHaveLength(1);
    expect(rows()).toEqual([
      ['pt1', first === 'Finish', first === 'Skip'],
      ['pt2', true, false],
      ['pt3', true, false],
    ]);
  });

  it('AC-3: a single Finish on task 2, after the guard window, completes it', async () => {
    await mount(three());
    press('Finish');
    await advance(600);
    press('Finish');
    expect(screen.queryAllByText('Drill 3').length).toBeGreaterThan(0);
    await finishRest(['Finish']);
    expect(rows()).toEqual([['pt1', true, false], ['pt2', true, false], ['pt3', true, false]]);
  });

  it('AC-T1: on the last task a double tap completes the session once', async () => {
    await mount(plan([item(1), item(2)]));
    press('Finish');
    await advance(1000);
    const finish = screen.getByText('Finish'); // both taps hit the button that was on screen
    fireEvent.press(finish);
    fireEvent.press(finish);
    await advance(2000);
    expect(completeCalls()).toHaveLength(1);
    expect(rows()).toEqual([['pt1', true, false], ['pt2', true, false]]);
  });

  it('AC-T1: works when task 1 is an interval task', async () => {
    await mount(intervalPlan([intervalItem(), item(2), item(3)]));
    press('Finish');
    await advance(100);
    press('Finish');
    await finishRest(['Finish', 'Finish']);
    expect(rows().map((r) => r[0])).toHaveLength(3);
    expect(rows().slice(1)).toEqual([['pt2', true, false], ['pt3', true, false]]);
  });
});
