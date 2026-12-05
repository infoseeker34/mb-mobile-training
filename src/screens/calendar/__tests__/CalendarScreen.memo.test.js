import React from 'react';
import { FlatList } from 'react-native';
import { render, screen, fireEvent, act, waitFor } from '@testing-library/react-native';
import CalendarScreen from '../CalendarScreen';
import { localToday, addDays, addMonths } from '../../../services/utils/assignmentDates';
import assignmentApi from '../../../services/api/assignmentApi';

jest.mock('../../../services/utils/assignmentDates', () => {
  const actual = jest.requireActual('../../../services/utils/assignmentDates');
  return { ...actual, addDays: jest.fn(actual.addDays), addMonths: jest.fn(actual.addMonths) };
});
jest.mock('../../../services/api/assignmentApi', () => ({
  __esModule: true,
  default: { getUserAssignments: jest.fn() },
}));
jest.mock('../../../contexts/AuthContext', () => ({
  useAuth: () => ({ user: { userId: 'user-me', role: 'player' } }),
}));
jest.mock('@react-navigation/native', () => ({ useFocusEffect: () => {} }));
jest.mock('expo-linear-gradient', () => ({ LinearGradient: 'LinearGradient' }));

const nav = { navigate: jest.fn() };
const COUNT = /^\d+ events?$/;
const sections = () => screen.queryAllByText(COUNT);
const data = () => screen.UNSAFE_getByType(FlatList).props.data;
const at = (n) => `${addDays(localToday(), n)}T15:00:00.000Z`;
const longDaily = () => ({
  assignmentId: 'long', programName: 'Daily drills', isRecurring: true, recurrenceFrequency: 'daily',
  assignmentType: 'personal', status: 'active', isAllDay: true,
  startDate: `${localToday()}T15:00:00.000Z`, endDate: '2099-12-31T15:00:00.000Z', completedDates: [],
});
const oneOff = (id, name, n, extra = {}) => ({
  assignmentId: id, programName: name, isRecurring: false, assignmentType: 'personal',
  status: 'active', isAllDay: true, startDate: at(n), completedDates: [], ...extra,
});

beforeEach(() => {
  jest.spyOn(console, 'log').mockImplementation(() => {});
  jest.spyOn(console, 'error').mockImplementation(() => {});
});
afterEach(() => {
  jest.restoreAllMocks();
  jest.useRealTimers();
});

const open = async (assignments) => {
  assignmentApi.getUserAssignments.mockResolvedValue(assignments);
  render(<CalendarScreen navigation={nav} />);
  await waitFor(() => expect(screen.queryByText('Loading your schedule...')).toBeNull());
};
const chooseChip = (label) => {
  if (screen.queryAllByText('Event Type').length === 0) fireEvent.press(screen.getByText('Filter'));
  const chips = screen.getAllByText(label);
  fireEvent.press(chips[0]); // the panel renders above the list
};

describe('Calendar recomputes only when events, filters or the day change', () => {
  it.each([['Next Week', addDays], ['Next Month', addMonths]])(
    'AC-1: %s on ~26.7k events calls the date helper fewer than 10 times', async (label, helper) => {
      await open([longDaily()]);
      addDays.mockClear();
      addMonths.mockClear();
      chooseChip(label);
      expect(helper.mock.calls.length).toBeLessThan(10);
    });

  it('AC-2: opening and closing the filter panel does no date work and keeps data', async () => {
    await open([longDaily()]);
    chooseChip('Next Week');
    const before = data();
    addDays.mockClear();
    addMonths.mockClear();
    fireEvent.press(screen.getByText('Filter')); // close
    fireEvent.press(screen.getByText('Filter')); // open
    fireEvent.press(screen.getByText('Filter')); // close
    expect(addDays).not.toHaveBeenCalled();
    expect(addMonths).not.toHaveBeenCalled();
    expect(data()).toBe(before);
  });

  it('AC-3: Next Week starts 7 days after the local today', async () => {
    await open([longDaily()]);
    chooseChip('Next Week');
    expect(data()[0]).toBe(addDays(localToday(), 7));
  });

  it('AC-4: a filter change, refresh or reload changes the list', async () => {
    await open([
      oneOff('a', 'Alpha', 0), oneOff('b', 'Beta', 1, { assignmentType: 'team', teamId: 't1', teamName: 'T1' }),
      oneOff('c', 'Gamma', 10),
    ]);
    const initial = data();
    expect(initial.length).toBe(3);
    chooseChip('My plan');
    const typed = data();
    expect(typed).not.toBe(initial);
    expect(typed).toEqual([localToday(), addDays(localToday(), 10)]);
    chooseChip('Next Week');
    expect(data()).toEqual([addDays(localToday(), 10)]);

    assignmentApi.getUserAssignments.mockResolvedValue([oneOff('d', 'Delta', 12)]);
    const list = screen.UNSAFE_getByType(FlatList);
    await act(async () => { list.props.refreshControl.props.onRefresh(); });
    expect(data()).toEqual([addDays(localToday(), 12)]);
  });

  it('AC-5: after local midnight the old today is no longer listed on the next render', async () => {
    const day = localToday();
    jest.useFakeTimers();
    const [y, m, d] = day.split('-').map(Number);
    jest.setSystemTime(new Date(y, m - 1, d, 23, 59, 0));
    await open([oneOff('a', 'Alpha', 0), oneOff('b', 'Beta', 1)]);
    expect(data()).toEqual([day, addDays(day, 1)]);
    jest.setSystemTime(new Date(y, m - 1, d + 1, 0, 1, 0));
    fireEvent.press(screen.getByText('Filter'));
    expect(data()).toEqual([addDays(day, 1)]);
    expect(sections().length).toBe(1);
  });
});
