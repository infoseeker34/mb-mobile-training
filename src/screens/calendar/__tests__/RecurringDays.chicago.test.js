/**
 * @jest-timezone America/Chicago
 */

import React from 'react';
import { StyleSheet } from 'react-native';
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

// Monday 30 Nov 2026, 15:00 in America/Chicago
const NOW = '2026-11-30T21:00:00.000Z';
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
  expect(new Date('2026-11-30T00:00:00.000Z').getDate()).toBe(29);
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

describe('recurring assignments, Calendar and Home agree (America/Chicago)', () => {
  it('AC-1: a Monday-only weekly assignment shows on Mondays in the Calendar', async () => {
    await mountCalendar([W], { filter: 'All' });
    expect(sectionHeaders()).toEqual(['Today', 'Monday, Dec 7', 'Monday, Dec 14', 'Monday, Dec 21']);
    expect(screen.getAllByText('1 event')).toHaveLength(4);
    expect(screen.getAllByText('Monday Drills')).toHaveLength(4);
  });

  it('AC-2: Home says TODAY and the Calendar has a Today section', async () => {
    await mountWidget([W]);
    expect(screen.getByText('TODAY')).toBeTruthy();
    expect(screen.getByText('Monday Drills')).toBeTruthy();
    screen.unmount();
    await mountCalendar([W]);
    expect(screen.getByText('Today')).toBeTruthy();
    expect(screen.getAllByText('1 event').length).toBeGreaterThan(0);
  });

  it('AC-3: not started yet is UPCOMING on its first Monday', async () => {
    const w = { ...W, startDate: '2026-12-07T00:00:00.000Z', endDate: '2026-12-28T00:00:00.000Z' };
    await mountWidget([w]);
    expect(screen.getByText('UPCOMING')).toBeTruthy();
    expect(screen.queryByText('TODAY')).toBeNull();
    expect(screen.getByText('Monday, Dec 7')).toBeTruthy();
    expect(screen.getByText(/^Your next training is on Dec 7\./)).toBeTruthy();
    screen.unmount();
    await mountCalendar([w], { filter: 'All' });
    expect(screen.queryByText('Today')).toBeNull();
    expect(sectionHeaders()[0]).toBe('Monday, Dec 7');
  });

  it('AC-4: an ended assignment is gone from Home and the Calendar', async () => {
    const w = { ...W, startDate: '2026-11-02T00:00:00.000Z', endDate: '2026-11-23T00:00:00.000Z' };
    await mountWidget([w]);
    expect(screen.getByText('No Upcoming Training')).toBeTruthy();
    expect(screen.queryByText('TODAY')).toBeNull();
    screen.unmount();
    await mountCalendar([w]);
    expect(screen.getByText('No assignments found')).toBeTruthy();
  });

  it('AC-5: a daily assignment with no weekdays shows TODAY on Home and five days in the Calendar', async () => {
    const d = { ...W, recurrenceFrequency: 'daily', daysOfWeek: [], startDate: '2026-11-28T00:00:00.000Z', endDate: '2026-12-02T00:00:00.000Z' };
    await mountWidget([d]);
    expect(screen.getByText('TODAY')).toBeTruthy();
    expect(screen.getByText('Monday Drills')).toBeTruthy();
    screen.unmount();
    await mountCalendar([d], { filter: 'All' });
    expect(sectionHeaders()).toEqual(['Saturday, Nov 28', 'Sunday, Nov 29', 'Today', 'Tomorrow', 'Wednesday, Dec 2']);
    expect(screen.getAllByText('1 event')).toHaveLength(5);
  });

  it('AC-6: a daily assignment across the March daylight-saving change has every day once', () => {
    const events = expandRecurringAssignment({ ...W, recurrenceFrequency: 'daily', daysOfWeek: [], startDate: '2027-03-12T00:00:00.000Z', endDate: '2027-03-16T00:00:00.000Z' });
    expect(events.map((e) => e.date)).toEqual(['2027-03-12', '2027-03-13', '2027-03-14', '2027-03-15', '2027-03-16']);
    expect(new Set(events.map((e) => e.id)).size).toBe(5);
  });

  it('AC-7: monthly stays on the start day of month', () => {
    const events = expandRecurringAssignment({ ...W, recurrenceFrequency: 'monthly', daysOfWeek: [], startDate: '2026-11-15T00:00:00.000Z', endDate: '2027-01-20T00:00:00.000Z' });
    expect(events.map((e) => e.date)).toEqual(['2026-11-15', '2026-12-15', '2027-01-15']);
  });

  it('AC-8: with no end date it keeps showing, up to today + 90 days', async () => {
    const w = { ...W, startDate: '2026-08-03T00:00:00.000Z', endDate: null };
    await mountWidget([w]);
    expect(screen.getByText('TODAY')).toBeTruthy();
    screen.unmount();
    await mountCalendar([w]);
    expect(screen.getByText('Today')).toBeTruthy();
    expect(screen.getAllByText('1 event').length).toBeGreaterThan(0);
    const dates = expandRecurringAssignment(w).map((e) => e.date);
    expect(dates[0]).toBe('2026-08-03');
    expect(dates[dates.length - 1]).toBe('2027-02-22');
  });

  it('AC-9: only the done day is shown as completed', async () => {
    await mountCalendar([{ ...W, completedDates: ['2026-12-07'] }], { filter: 'All' });
    const styles = screen.getAllByText('Monday Drills').map((t) => StyleSheet.flatten(t.props.style).textDecorationLine);
    expect(styles.filter((s) => s === 'line-through')).toHaveLength(1);
    expect(styles[1]).toBe('line-through');
    expect(screen.getAllByText('icon:checkmark-circle')).toHaveLength(1);
  });

  describe.each([
    ['undefined', undefined],
    ['not-a-date', 'not-a-date'],
    ['null', null],
    ['recurring not-a-date', 'recurring'],
  ])('a bad start date (%s)', (_name, bad) => {
    const list = () => [
      bad === 'recurring'
        ? { ...W, assignmentId: 'bad', startDate: 'not-a-date' }
        : { ...A2, assignmentId: 'bad', programName: 'Broken', startDate: bad },
      A2,
    ];

    it('AC-10: Home still shows the good assignment', async () => {
      await mountWidget(list());
      expect(screen.getByText('TODAY')).toBeTruthy();
      expect(screen.getByText('Speed Ladder')).toBeTruthy();
      expect(screen.queryByText('Unable to load training schedule')).toBeNull();
    });

    it('AC-11: the Calendar still shows the good assignment, with no error', async () => {
      await mountCalendar(list());
      expect(screen.getByText('Today')).toBeTruthy();
      expect(screen.getByText('Speed Ladder')).toBeTruthy();
      expect(screen.queryByText(/Invalid time value|Failed to load/)).toBeNull();
      screen.unmount();
      await mountCalendar(list(), { filter: 'All' });
      expect(screen.queryByText('Broken')).toBeNull();
      expect(screen.queryByText('Monday Drills')).toBeNull();
    });
  });

  it('AC-12: only a bad assignment gives the empty states', async () => {
    const bad = [{ ...A2, startDate: undefined }];
    await mountWidget(bad);
    expect(screen.getByText('No Upcoming Training')).toBeTruthy();
    screen.unmount();
    await mountCalendar(bad);
    expect(screen.getByText('No assignments found')).toBeTruthy();
  });

  it('AC-13: a bad end date is treated as no end date', async () => {
    await mountCalendar([{ ...W, endDate: 'not-a-date' }]);
    expect(screen.getByText('Today')).toBeTruthy();
    const dates = expandRecurringAssignment({ ...W, endDate: 'not-a-date' }).map((e) => e.date);
    expect(dates[dates.length - 1] <= '2027-02-28').toBe(true);
  });
});
