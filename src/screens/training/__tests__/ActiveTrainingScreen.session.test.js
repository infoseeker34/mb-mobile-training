import React from 'react';
import { render, screen, fireEvent, act } from '@testing-library/react-native';
import ActiveTrainingScreen from '../ActiveTrainingScreen';
import TrainingScreen from '../TrainingScreen';
import apiClient from '../../../services/api/apiClient';
import planApi from '../../../services/api/planApi';
import { estimateSessionXP } from '../sessionXp';
import { plan as longPlan, response as cappedResponse } from '../__fixtures__/cappedSessionComplete';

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

describe('AC-T1: tracking uses planTaskId || taskId', () => {
  it('AC-T1: the same task twice in a plan is tracked per plan item', async () => {
    await mount(makePlan([item({ planTaskId: 'ptA' }), item({ planTaskId: 'ptB' })]));
    train(30, 'Finish');
    train(30, 'Skip');
    await flush();
    const rows = completeBody().performanceData;
    expect(rows.map((r) => [r.planTaskId, r.completed, r.skipped])).toEqual([
      ['ptA', true, false],
      ['ptB', false, true],
    ]);
  });

  it('AC-T1: a plan item with no planTaskId (older API) falls back to taskId', async () => {
    await mount(makePlan([item({ planTaskId: undefined, taskId: 'tx' }), item({ planTaskId: undefined, taskId: 'ty' })]));
    train(30, 'Skip');
    train(30, 'Finish');
    await flush();
    const rows = completeBody().performanceData;
    expect(rows.map((r) => [r.taskId, r.completed, r.skipped])).toEqual([
      ['tx', false, true],
      ['ty', true, false],
    ]);
  });
});

describe('AC-T2: real minutes per item', () => {
  it('AC-T2: sends {planTaskId, taskId, completed, skipped, timeSpent} with minutes trained, not timeTarget', async () => {
    await mount(makePlan([item({ timeTarget: 10 }), item({ taskId: 't2', planTaskId: 'pt2', timeTarget: 10 })]));
    train(120, 'Finish'); // 2 of 10 minutes
    train(60, 'Skip'); // 1 of 10 minutes
    await flush();
    expect(completeBody().performanceData).toEqual([
      { planTaskId: 'pt1', taskId: 't1', completed: true, skipped: false, timeSpent: 2 },
      { planTaskId: 'pt2', taskId: 't2', completed: false, skipped: true, timeSpent: 1 },
    ]);
  });

  it('AC-T2: an item that ran to the end of its timer reports its full target', async () => {
    await mount(makePlan([item({ timeTarget: 1 })]));
    play();
    tick(60);
    await flush();
    expect(completeBody().performanceData[0]).toMatchObject({ completed: true, timeSpent: 1 });
  });

  it('AC-T2: paused time is not trained time', async () => {
    await mount(makePlan([item({ timeTarget: 10 })]));
    play();
    tick(60);
    press('icon:pause');
    tick(300);
    press('icon:play');
    tick(60);
    press('Finish');
    await flush();
    expect(completeBody().performanceData[0].timeSpent).toBe(2);
  });

  it('AC-T2: an item whose timer never started reports 0 minutes', async () => {
    await mount(makePlan([item({ timeTarget: 10 })]));
    press('Finish');
    await flush();
    expect(completeBody().performanceData[0]).toMatchObject({ completed: true, timeSpent: 0 });
  });

  it('AC-T2: totalTime is a whole number of minutes from 1 to 1440', async () => {
    await mount(makePlan([item({ timeTarget: 10 })]));
    press('Finish'); // no time at all
    await flush();
    expect(completeBody().totalTime).toBe(1);
  });

  it('AC-T2: totalTime is never above 1440', async () => {
    await mount(makePlan([item({ timeTarget: 10 })]));
    play();
    tick(10);
    jest.setSystemTime(Date.now() + 30 * 3600 * 1000); // a session left open for 30 hours
    press('Finish');
    await flush();
    expect(completeBody().totalTime).toBe(1440);
  });
});

describe('AC-T2: each plan item ends exactly once (auto-finish racing a tap)', () => {
  const twoItems = () => makePlan([item({ timeTarget: 1 }), item({ taskId: 't2', planTaskId: 'pt2', timeTarget: 1 })]);

  it('AC-T2: Finish within 1.5s of 0:00 keeps the minutes and counts the item once', async () => {
    await mount(twoItems());
    play();
    tick(60); // timer at 0:00, auto-finish pending
    press('Finish');
    await flush(); // the late auto-finish would fire here
    train(60, 'Finish');
    await flush();
    const body = completeBody();
    expect(body.performanceData.map((p) => [p.timeSpent, p.completed])).toEqual([[1, true], [1, true]]);
    expect(body.tasksCompleted).toBe(2);
  });

  it('AC-T2: Skip within 1.5s of 0:00 keeps the minutes and does not also complete the item', async () => {
    await mount(twoItems());
    play();
    tick(60);
    press('Skip');
    await flush();
    train(60, 'Finish');
    await flush();
    const body = completeBody();
    expect(body.performanceData[0]).toMatchObject({ planTaskId: 'pt1', timeSpent: 1, completed: false, skipped: true });
    expect(body.performanceData[1]).toMatchObject({ completed: true, timeSpent: 1 });
    expect(body.tasksCompleted).toBe(1);
  });

  it('AC-T2: the late auto-finish does nothing once the player has moved on', async () => {
    await mount(twoItems());
    play();
    tick(60);
    press('Finish');
    expect(screen.getByText('Task 2/2')).toBeTruthy();
    await flush();
    expect(screen.getByText('Task 2/2')).toBeTruthy(); // still on item 2, not skipped past
  });

  it('AC-T2: the summary counts and XP are right after the race', async () => {
    completeResult = () => Promise.reject(new Error('offline'));
    await mount(makePlan([item({ timeTarget: 2, xpPerMinute: 10 }), item({ taskId: 't2', planTaskId: 'pt2', timeTarget: 1, xpPerMinute: 10 })]));
    play();
    tick(120);
    press('Finish');
    await flush();
    train(60, 'Finish');
    await flush();
    expect(screen.getByText('+33')).toBeTruthy(); // 22 + 11
    expect(screen.getByText('2')).toBeTruthy(); // Tasks Completed, not 3
  });
});

describe('AC-1: the completion screen shows the server XP', () => {
  it('AC-1: while waiting it shows the local estimate, then the response totalXP', async () => {
    const pending = deferred();
    completeResult = pending.promise;
    await mount(makePlan([item({ timeTarget: 2, xpPerMinute: 10 })]));
    play();
    tick(120);
    await flush();
    // 2 min x 10 = 20, plus the 10% time bonus = 22
    expect(screen.getByText('+22')).toBeTruthy();
    await act(async () => {
      pending.resolve({ data: { status: 'success', data: { session: { sessionId: 's1', totalXP: 999 }, xpCalculation: { totalXP: 999 } } } });
    });
    expect(screen.getByText('+999')).toBeTruthy();
    expect(screen.queryByText('+22')).toBeNull();
  });

  it('AC-1: the server value 0 is shown as 0, not replaced by the estimate', async () => {
    completeResult = Promise.resolve({ data: { status: 'success', data: { session: { totalXP: 0 }, xpCalculation: { totalXP: 0 } } } });
    await mount(makePlan([item({ timeTarget: 2, xpPerMinute: 10 })]));
    play();
    tick(120);
    await flush();
    expect(screen.queryByText('+22')).toBeNull();
    expect(screen.getAllByText('+0').length).toBeGreaterThan(0);
  });

  it('AC-T3: a response without totalXP (API before P3b) keeps the local estimate', async () => {
    completeResult = Promise.resolve({ data: { status: 'success', data: { session: { sessionId: 's1' } } } });
    await mount(makePlan([item({ timeTarget: 2, xpPerMinute: 10 })]));
    play();
    tick(120);
    await flush();
    expect(screen.getByText('+22')).toBeTruthy();
  });

  it('AC-T3: a failed complete call keeps the estimate and does not crash', async () => {
    completeResult = () => Promise.reject(new Error('Network Error'));
    await mount(makePlan([item({ timeTarget: 2, xpPerMinute: 10 })]));
    play();
    tick(120);
    await flush();
    expect(screen.getByText('Session done.')).toBeTruthy();
    expect(screen.getByText('+22')).toBeTruthy();
  });
});

describe('AC-2: XP shown equals XP awarded (contract with the capped server response)', () => {
  const inputs = longPlan.tasks.map((t) => ({ xpRate: t.xpPerMinute, timeTarget: t.timeTarget, minutes: t.timeTarget, completed: true }));

  it('AC-2: the estimate applies the 60-minute shared budget and equals the server total for the fixture', () => {
    expect(estimateSessionXP(inputs)).toBe(cappedResponse.data.xpCalculation.totalXP);
    expect(estimateSessionXP(inputs)).toBe(cappedResponse.data.session.totalXP);
    // sum of the items' own XP in the fixture
    expect(cappedResponse.data.session.performanceData.reduce((s, p) => s + p.xpEarned, 0)).toBe(528);
  });

  it('AC-2: estimate edge cases follow the server rule', () => {
    const one = (o) => estimateSessionXP([{ xpRate: 8, timeTarget: 10, minutes: 10, completed: true, ...o }]);
    expect(one({})).toBe(88); // 80 + 10% time bonus
    expect(one({ minutes: 5 })).toBe(40); // part trained: no time bonus
    expect(one({ minutes: 99 })).toBe(88); // never above the item's own duration
    expect(one({ completed: false })).toBe(0);
    expect(one({ minutes: 0 })).toBe(0);
    expect(one({ minutes: NaN })).toBe(0);
    expect(estimateSessionXP([])).toBe(0);
    // one item can use the whole 60-minute budget; a 61st minute earns nothing, and the time
    // bonus is worked out on the capped base
    expect(one({ timeTarget: 60, minutes: 60 })).toBe(528);
    expect(one({ timeTarget: 61, minutes: 61 })).toBe(528);
    expect(one({ timeTarget: 61, minutes: 60 })).toBe(480); // not the whole duration: no time bonus
  });

  it('AC-2: during the session the screen shows the capped estimate, at the end the server total, and they agree', async () => {
    const pending = deferred();
    completeResult = pending.promise;
    await mount(longPlan);
    play();
    tick(45 * 60);
    await flush();
    play();
    tick(30 * 60);
    await flush();
    expect(completeBody().performanceData.map((p) => p.timeSpent)).toEqual([45, 30]);
    const shown = screen.getByText('+528');
    expect(shown).toBeTruthy();
    await act(async () => { pending.resolve({ data: cappedResponse }); });
    expect(screen.getByText('+528')).toBeTruthy();
    expect(screen.queryByText('600')).toBeNull();
    expect(screen.queryByText('660')).toBeNull();
  }, 60000);
});

describe('AC-3..AC-8: the session keeps the content it loaded at start', () => {
  it('AC-3: new content passed or refetched elsewhere does not change a running session', async () => {
    const view = await mount(makePlan([item({ name: 'Original Drill' })]));
    expect(screen.getAllByText('Original Drill').length).toBeGreaterThan(0);
    view.rerender(
      <ActiveTrainingScreen
        route={{ params: { planData: makePlan([item({ name: 'Edited Drill', timeTarget: 30 })]) } }}
        navigation={{ goBack: jest.fn() }}
      />
    );
    await act(async () => {});
    expect(screen.getAllByText('Original Drill').length).toBeGreaterThan(0);
    expect(screen.queryByText('Edited Drill')).toBeNull();
  });

  it('AC-4: the next session loads fresh content', async () => {
    planApi.getProgramDetails.mockResolvedValueOnce(makePlan([item({ name: 'First Version' })]));
    const first = render(<ActiveTrainingScreen route={{ params: { planId: 'plan-1' } }} navigation={{ goBack: jest.fn() }} />);
    await act(async () => {});
    expect(screen.getAllByText('First Version').length).toBeGreaterThan(0);
    first.unmount();
    planApi.getProgramDetails.mockResolvedValueOnce(makePlan([item({ name: 'Second Version' })]));
    render(<ActiveTrainingScreen route={{ params: { planId: 'plan-1' } }} navigation={{ goBack: jest.fn() }} />);
    await act(async () => {});
    expect(screen.getAllByText('Second Version').length).toBeGreaterThan(0);
    expect(screen.queryByText('First Version')).toBeNull();
  });

  it('AC-5: the screen never refetches the plan during a session', async () => {
    planApi.getProgramDetails.mockResolvedValue(makePlan([item(), item({ taskId: 't2', planTaskId: 'pt2' })]));
    render(<ActiveTrainingScreen route={{ params: { planId: 'plan-1' } }} navigation={{ goBack: jest.fn() }} />);
    await act(async () => {});
    train(30, 'Finish');
    train(30, 'Finish');
    await flush();
    expect(planApi.getProgramDetails).toHaveBeenCalledTimes(1);
  });

  it('AC-5: a plan passed in is never fetched, and item order is kept', async () => {
    await mount(makePlan([item({ name: 'First Drill' }), item({ taskId: 't2', planTaskId: 'pt2', name: 'Second Drill' })]));
    expect(screen.getByText('Task 1/2')).toBeTruthy();
    train(10, 'Skip');
    expect(screen.getByText('Task 2/2')).toBeTruthy();
    expect(planApi.getProgramDetails).not.toHaveBeenCalled();
  });

  it('AC-6: after a restart the resumed session shows the server XP, not an estimate from the newer content', async () => {
    apiClient.post.mockImplementation((url) => {
      if (url.endsWith('/start')) {
        return Promise.reject(Object.assign(new Error('active'), {
          response: { status: 400, data: { data: { activeSession: { sessionId: 's-old', programId: 'plan-1' } } } },
        }));
      }
      return Promise.resolve({ data: { status: 'success', data: { session: { totalXP: 77 }, xpCalculation: { totalXP: 77 } } } });
    });
    await mount(makePlan([item({ timeTarget: 2, xpPerMinute: 50 })]));
    play();
    tick(120);
    await flush();
    expect(apiClient.post).toHaveBeenCalledWith('/api/gamification/sessions/s-old/complete', expect.anything());
    expect(screen.getByText('+77')).toBeTruthy();
    expect(screen.queryByText('110')).toBeNull();
  });

  it('AC-7: on the new build a session completes against the capped response without error', async () => {
    completeResult = Promise.resolve({ data: cappedResponse });
    await mount(makePlan([item({ timeTarget: 1 })]));
    train(30, 'Finish');
    await flush();
    expect(screen.getByText('+528')).toBeTruthy();
    expect(console.error).not.toHaveBeenCalled();
  });

  it('AC-8: offline after start behaves as today (summary with the estimate, no crash)', async () => {
    completeResult = () => Promise.reject(Object.assign(new Error('Network Error'), { hasServerMessage: false }));
    await mount(makePlan([item({ timeTarget: 2, xpPerMinute: 10 })]));
    play();
    tick(120);
    await flush();
    expect(screen.getByText('Session done.')).toBeTruthy();
    expect(screen.getByText('+22')).toBeTruthy();
  });
});

describe('AC-9: session history shows server values', () => {
  it('AC-9: the history card XP is the server xpEarned', async () => {
    jest.useRealTimers();
    planApi.browsePrograms.mockResolvedValue({ plans: [], total: 0 });
    require('../../../services/api/sessionApi').default.getSessionHistory.mockResolvedValue({
      sessions: [{
        sessionId: 's1', programName: 'Long Plan', status: 'completed', completedAt: '2026-11-29T10:00:00Z',
        durationMinutes: 75, completionPercentage: 100, xpEarned: 528, totalXP: 528,
      }],
    });
    require('../../../services/api/progressApi').default.getPlayerProgress.mockResolvedValue({});
    require('../../../services/api/progressApi').default.getStreakData.mockResolvedValue({});
    require('../../../services/api/teamApi').default.getTeams.mockResolvedValue({ teams: [] });
    render(<TrainingScreen navigation={{ navigate: jest.fn() }} />);
    fireEvent.press(await screen.findByText('History'));
    expect(await screen.findByText('+528')).toBeTruthy();
  });
});
