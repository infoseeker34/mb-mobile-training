import React from 'react';
import { FlatList, ScrollView } from 'react-native';
import { render, screen, fireEvent, act, waitFor } from '@testing-library/react-native';
import CalendarScreen from '../CalendarScreen';
import { localToday, addDays } from '../../../services/utils/assignmentDates';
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

const MAX_SECTIONS = 50;
const COUNT = /^\d+ events?$/; // one per rendered date section

const longDaily = () => ({
  assignmentId: 'long', programName: 'Daily drills', isRecurring: true, recurrenceFrequency: 'daily',
  assignmentType: 'personal', status: 'active', isAllDay: true,
  startDate: `${localToday()}T15:00:00.000Z`, endDate: '2099-12-31T15:00:00.000Z', completedDates: [],
});
const sections = () => screen.queryAllByText(COUNT);
const nav = { navigate: jest.fn() };

beforeEach(() => {
  jest.spyOn(console, 'log').mockImplementation(() => {});
  jest.spyOn(console, 'error').mockImplementation(() => {});
});
afterEach(() => jest.restoreAllMocks());

const open = async (assignments) => {
  assignmentApi.getUserAssignments.mockResolvedValue(assignments);
  render(<CalendarScreen navigation={nav} />);
  await waitFor(() => expect(screen.queryByText('Loading assignments...')).toBeNull());
};

// Scroll the list to the very end, as a player would, until no new sections appear.
const scrollToEnd = () => {
  const list = screen.UNSAFE_getByType(ScrollView);
  fireEvent(list, 'layout', { nativeEvent: { layout: { x: 0, y: 0, width: 400, height: 800 } } });
  fireEvent(list, 'contentSizeChange', 400, 2e9);
  for (let i = 0; i < 400; i += 1) {
    const before = sections().length;
    const offset = 1e9;
    fireEvent.scroll(list, {
      nativeEvent: {
        contentOffset: { y: offset }, contentSize: { height: 2e9, width: 400 },
        layoutMeasurement: { height: 800, width: 400 },
      },
    });
    act(() => { jest.runOnlyPendingTimers(); });
    if (sections().length === before && i > 3) break;
  }
};

describe('Calendar windowing for a very long daily assignment', () => {
  it('AC-1: mounts at most 50 date sections and today is first', async () => {
    await open([longDaily()]);
    expect(sections().length).toBeGreaterThan(0);
    expect(sections().length).toBeLessThanOrEqual(MAX_SECTIONS);
    const labels = screen.getAllByText(/^(Today|Tomorrow|\w+day, \w+ \d+)$/).map((n) => n.props.children);
    expect(labels.slice(0, 2)).toEqual(['Today', 'Tomorrow']);
    expect(new Set(labels).size).toBe(labels.length);
  });

  it.each([['All'], ['Next Week'], ['Next Month'], ['Today']])('AC-2: filter %s mounts at most 50 sections', async (label) => {
    await open([longDaily()]);
    fireEvent.press(screen.getByText('Filter'));
    const chips = screen.getAllByText(label);
    fireEvent.press(chips[chips.length - 1]);
    expect(sections().length).toBeGreaterThan(0);
    expect(sections().length).toBeLessThanOrEqual(MAX_SECTIONS);
  });

  it('AC-3: scrolling to the end reaches Thursday, Dec 31, in date order with no gaps', async () => {
    jest.useFakeTimers();
    try {
      await open([longDaily()]);
      scrollToEnd();
      expect(sections().length).toBeLessThanOrEqual(MAX_SECTIONS);
      expect(screen.getAllByText('Thursday, Dec 31').length).toBe(1);
      const texts = screen.getAllByText(/^(Today|Tomorrow|\w+day, \w+ \d+)$/).map((n) => n.props.children);
      expect(texts[texts.length - 1]).toBe('Thursday, Dec 31');
      // the sections at the end are consecutive days (no gaps, no repeats)
      const label = (d) => d.toLocaleDateString('en-US', { weekday: 'long', month: 'short', day: 'numeric', timeZone: 'UTC' });
      // (the list keeps its first screenful mounted, so look at the tail only)
      const tail = texts.slice(-10);
      expect(tail).toEqual(tail.map((_, i) => label(new Date(Date.UTC(2099, 11, 31 - (tail.length - 1 - i))))));
    } finally {
      jest.useRealTimers();
    }
  });
});

describe('Calendar with ordinary assignments', () => {
  // n days from the player's today, at 15:00Z so the calendar day is the same in every time zone
  const at = (n) => `${addDays(localToday(), n)}T15:00:00.000Z`;
  const oneOff = (id, name, n) => ({
    assignmentId: id, programName: name, isRecurring: false, assignmentType: 'personal',
    status: 'active', isAllDay: true, startDate: at(n), completedDates: [],
  });

  it('AC-4: shows every day, counts and the today highlight', async () => {
    await open([
      oneOff('a', 'Alpha', 0), oneOff('b', 'Beta', 0), oneOff('c', 'Gamma', 3),
      { ...oneOff('d', 'Daily', 1), isRecurring: true, recurrenceFrequency: 'daily', endDate: at(4) },
    ]);
    expect(screen.getByText('Alpha')).toBeTruthy();
    expect(screen.getByText('Beta')).toBeTruthy();
    expect(screen.getByText('Gamma')).toBeTruthy();
    expect(screen.getAllByText('Daily').length).toBe(4);
    expect(screen.getAllByText('Today').length).toBe(1);
    expect(screen.getByText('Tomorrow')).toBeTruthy();
    expect(screen.getAllByText('2 events').length).toBe(2);
    expect(screen.getAllByText('1 event').length).toBe(3);
    expect(sections().length).toBe(5);
  });

  it('AC-5: empty state', async () => {
    await open([]);
    expect(screen.getByText('No assignments found')).toBeTruthy();
  });

  it('AC-5: error state with Retry reloads', async () => {
    assignmentApi.getUserAssignments.mockRejectedValueOnce(new Error('boom'));
    render(<CalendarScreen navigation={nav} />);
    expect(await screen.findByText('boom')).toBeTruthy();
    assignmentApi.getUserAssignments.mockResolvedValue([oneOff('a', 'Alpha', 0)]);
    fireEvent.press(screen.getByText('Retry'));
    expect(await screen.findByText('Alpha')).toBeTruthy();
  });

  it('AC-5: loading state shows while fetching', async () => {
    assignmentApi.getUserAssignments.mockReturnValue(new Promise(() => {}));
    render(<CalendarScreen navigation={nav} />);
    expect(screen.getByText('Loading assignments...')).toBeTruthy();
  });

  it('AC-5: pull-to-refresh refetches', async () => {
    await open([oneOff('a', 'Alpha', 0)]);
    const list = screen.UNSAFE_getByType(FlatList);
    assignmentApi.getUserAssignments.mockClear();
    await act(async () => { list.props.refreshControl.props.onRefresh(); });
    expect(assignmentApi.getUserAssignments).toHaveBeenCalledTimes(1);
  });
});
