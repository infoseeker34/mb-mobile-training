/**
 * @jest-timezone Asia/Tokyo
 */

import React from 'react';
import { render, screen, act, fireEvent } from '@testing-library/react-native';
import CalendarScreen, { expandRecurringAssignment } from '../CalendarScreen';
import NextTrainingWidget from '../../../components/home/NextTrainingWidget';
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
  useNavigation: () => ({ navigate: jest.fn() }),
}));
jest.mock('expo-linear-gradient', () => ({ LinearGradient: 'LinearGradient' }));
jest.mock('@expo/vector-icons', () => {
  const { Text } = require('react-native');
  return { Ionicons: ({ name }) => <Text>{`icon:${name}`}</Text> };
});

// Monday 30 Nov 2026, 12:00 in Asia/Tokyo
const NOW = '2026-11-30T03:00:00.000Z';
const W = {
  assignmentId: 'w1', programId: 'p1', programName: 'Monday Drills', assignmentType: 'team',
  teamId: 't1', teamName: 'Hawks', isRecurring: true, recurrenceFrequency: 'weekly', daysOfWeek: [1],
  status: 'scheduled', completedDates: [], startDate: '2026-11-30T00:00:00.000Z', endDate: '2026-12-21T00:00:00.000Z',
};
const A2 = {
  assignmentId: 'a2', programId: 'p2', programName: 'Speed Ladder', assignmentType: 'team',
  teamId: 't1', teamName: 'Hawks', isRecurring: false, status: 'scheduled', completedDates: [],
  startDate: '2026-11-30T00:00:00.000Z',
};

const mountCalendar = async (assignments, { filter } = {}) => {
  assignmentApi.getUserAssignments.mockResolvedValue(assignments);
  render(<CalendarScreen navigation={{ navigate: jest.fn() }} />);
  await act(async () => {});
  if (filter) {
    fireEvent.press(screen.getByText('icon:filter'));
    fireEvent.press(screen.getByText(filter));
    fireEvent.press(screen.getByText('icon:close'));
  }
};
const mountWidget = async (assignments) => {
  assignmentApi.getUserAssignments.mockResolvedValue(assignments);
  render(<NextTrainingWidget userId="user-me" />);
  await act(async () => {});
};
const sectionHeaders = () => screen.queryAllByText(/^(Today|Tomorrow|\w+day, \w{3} \d+)$/).map((n) => n.props.children);

beforeEach(() => {
  expect(new Date('2026-11-30T00:00:00.000Z').getDate()).toBe(30);
  jest.useFakeTimers({
    now: new Date(NOW),
    doNotFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval', 'setImmediate', 'clearImmediate', 'nextTick', 'queueMicrotask'],
  });
  jest.spyOn(console, 'log').mockImplementation(() => {});
  jest.spyOn(console, 'error').mockImplementation(() => {});
  assignmentApi.getUserAssignments.mockReset();
});
afterEach(() => {
  jest.useRealTimers();
  jest.restoreAllMocks();
});

describe('recurring assignments, Calendar and Home agree (Asia/Tokyo)', () => {
  it('AC-14 (AC-1): a Monday-only weekly assignment shows on Mondays in the Calendar', async () => {
    await mountCalendar([W], { filter: 'All' });
    expect(sectionHeaders()).toEqual(['Today', 'Monday, Dec 7', 'Monday, Dec 14', 'Monday, Dec 21']);
    expect(screen.getAllByText('1 event')).toHaveLength(4);
    expect(screen.getAllByText('Monday Drills')).toHaveLength(4);
  });

  it('AC-14 (AC-2): Home says TODAY and the Calendar has a Today section', async () => {
    await mountWidget([W]);
    expect(screen.getByText('TODAY')).toBeTruthy();
    expect(screen.getByText('Monday Drills')).toBeTruthy();
    screen.unmount();
    await mountCalendar([W]);
    expect(screen.getByText('Today')).toBeTruthy();
    expect(screen.getAllByText('1 event').length).toBeGreaterThan(0);
  });

  it('AC-14 (AC-6): a daily assignment across the March daylight-saving change has every day once', () => {
    const events = expandRecurringAssignment({ ...W, recurrenceFrequency: 'daily', daysOfWeek: [], startDate: '2027-03-12T00:00:00.000Z', endDate: '2027-03-16T00:00:00.000Z' });
    expect(events.map((e) => e.date)).toEqual(['2027-03-12', '2027-03-13', '2027-03-14', '2027-03-15', '2027-03-16']);
    expect(new Set(events.map((e) => e.id)).size).toBe(5);
  });

});
