import React from 'react';
import { StyleSheet } from 'react-native';
import { render, screen } from '@testing-library/react-native';
import CalendarScreen, { expandRecurringAssignment } from '../CalendarScreen';
import assignmentApi from '../../../services/api/assignmentApi';

jest.mock('../../../services/api/assignmentApi', () => ({
  __esModule: true,
  default: { getUserAssignments: jest.fn() },
}));
jest.mock('../../../contexts/AuthContext', () => ({
  useAuth: () => ({ user: { userId: 'user-me', role: 'player' } }),
}));
jest.mock('@react-navigation/native', () => ({
  useFocusEffect: () => {},
}));
jest.mock('expo-linear-gradient', () => ({ LinearGradient: 'LinearGradient' }));

const START = '2026-11-20T15:00:00.000Z';
const one = (a) => {
  const events = expandRecurringAssignment({ assignmentId: 'a1', startDate: START, ...a });
  expect(events).toHaveLength(1);
  expect(events[0].date).toBe('2026-11-20');
  return events[0];
};

describe('calendar completion for non-recurring assignments', () => {
  it('AC-1: team assignment done on a later day shows done on its start date', () => {
    expect(one({ isRecurring: false, assignmentType: 'team', status: 'completed', completedDates: ['2026-11-25'] }).isCompleted).toBe(true);
  });
  it('AC-2: completed personal assignment (no completedDates) shows done', () => {
    expect(one({ isRecurring: false, assignmentType: 'personal', status: 'completed' }).isCompleted).toBe(true);
  });
  it('AC-3: active team assignment with no completions is not done', () => {
    expect(one({ isRecurring: false, assignmentType: 'team', status: 'active', completedDates: [] }).isCompleted).toBe(false);
  });
  it('AC-4: active personal assignment is not done', () => {
    expect(one({ isRecurring: false, assignmentType: 'personal', status: 'active' }).isCompleted).toBe(false);
  });
  it('AC-5: cancelled after the player did it stays done; cancelled without completions is not', () => {
    expect(one({ isRecurring: false, assignmentType: 'team', status: 'cancelled', completedDates: ['2026-11-22'] }).isCompleted).toBe(true);
    expect(one({ isRecurring: false, assignmentType: 'team', status: 'cancelled', completedDates: [] }).isCompleted).toBe(false);
  });
  it('AC-6: same-day completion still shows done', () => {
    expect(one({ isRecurring: false, assignmentType: 'team', status: 'completed', completedDates: ['2026-11-20'] }).isCompleted).toBe(true);
  });
  it('AC-7: recurring assignment is done only on the dates in completedDates', () => {
    const events = expandRecurringAssignment({
      assignmentId: 'a1', isRecurring: true, recurrenceFrequency: 'daily', assignmentType: 'team',
      status: 'active', completedDates: ['2026-11-21'], startDate: START, endDate: '2026-11-22T15:00:00.000Z',
    });
    expect(events.map((e) => e.date)).toEqual(['2026-11-20', '2026-11-21', '2026-11-22']);
    expect(events.map((e) => e.isCompleted)).toEqual([false, true, false]);
  });

  it('AC-8: screen shows the completed title style and checkmark for a later-day completion', async () => {
    const day = 24 * 60 * 60 * 1000;
    const now = Date.now();
    const iso = (t) => new Date(t).toISOString();
    const startMs = new Date(iso(now + 2 * day).split('T')[0] + 'T15:00:00.000Z').getTime();
    assignmentApi.getUserAssignments.mockResolvedValue([{
      assignmentId: 'a8', programName: 'Wrist shots', isRecurring: false, assignmentType: 'team',
      status: 'completed', teamId: 't1', teamName: 'Team', isAllDay: true,
      startDate: iso(startMs), completedDates: [iso(now + 3 * day).split('T')[0]],
    }]);
    jest.spyOn(console, 'log').mockImplementation(() => {});
    render(<CalendarScreen navigation={{ navigate: jest.fn() }} />);
    const title = await screen.findByText('Wrist shots');
    expect(StyleSheet.flatten(title.props.style).textDecorationLine).toBe('line-through');
    expect(screen.UNSAFE_getAllByType(require('@expo/vector-icons').Ionicons).some((i) => i.props.name === 'checkmark-circle')).toBe(true);
  });
});
