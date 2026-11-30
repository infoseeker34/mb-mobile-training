/**
 * @jest-timezone America/Chicago
 */

import React from 'react';
import { StyleSheet } from 'react-native';
import { render, screen, act, fireEvent } from '@testing-library/react-native';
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
jest.mock('@expo/vector-icons', () => {
  const { Text } = require('react-native');
  return { Ionicons: ({ name }) => <Text>{`icon:${name}`}</Text> };
});

// Monday 30 Nov 2026, 15:00 in America/Chicago
const NOW = '2026-11-30T21:00:00.000Z';
const A1 = {
  assignmentId: 'a1', programId: 'p1', programName: 'Speed Ladder', assignmentType: 'team',
  teamId: 't1', teamName: 'Hawks', isRecurring: false, status: 'cancelled', completedDates: [],
  startDate: '2026-11-30T00:00:00.000Z', isAllDay: true,
};
const A2 = { ...A1, assignmentId: 'a2', status: 'scheduled' };

const mount = async (assignments, { filter } = {}) => {
  assignmentApi.getUserAssignments.mockResolvedValue(assignments);
  render(<CalendarScreen navigation={{ navigate: jest.fn() }} />);
  await act(async () => {});
  if (filter) {
    // open the filter panel, pick the date-start chip, close the panel
    fireEvent.press(screen.getByText('icon:filter'));
    fireEvent.press(screen.getByText(filter));
    fireEvent.press(screen.getByText('icon:close'));
  }
};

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

describe('Calendar on the coach\'s day (America/Chicago)', () => {
  it('AC-6: today\'s assignment shows under Today with 1 event; cancelled copy left out', async () => {
    await mount([A1, A2]);
    expect(screen.queryByText('No assignments found')).toBeNull();
    expect(screen.getByText('Today')).toBeTruthy();
    expect(screen.getByText('1 event')).toBeTruthy();
    expect(screen.getAllByText('Speed Ladder')).toHaveLength(1);
  });

  it('AC-7: a cancelled assignment the player did stays, shown done', async () => {
    await mount([{ ...A1, completedDates: ['2026-11-30'] }, A2]);
    expect(screen.getByText('2 events')).toBeTruthy();
    const titles = screen.getAllByText('Speed Ladder');
    expect(titles).toHaveLength(2);
    const styles = titles.map((t) => StyleSheet.flatten(t.props.style).textDecorationLine);
    expect(styles.filter((s) => s === 'line-through')).toHaveLength(1);
    expect(screen.getAllByText('icon:checkmark-circle')).toHaveLength(1);
  });

  it('AC-8: section headers name the coach\'s day', async () => {
    await mount([
      { ...A2, assignmentId: 'b1', startDate: '2026-12-01T00:00:00.000Z' },
      { ...A2, assignmentId: 'b2', startDate: '2026-12-02T00:00:00.000Z' },
    ]);
    expect(screen.getByText('Tomorrow')).toBeTruthy();
    expect(screen.getByText('Wednesday, Dec 2')).toBeTruthy();
    expect(screen.queryByText('Today')).toBeNull();
  });

  it('AC-9: the default "today" filter drops yesterday', async () => {
    await mount([{ ...A2, startDate: '2026-11-29T00:00:00.000Z' }]);
    expect(screen.getByText('No assignments found')).toBeTruthy();
  });

  it('AC-9: "all" shows yesterday', async () => {
    await mount([{ ...A2, startDate: '2026-11-29T00:00:00.000Z' }], { filter: 'All' });
    expect(screen.queryByText('No assignments found')).toBeNull();
    expect(screen.getByText('Sunday, Nov 29')).toBeTruthy();
  });

  it('AC-9: "week" keeps Dec 8 and drops Dec 6', async () => {
    await mount([
      { ...A2, assignmentId: 'w1', startDate: '2026-12-08T00:00:00.000Z' },
      { ...A2, assignmentId: 'w2', startDate: '2026-12-06T00:00:00.000Z' },
    ], { filter: 'Next Week' });
    expect(screen.getByText('Tuesday, Dec 8')).toBeTruthy();
    expect(screen.queryByText('Sunday, Dec 6')).toBeNull();
  });

  it('AC-10: a cancelled recurring assignment keeps only the day the player did', async () => {
    await mount([{
      ...A1, isRecurring: true, recurrenceFrequency: 'daily',
      startDate: '2026-11-28T00:00:00.000Z', endDate: '2026-12-02T00:00:00.000Z',
      completedDates: ['2026-11-30'],
    }], { filter: 'All' });
    expect(screen.getAllByText('Speed Ladder')).toHaveLength(1);
    expect(screen.getByText('Today')).toBeTruthy();
    expect(screen.getAllByText('icon:checkmark-circle')).toHaveLength(1);
  });
});
