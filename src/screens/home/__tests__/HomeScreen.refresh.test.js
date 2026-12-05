/**
 * @jest-timezone America/Chicago
 */

import React from 'react';
import { RefreshControl } from 'react-native';
import { render, screen, act } from '@testing-library/react-native';
import HomeScreen from '../HomeScreen';
import assignmentApi from '../../../services/api/assignmentApi';

jest.mock('@react-navigation/native', () => ({ useNavigation: () => ({ navigate: jest.fn() }) }));
jest.mock('../../../services/api/assignmentApi', () => ({
  __esModule: true,
  default: { getUserAssignments: jest.fn() },
}));
jest.mock('../../../services/api/teamActivityApi', () => ({
  __esModule: true,
  default: {
    getUserTeamsIncompleteAssignments: jest.fn().mockResolvedValue([]),
    getUserTeamsActivityFeed: jest.fn().mockResolvedValue([]),
    sendNudge: jest.fn(), celebrateActivity: jest.fn(),
  },
}));
jest.mock('../../../services/api/progressApi', () => ({
  __esModule: true,
  default: { getPlayerProgress: jest.fn().mockResolvedValue({}), getStreakData: jest.fn().mockResolvedValue({}) },
}));
jest.mock('../../../services/api/teamApi', () => ({
  __esModule: true,
  default: { getTeams: jest.fn().mockResolvedValue({ teams: [] }) },
}));
jest.mock('../../../contexts/AuthContext', () => ({
  useAuth: () => ({ user: { userId: 'me', role: 'player' } }),
}));
jest.mock('../../../contexts/BrandThemeContext', () => ({
  useBrandColors: () => ({ primary: '#123456' }),
}));
jest.mock('../../../components/home/TeamStatusWidget', () => () => null);
jest.mock('expo-linear-gradient', () => ({ LinearGradient: 'LinearGradient' }));

const A1 = {
  assignmentId: 'a1', programId: 'p1', programName: 'Speed Ladder', assignmentType: 'team',
  isRecurring: false, status: 'cancelled', completedDates: [], startDate: '2026-11-30T00:00:00.000Z',
};
const A2 = { ...A1, assignmentId: 'a2', status: 'scheduled' };

describe('HomeScreen pull-to-refresh reloads the next-training widget', () => {
  beforeEach(() => {
    jest.spyOn(console, 'log').mockImplementation(() => {});
    jest.spyOn(console, 'error').mockImplementation(() => {});
    jest.useFakeTimers({
      now: new Date('2026-11-30T21:00:00.000Z'),
      doNotFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval', 'setImmediate', 'clearImmediate', 'nextTick', 'queueMicrotask'],
    });
  });
  afterEach(() => {
    jest.useRealTimers();
    jest.restoreAllMocks();
  });

  it('AC-5: after a refresh the widget reflects the new assignments and the API was called twice', async () => {
    assignmentApi.getUserAssignments
      .mockResolvedValueOnce([A1])
      .mockResolvedValueOnce([A1, A2]);
    render(<HomeScreen navigation={{ navigate: jest.fn() }} />);
    await act(async () => {});
    expect(screen.getByText('Nothing scheduled yet')).toBeTruthy();
    await act(async () => {
      await screen.UNSAFE_getByType(RefreshControl).props.onRefresh();
    });
    expect(assignmentApi.getUserAssignments).toHaveBeenCalledTimes(2);
    expect(screen.getByText('Speed Ladder')).toBeTruthy();
    expect(screen.getByText('TODAY')).toBeTruthy();
  });
});
