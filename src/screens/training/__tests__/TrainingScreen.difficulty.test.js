import React from 'react';
import { render, screen } from '@testing-library/react-native';
import TrainingScreen from '../TrainingScreen';
import planApi from '../../../services/api/planApi';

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

const base = { sportCategory: 'soccer', estimatedDuration: 30 };
const open = async (plans) => {
  planApi.browsePrograms.mockResolvedValue({ plans, total: plans.length });
  render(<TrainingScreen navigation={{ navigate: jest.fn() }} />);
};

describe('TrainingScreen plans without a difficulty', () => {
  beforeEach(() => {
    jest.spyOn(console, 'log').mockImplementation(() => {});
    jest.spyOn(console, 'error').mockImplementation(() => {});
    require('../../../services/api/sessionApi').default.getSessionHistory.mockResolvedValue({ sessions: [] });
    require('../../../services/api/progressApi').default.getPlayerProgress.mockResolvedValue({});
    require('../../../services/api/progressApi').default.getStreakData.mockResolvedValue({});
    require('../../../services/api/teamApi').default.getTeams.mockResolvedValue({ teams: [] });
  });
  afterEach(() => jest.restoreAllMocks());

  it('AC-12: a null difficulty renders the plan without a badge; another plan keeps "Hard"', async () => {
    await open([
      { ...base, programId: 'p1', name: 'No Level', difficulty: null },
      { ...base, programId: 'p2', name: 'Hard One', difficulty: 'hard', estimatedDuration: 45 },
    ]);
    expect(await screen.findByText('No Level')).toBeTruthy();
    expect(screen.getByText('Hard One')).toBeTruthy();
    expect(screen.getAllByText('Hard')).toHaveLength(1);
  });

  it('AC-13: a missing or empty difficulty renders like a null one', async () => {
    await open([
      { ...base, programId: 'p1', name: 'No Key' },
      { ...base, programId: 'p2', name: 'Empty', difficulty: '' },
      { ...base, programId: 'p3', name: 'Easy One', difficulty: 'easy' },
    ]);
    expect(await screen.findByText('No Key')).toBeTruthy();
    expect(screen.getByText('Empty')).toBeTruthy();
    expect(screen.getAllByText('Easy')).toHaveLength(1);
  });
});
