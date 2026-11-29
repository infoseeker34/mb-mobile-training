import React from 'react';
import { render, screen } from '@testing-library/react-native';
import PlanDetailsScreen from '../PlanDetailsScreen';
import planApi from '../../../services/api/planApi';
import { legacyPlan } from '../__fixtures__/legacyPlan';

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

// The snapshot in __snapshots__ was recorded from the code before TL P3c.2 and must not change.
it('AC-3: a plan with no phases renders exactly as before (legacy snapshot)', async () => {
  planApi.getProgramDetails.mockResolvedValue(legacyPlan);
  render(
    <PlanDetailsScreen
      route={{ params: { programId: 'plan-legacy' } }}
      navigation={{ goBack: jest.fn(), navigate: jest.fn() }}
    />
  );
  await screen.findByText('Form Shooting');
  expect(screen.toJSON()).toMatchSnapshot();
});
