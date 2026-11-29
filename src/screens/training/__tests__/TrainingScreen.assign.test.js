import React from 'react';
import { Alert } from 'react-native';
import { render, screen, fireEvent, waitFor } from '@testing-library/react-native';
import TrainingScreen from '../TrainingScreen';
import planApi from '../../../services/api/planApi';
import assignmentApi from '../../../services/api/assignmentApi';

jest.mock('../../../services/api/planApi', () => ({
  __esModule: true,
  default: { browsePrograms: jest.fn() },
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
  default: { createAssignment: jest.fn() },
}));
jest.mock('../../../contexts/AuthContext', () => ({
  useAuth: () => ({ user: { userId: 'user-me', role: 'player' } }),
}));
jest.mock('expo-linear-gradient', () => ({ LinearGradient: 'LinearGradient' }));

const DRAFTS_MESSAGE = 'This plan has 2 draft tasks. Publish them first, or publish and continue.';

const apiError = (message, status, code) =>
  Object.assign(new Error(message), { status, code, hasServerMessage: true });

const startAssign = async () => {
  render(<TrainingScreen navigation={{ navigate: jest.fn() }} />);
  // the button calls e.stopPropagation(), which a bare fireEvent.press does not supply
  fireEvent.press(await screen.findByText('Assign to Schedule'), { stopPropagation: jest.fn() });
  fireEvent.press(await screen.findByText('Save'));
};

describe('TrainingScreen assign flow', () => {
  let alertSpy;
  beforeEach(() => {
    jest.spyOn(console, 'log').mockImplementation(() => {});
    jest.spyOn(console, 'error').mockImplementation(() => {});
    alertSpy = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
    planApi.browsePrograms.mockResolvedValue({
      plans: [{ programId: 'plan-1', name: 'Shooting Fundamentals', sportCategory: 'basketball', difficulty: 'beginner' }],
      total: 1,
    });
    require('../../../services/api/sessionApi').default.getSessionHistory.mockResolvedValue({ sessions: [] });
    require('../../../services/api/progressApi').default.getPlayerProgress.mockResolvedValue({});
    require('../../../services/api/progressApi').default.getStreakData.mockResolvedValue({});
    require('../../../services/api/teamApi').default.getTeams.mockResolvedValue({ teams: [] });
    assignmentApi.createAssignment.mockReset();
  });
  afterEach(() => jest.restoreAllMocks());

  it('AC-9: a 409 PLAN_HAS_DRAFTS shows the server message, not the generic one, and no success', async () => {
    assignmentApi.createAssignment.mockRejectedValue(apiError(DRAFTS_MESSAGE, 409, 'PLAN_HAS_DRAFTS'));
    await startAssign();
    await waitFor(() => expect(alertSpy).toHaveBeenCalledWith('Error', DRAFTS_MESSAGE));
    expect(alertSpy).not.toHaveBeenCalledWith('Error', 'Failed to assign plan to schedule');
    expect(alertSpy).not.toHaveBeenCalledWith('Success', 'Plan assigned to schedule successfully!');
  }, 15000);

  it('AC-9: a 403 shows the server message verbatim', async () => {
    const message = 'Only coaches and assistant coaches can manage team training assignments';
    assignmentApi.createAssignment.mockRejectedValue(apiError(message, 403));
    await startAssign();
    await waitFor(() => expect(alertSpy).toHaveBeenCalledWith('Error', message));
    expect(alertSpy).not.toHaveBeenCalledWith('Success', expect.anything());
  }, 15000);

  it.each([
    ['a network error', Object.assign(new Error('Network Error'), { hasServerMessage: false })],
    ['a 500 without a body', Object.assign(new Error('Request failed with status code 500'), { status: 500, hasServerMessage: false })],
  ])('AC-10: %s keeps "Failed to assign plan to schedule"', async (_name, error) => {
    assignmentApi.createAssignment.mockRejectedValue(error);
    await startAssign();
    await waitFor(() => expect(alertSpy).toHaveBeenCalledWith('Error', 'Failed to assign plan to schedule'));
  }, 15000);

  it('AC-9: success still shows the success alert', async () => {
    assignmentApi.createAssignment.mockResolvedValue({ assignmentId: 'a-1' });
    await startAssign();
    await waitFor(() => expect(alertSpy).toHaveBeenCalledWith('Success', 'Plan assigned to schedule successfully!'));
  });
});
