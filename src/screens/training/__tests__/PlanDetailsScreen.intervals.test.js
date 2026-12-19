import React from 'react';
import { render, screen } from '@testing-library/react-native';
import PlanDetailsScreen from '../PlanDetailsScreen';
import planApi from '../../../services/api/planApi';
import { intervalPlan, intervalItem, plainItem } from '../__fixtures__/intervalPlan';

jest.mock('../../../services/api/planApi', () => ({
  __esModule: true,
  default: { getProgramDetails: jest.fn() },
}));
jest.mock('../../../services/api/assignmentApi', () => ({
  __esModule: true,
  default: { checkProgramAssignment: jest.fn() },
}));
jest.mock('../../../contexts/AuthContext', () => ({ useAuth: () => ({ user: null }) }));

const renderPlan = async (tasks) => {
  planApi.getProgramDetails.mockResolvedValue({
    ...intervalPlan(tasks),
    sportCategory: 'soccer',
    totalXp: 100,
  });
  render(
    <PlanDetailsScreen
      route={{ params: { programId: 'plan-int' } }}
      navigation={{ goBack: jest.fn(), navigate: jest.fn() }}
    />
  );
  await screen.findByText(tasks[0].name);
};

describe('PlanDetailsScreen interval items', () => {
  it('AC-8: an interval item shows "2:30 · 3 × 30 s, 30 s rest" in place of "<n> min"', async () => {
    await renderPlan([intervalItem()]);
    expect(screen.getByText('2:30 · 3 × 30 s, 30 s rest')).toBeOnTheScreen();
    expect(screen.queryByText('3 min')).toBeNull();
  });

  it('AC-T1: a reps line equal to intervals.summary is hidden; other reps show', async () => {
    await renderPlan([intervalItem()]);
    expect(screen.queryByText(/Reps:/)).toBeNull();
    await renderPlan([intervalItem({ taskId: 'x', planTaskId: 'x', name: 'Other', reps: '10 each foot' })]);
    expect(screen.getByText('Reps: 10 each foot')).toBeOnTheScreen();
  });

  it('AC-9: a plain item still shows "<n> min" and its reps', async () => {
    await renderPlan([plainItem({ reps: '3 x 10' })]);
    expect(screen.getByText('2 min')).toBeOnTheScreen();
    expect(screen.getByText('Reps: 3 x 10')).toBeOnTheScreen();
  });
});
