/**
 * @jest-timezone Asia/Tokyo
 */

import React from 'react';
import { render, screen, act } from '@testing-library/react-native';
import CalendarScreen from '../CalendarScreen';
import assignmentApi from '../../../services/api/assignmentApi';

jest.mock('../../../services/api/assignmentApi', () => ({
  __esModule: true,
  default: { getUserAssignments: jest.fn() },
}));
jest.mock('../../../contexts/AuthContext', () => ({
  useAuth: () => ({ user: { userId: 'user-me', role: 'player' } }),
}));
jest.mock('@react-navigation/native', () => ({ useFocusEffect: () => {} }));
jest.mock('expo-linear-gradient', () => ({ LinearGradient: 'LinearGradient' }));

const A1 = {
  assignmentId: 'a1', programId: 'p1', programName: 'Speed Ladder', assignmentType: 'team',
  teamId: 't1', teamName: 'Hawks', isRecurring: false, status: 'cancelled', completedDates: [],
  startDate: '2026-11-30T00:00:00.000Z', isAllDay: true,
};
const A2 = { ...A1, assignmentId: 'a2', status: 'scheduled' };

describe('Calendar east of UTC', () => {
  beforeEach(() => {
    jest.useFakeTimers({
      now: new Date('2026-11-30T03:00:00.000Z'),
      doNotFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval', 'setImmediate', 'clearImmediate', 'nextTick', 'queueMicrotask'],
    });
    jest.spyOn(console, 'log').mockImplementation(() => {});
  });
  afterEach(() => {
    jest.useRealTimers();
    jest.restoreAllMocks();
  });

  it('AC-11: the AC-6 input shows one event under Today', async () => {
    expect(new Date('2026-11-30T00:00:00.000Z').getDate()).toBe(30);
    assignmentApi.getUserAssignments.mockResolvedValue([A1, A2]);
    render(<CalendarScreen navigation={{ navigate: jest.fn() }} />);
    await act(async () => {});
    expect(screen.queryByText('No assignments found')).toBeNull();
    expect(screen.getByText('Today')).toBeTruthy();
    expect(screen.getByText('1 event')).toBeTruthy();
    expect(screen.getAllByText('Speed Ladder')).toHaveLength(1);
  });
});
