import React from 'react';
import { render, screen } from '@testing-library/react-native';
import PlanDetailsScreen from '../PlanDetailsScreen';
import planApi from '../../../services/api/planApi';
import { cappedPlan } from '../__fixtures__/cappedPlanDetails';

jest.mock('../../../services/api/planApi', () => ({
  __esModule: true,
  default: { getProgramDetails: jest.fn() },
}));
jest.mock('../../../services/api/assignmentApi', () => ({
  __esModule: true,
  default: { checkProgramAssignment: jest.fn() },
}));
jest.mock('../../../contexts/AuthContext', () => ({
  useAuth: () => ({ user: null }),
}));

const LINE = 'Steam counts for the first 60 minutes of each session.';
const basePlan = {
  programId: 'plan-1',
  name: 'Plan',
  difficulty: 'beginner',
  totalXp: 100,
  tasks: [{ taskId: 't1', name: 'Form Shooting', timeTarget: 10, xpPerMinute: 2 }],
};

const renderPlan = async (plan, firstName = 'Form Shooting') => {
  planApi.getProgramDetails.mockResolvedValue(plan);
  render(
    <PlanDetailsScreen
      route={{ params: { programId: plan.programId } }}
      navigation={{ goBack: jest.fn(), navigate: jest.fn() }}
    />
  );
  await screen.findByText(firstName);
};

describe('PlanDetailsScreen 60-minute XP limit line', () => {
  it('AC-10: shows the line when estimatedDuration is over 60', async () => {
    await renderPlan({ ...basePlan, estimatedDuration: 61 });
    expect(screen.getByText(LINE)).toBeOnTheScreen();
  });

  it.each([
    ['exactly 60', { estimatedDuration: 60 }],
    ['under 60', { estimatedDuration: 30 }],
    ['null', { estimatedDuration: null }],
    ['missing', {}],
  ])('AC-10: does not show the line when estimatedDuration is %s', async (_n, extra) => {
    await renderPlan({ ...basePlan, ...extra });
    expect(screen.queryByText(LINE)).toBeNull();
  });

  it('AC-11: a capped plan shows the server XP on items and plan, and the line', async () => {
    await renderPlan(cappedPlan, 'Endurance Block');
    expect(screen.getByText('240 steam')).toBeOnTheScreen();
    expect(screen.getByText('200 steam')).toBeOnTheScreen();
    expect(screen.getByText('40 steam')).toBeOnTheScreen();
    expect(screen.getByText('480')).toBeOnTheScreen();
    expect(screen.getByText(LINE)).toBeOnTheScreen();
  });
});
