import React from 'react';
import { render, screen } from '@testing-library/react-native';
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

const planFixture = {
  programId: 'plan-1',
  name: 'Shooting Fundamentals',
  difficulty: 'beginner',
  sportCategory: 'basketball',
  estimatedDurationMinutes: 30,
  totalXp: 100,
  tasks: [
    { taskId: 't1', name: 'Form Shooting', timeTarget: 10, xpPerMinute: 2 },
    { taskId: 't2', name: 'Free Throws', timeTarget: 20, xpPerMinute: 2 },
  ],
};

describe('PlanDetailsScreen smoke test', () => {
  beforeEach(() => {
    planApi.getProgramDetails.mockResolvedValue(planFixture);
  });

  it('AC-T2: renders both task names from the mocked plan', async () => {
    render(
      <PlanDetailsScreen
        route={{ params: { programId: 'plan-1' } }}
        navigation={{ goBack: jest.fn(), navigate: jest.fn() }}
      />
    );

    expect(await screen.findByText('Form Shooting')).toBeOnTheScreen();
    expect(screen.getByText('Free Throws')).toBeOnTheScreen();
    expect(planApi.getProgramDetails).toHaveBeenCalledWith('plan-1');
  });
});
