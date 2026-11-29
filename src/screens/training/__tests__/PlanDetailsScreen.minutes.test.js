import React from 'react';
import { render, screen, within } from '@testing-library/react-native';
import PlanDetailsScreen from '../PlanDetailsScreen';
import planApi from '../../../services/api/planApi';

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

const basePlan = {
  programId: 'plan-1',
  name: 'Shooting Fundamentals',
  difficulty: 'beginner',
  sportCategory: 'basketball',
  totalXp: 100,
  tasks: [{ taskId: 't1', name: 'Form Shooting', timeTarget: 10, xpPerMinute: 2 }],
};

const renderPlan = async (plan) => {
  planApi.getProgramDetails.mockResolvedValue(plan);
  render(
    <PlanDetailsScreen
      route={{ params: { programId: 'plan-1' } }}
      navigation={{ goBack: jest.fn(), navigate: jest.fn() }}
    />
  );
  await screen.findByText('Form Shooting');
};

const minutesStat = () => within(screen.getByText('minutes').parent.parent);

describe('PlanDetailsScreen minutes stat', () => {
  it('AC-1: shows the plan estimatedDuration above "minutes"', async () => {
    await renderPlan({ ...basePlan, estimatedDuration: 45 });
    expect(minutesStat().getByText('45')).toBeOnTheScreen();
  });

  it.each([
    ['null', { estimatedDuration: null }],
    ['missing', {}],
  ])('AC-2: a plan whose estimatedDuration is %s shows 0 and renders', async (_n, extra) => {
    await renderPlan({ ...basePlan, ...extra });
    expect(minutesStat().getByText('0')).toBeOnTheScreen();
  });
});
