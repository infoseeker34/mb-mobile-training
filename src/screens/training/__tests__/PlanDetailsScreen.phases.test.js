import React from 'react';
import { render, screen, fireEvent, within } from '@testing-library/react-native';
import PlanDetailsScreen from '../PlanDetailsScreen';
import planApi from '../../../services/api/planApi';
import assignmentApi from '../../../services/api/assignmentApi';
import { legacyPlan } from '../__fixtures__/legacyPlan';

jest.mock('../../../services/api/planApi', () => ({
  __esModule: true,
  default: { getProgramDetails: jest.fn() },
}));
jest.mock('../../../services/api/assignmentApi', () => ({
  __esModule: true,
  default: { checkProgramAssignment: jest.fn() },
}));

let mockUser = null;
jest.mock('../../../contexts/AuthContext', () => ({
  useAuth: () => ({ user: mockUser }),
}));

// Server task shape (GET /plans/:id, plan_tasks legacy shape plus library fields).
let n = 0;
const task = (name, over = {}) => {
  n += 1;
  return {
    taskId: `task-${n}`,
    planTaskId: `pt-${n}`,
    name,
    timeTarget: 10,
    xpPerMinute: 8,
    xp: 80,
    phase: null,
    reps: null,
    game: null,
    ...over,
  };
};

const plan = (tasks, over = {}) => ({
  programId: 'plan-1',
  name: 'Shooting Fundamentals',
  difficulty: 'medium',
  sportCategory: 'basketball',
  estimatedDuration: 40,
  totalXp: 320,
  tasks,
  ...over,
});

const navigation = () => ({ goBack: jest.fn(), navigate: jest.fn() });

const renderPlan = async (data, nav = navigation()) => {
  planApi.getProgramDetails.mockResolvedValue(data);
  render(<PlanDetailsScreen route={{ params: { programId: 'plan-1' } }} navigation={nav} />);
  await screen.findAllByText(data.tasks[0].name);
  return nav;
};

// Task names and phase headers in the order they appear on screen.
const visibleOrder = (names) => {
  const wanted = new Set(names);
  const json = JSON.stringify(screen.toJSON());
  return [...json.matchAll(/"children":\[(?:"([^"]+)"|(\d+))\]/g)].map((m) => m[1] ?? m[2]).filter((t) => wanted.has(t));
};
const headers = () => screen.queryAllByRole('header').map((h) => h.props.children);

beforeEach(() => {
  n = 0;
  mockUser = null;
  jest.clearAllMocks();
  assignmentApi.checkProgramAssignment.mockResolvedValue({ isAssigned: false, assignment: null, assignmentType: null });
});

describe('phase grouping', () => {
  it('AC-1: phased plans group tasks under Warm-up, Technical, Game, Cool-down in that order, in saved order', async () => {
    await renderPlan(
      plan([
        task('Stretch', { phase: 'warm_up' }),
        task('Jog', { phase: 'warm_up' }),
        task('Layups', { phase: 'technical' }),
        task('Scrimmage', { phase: 'game' }),
        task('Foam roll', { phase: 'cool_down' }),
      ])
    );
    expect(headers()).toEqual(['Warm-up', 'Technical', 'Game', 'Cool-down']);
    expect(visibleOrder(['Warm-up', 'Technical', 'Game', 'Cool-down', 'Stretch', 'Jog', 'Layups', 'Scrimmage', 'Foam roll'])).toEqual([
      'Warm-up', 'Stretch', 'Jog', 'Technical', 'Layups', 'Game', 'Scrimmage', 'Cool-down', 'Foam roll',
    ]);
  });

  it('AC-1: orders phases correctly even when the saved list is out of phase order', async () => {
    await renderPlan(
      plan([task('Foam roll', { phase: 'cool_down' }), task('Stretch', { phase: 'warm_up' }), task('Scrimmage', { phase: 'game' }), task('Layups', { phase: 'technical' })])
    );
    expect(headers()).toEqual(['Warm-up', 'Technical', 'Game', 'Cool-down']);
  });

  it('AC-1: tasks keep one running number across the groups', async () => {
    await renderPlan(plan([task('Stretch', { phase: 'warm_up' }), task('Layups', { phase: 'technical' }), task('Foam roll', { phase: 'cool_down' })]));
    // The first '3' is the task-count stat; the card badges follow it.
    expect(visibleOrder(['1', '2', '3']).slice(1)).toEqual(['1', '2', '3']);
  });

  it('AC-2: phases with no tasks have no header', async () => {
    await renderPlan(plan([task('Stretch', { phase: 'warm_up' }), task('Foam roll', { phase: 'cool_down' })]));
    expect(headers()).toEqual(['Warm-up', 'Cool-down']);
    expect(screen.queryByText('Technical')).toBeNull();
    expect(screen.queryByText('Game')).toBeNull();
  });

  it('AC-3: a plan with no phases looks exactly as before (snapshot in PlanDetailsScreen.legacy.test.js)', async () => {
    // Same plan once as the old API sent it and once as the new API sends it (null phase/reps/game, extra ids):
    // the screens must render identically.
    planApi.getProgramDetails.mockResolvedValue(legacyPlan);
    const old = render(<PlanDetailsScreen route={{ params: { programId: 'p' } }} navigation={navigation()} />);
    await screen.findByText('Form Shooting');
    const before = JSON.stringify(old.toJSON());
    old.unmount();

    const upgraded = {
      ...legacyPlan,
      tasks: legacyPlan.tasks.map((t, i) => ({ ...t, planTaskId: `pt-${i}`, phase: null, reps: null, game: null, xp: t.timeTarget * t.xpPerMinute })),
    };
    planApi.getProgramDetails.mockResolvedValue(upgraded);
    const now = render(<PlanDetailsScreen route={{ params: { programId: 'p' } }} navigation={navigation()} />);
    await screen.findByText('Form Shooting');
    expect(JSON.stringify(now.toJSON())).toBe(before);
    expect(screen.queryAllByRole('header')).toHaveLength(0);
  });

  it('AC-4: unphased tasks come first with no header', async () => {
    await renderPlan(
      plan([task('Stretch', { phase: 'warm_up' }), task('Free throws'), task('Layups', { phase: 'technical' }), task('Dribbling')])
    );
    expect(headers()).toEqual(['Warm-up', 'Technical']);
    expect(visibleOrder(['Free throws', 'Dribbling', 'Warm-up', 'Stretch', 'Technical', 'Layups'])).toEqual([
      'Free throws', 'Dribbling', 'Warm-up', 'Stretch', 'Technical', 'Layups',
    ]);
  });

  it('AC-4: a phase this app does not know is treated as unphased, never dropped', async () => {
    await renderPlan(plan([task('Stretch', { phase: 'warm_up' }), task('Mystery', { phase: 'recovery' })]));
    expect(headers()).toEqual(['Warm-up']);
    expect(visibleOrder(['Mystery', 'Warm-up', 'Stretch'])).toEqual(['Mystery', 'Warm-up', 'Stretch']);
  });

  it('AC-5: total time, task count and total XP are the plan values, unchanged by grouping', async () => {
    const data = plan([task('Stretch', { phase: 'warm_up' }), task('Layups', { phase: 'technical' })], {
      estimatedDuration: 20,
      totalXp: 160,
    });
    await renderPlan(data);
    expect(screen.getByText('20')).toBeOnTheScreen();
    expect(screen.getByText('160')).toBeOnTheScreen();
    expect(screen.getByText('minutes')).toBeOnTheScreen();
    expect(within(screen.getByText('tasks').parent.parent).getByText('2')).toBeOnTheScreen();
  });

  it('AC-6: the session receives the tasks in the order they are listed', async () => {
    const nav = await renderPlan(
      plan([task('Foam roll', { phase: 'cool_down' }), task('Free throws'), task('Layups', { phase: 'technical' }), task('Stretch', { phase: 'warm_up' })])
    );
    fireEvent.press(screen.getByText('FULL STEAM AHEAD'));
    const [screenName, params] = nav.navigate.mock.calls[0];
    expect(screenName).toBe('ActiveTraining');
    expect(params.planData.tasks.map((t) => t.name)).toEqual(['Free throws', 'Stretch', 'Layups', 'Foam roll']);
    expect(params.planData.totalXp).toBe(320);
  });

  it('AC-7: headers are announced as headings and stay on one line', async () => {
    await renderPlan(plan([task('Stretch', { phase: 'warm_up' }), task('Layups', { phase: 'technical' }), task('Scrimmage', { phase: 'game' }), task('Foam roll', { phase: 'cool_down' })]));
    const found = screen.getAllByRole('header');
    expect(found).toHaveLength(4);
    found.forEach((h) => {
      expect(h.props.numberOfLines).toBe(1);
      expect(String(h.props.children).length).toBeLessThanOrEqual(10);
    });
  });

  it('AC-8: opening the plan is unchanged: it is fetched by id only, with or without a signed-in role', async () => {
    mockUser = { userId: 'u1', isSystemAdmin: true };
    await renderPlan(plan([task('Stretch', { phase: 'warm_up' })]));
    expect(planApi.getProgramDetails).toHaveBeenCalledTimes(1);
    expect(planApi.getProgramDetails).toHaveBeenCalledWith('plan-1');
    expect(screen.getByText('Stretch')).toBeOnTheScreen();
  });

  it('AC-9: a load failure shows the existing error state with Retry and no plan content', async () => {
    jest.spyOn(console, 'error').mockImplementation(() => {});
    planApi.getProgramDetails.mockRejectedValue(new Error('Network down'));
    render(<PlanDetailsScreen route={{ params: { programId: 'plan-1' } }} navigation={navigation()} />);
    expect(await screen.findByText('Network down')).toBeOnTheScreen();
    expect(screen.getByText('Retry')).toBeOnTheScreen();
    expect(screen.queryAllByRole('header')).toHaveLength(0);
    console.error.mockRestore();
  });
});

describe('XP from the server', () => {
  it('AC-10: per-task XP shows task.xp, not timeTarget x xpPerMinute', async () => {
    await renderPlan(plan([task('Stretch', { timeTarget: 10, xpPerMinute: 2, xp: 50 })], { totalXp: 50 }));
    expect(screen.getByText('50 steam')).toBeOnTheScreen();
    expect(screen.queryByText('20 steam')).toBeNull();
  });

  it('AC-10: a task XP of 0 is shown as 0, not replaced by the fallback', async () => {
    await renderPlan(plan([task('Rest', { timeTarget: 10, xpPerMinute: 2, xp: 0 })], { totalXp: 0 }));
    expect(screen.getByText('0 steam')).toBeOnTheScreen();
  });

  it('AC-10: the total shows the plan totalXp from the server', async () => {
    await renderPlan(plan([task('Stretch', { xp: 50 })], { totalXp: 777 }));
    expect(screen.getByText('777')).toBeOnTheScreen();
  });

  it('AC-10: falls back to timeTarget x xpPerMinute per task when xp is absent (older API)', async () => {
    await renderPlan(plan([task('Stretch', { timeTarget: 10, xpPerMinute: 2, xp: undefined })], { totalXp: 20 }));
    expect(screen.getByText('20 steam')).toBeOnTheScreen();
  });

  it('AC-10: falls back to the sum of task XP for the total when totalXp is absent', async () => {
    await renderPlan(
      plan([task('A', { timeTarget: 10, xpPerMinute: 2, xp: undefined }), task('B', { timeTarget: 5, xpPerMinute: 4, xp: undefined })], { totalXp: undefined })
    );
    expect(within(screen.getByText('STEAM', { exact: true }).parent.parent).getByText('40')).toBeOnTheScreen();
  });
});

describe('task card details', () => {
  it('AC-T1: two items for the same library task both show (cards key on planTaskId)', async () => {
    const spy = jest.spyOn(console, 'error').mockImplementation(() => {});
    const dupe = { taskId: 'same-task', name: 'Layups' };
    await renderPlan(plan([task('Layups', { ...dupe, planTaskId: 'pt-a', phase: 'technical' }), task('Layups', { ...dupe, planTaskId: 'pt-b', phase: 'game' })]));
    expect(screen.getAllByText('Layups')).toHaveLength(2);
    expect(spy.mock.calls.filter((c) => /same key/.test(String(c[0])))).toHaveLength(0);
    spy.mockRestore();
  });

  it('AC-T1: cards fall back to taskId when there is no planTaskId (older API)', async () => {
    const spy = jest.spyOn(console, 'error').mockImplementation(() => {});
    await renderPlan(plan([task('A', { planTaskId: undefined }), task('B', { planTaskId: undefined })]));
    expect(screen.getByText('A')).toBeOnTheScreen();
    expect(spy.mock.calls.filter((c) => /unique "key"/.test(String(c[0])))).toHaveLength(0);
    spy.mockRestore();
  });

  it('AC-T1: the same item twice keeps its collapsible state separate', async () => {
    const dupe = { taskId: 'same-task', name: 'Layups', instructions: 'Go slow' };
    await renderPlan(plan([task('Layups', { ...dupe, planTaskId: 'pt-a' }), task('Layups', { ...dupe, planTaskId: 'pt-b' })]));
    fireEvent.press(screen.getAllByText('Instructions')[0]);
    expect(screen.getAllByText('Go slow')).toHaveLength(1);
  });

  it('AC-T1: reps show on the card when present', async () => {
    await renderPlan(plan([task('Layups', { reps: '3 x 10' })]));
    expect(screen.getByText('Reps: 3 x 10')).toBeOnTheScreen();
  });

  it('AC-T1: no reps line when reps is null or empty', async () => {
    await renderPlan(plan([task('Layups', { reps: null }), task('Dribbles', { reps: '' })]));
    expect(screen.queryByText(/Reps:/)).toBeNull();
  });

  it('AC-T1: the game badge reads "Play on Magic Board: <name>"', async () => {
    await renderPlan(plan([task('Target', { game: { type: 'target-practice', name: 'Target Practice' } })]));
    expect(screen.getByText('🎮 Play on Magic Board: Target Practice')).toBeOnTheScreen();
  });

  it('AC-T1: no game badge when game is null or missing', async () => {
    await renderPlan(plan([task('A', { game: null }), task('B', { game: undefined })]));
    expect(screen.queryByText(/Play on Magic Board/)).toBeNull();
  });
});
