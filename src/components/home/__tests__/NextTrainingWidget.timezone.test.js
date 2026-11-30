/**
 * @jest-timezone America/Chicago
 */

import React from 'react';
import { render, screen, fireEvent, act } from '@testing-library/react-native';
import NextTrainingWidget from '../NextTrainingWidget';
import assignmentApi from '../../../services/api/assignmentApi';

const mockNavigate = jest.fn();
jest.mock('@react-navigation/native', () => ({
  useNavigation: () => ({ navigate: mockNavigate }),
}));
jest.mock('../../../services/api/assignmentApi', () => ({
  __esModule: true,
  default: { getUserAssignments: jest.fn() },
}));

// Monday 30 Nov 2026, 15:00 in America/Chicago
const NOW = '2026-11-30T21:00:00.000Z';
const A1 = {
  assignmentId: 'a1', programId: 'p1', programName: 'Speed Ladder', assignmentType: 'team',
  teamId: 't1', teamName: 'Hawks', isRecurring: false, status: 'cancelled', completedDates: [],
  startDate: '2026-11-30T00:00:00.000Z',
};
const A2 = { ...A1, assignmentId: 'a2', status: 'scheduled' };

const mount = async () => {
  render(<NextTrainingWidget userId="user-me" />);
  await act(async () => {});
};

beforeEach(() => {
  expect(new Date('2026-11-30T00:00:00.000Z').getDate()).toBe(29);
  jest.useFakeTimers({
    now: new Date(NOW),
    doNotFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval', 'setImmediate', 'clearImmediate', 'nextTick', 'queueMicrotask'],
  });
  mockNavigate.mockReset();
  assignmentApi.getUserAssignments.mockReset();
  jest.spyOn(console, 'error').mockImplementation(() => {});
});
afterEach(() => {
  jest.useRealTimers();
  jest.restoreAllMocks();
});

describe('NextTrainingWidget on the coach\'s day (America/Chicago)', () => {
  it('AC-1: a portal assignment for today shows TODAY (cancelled one ignored)', async () => {
    assignmentApi.getUserAssignments.mockResolvedValue([A1, A2]);
    await mount();
    expect(screen.getByText('TODAY')).toBeTruthy();
    expect(screen.getByText('Speed Ladder')).toBeTruthy();
    expect(screen.queryByText('No Upcoming Training')).toBeNull();
  });

  it('AC-2: tapping the widget opens PlanDetails for a2 / p1', async () => {
    assignmentApi.getUserAssignments.mockResolvedValue([A1, A2]);
    await mount();
    fireEvent.press(screen.getByText('Speed Ladder'));
    expect(mockNavigate).toHaveBeenCalledWith('Training', {
      screen: 'PlanDetails',
      params: { programId: 'p1', programName: 'Speed Ladder', assignmentId: 'a2' },
    });
  });

  it('AC-3: two days ahead is UPCOMING "in 2 days" on Wednesday, Dec 2; one day ahead is tomorrow', async () => {
    assignmentApi.getUserAssignments.mockResolvedValue([{ ...A2, startDate: '2026-12-02T00:00:00.000Z' }]);
    await mount();
    expect(screen.getByText('UPCOMING')).toBeTruthy();
    expect(screen.getByText('Wednesday, Dec 2')).toBeTruthy();
    expect(screen.getByText('Your next training is in 2 days. Tap to view details.')).toBeTruthy();
  });

  it('AC-3: one day ahead is UPCOMING and tomorrow', async () => {
    assignmentApi.getUserAssignments.mockResolvedValue([{ ...A2, startDate: '2026-12-01T00:00:00.000Z' }]);
    await mount();
    expect(screen.getByText('UPCOMING')).toBeTruthy();
    expect(screen.queryByText('TODAY')).toBeNull();
    expect(screen.getByText('Your next training is tomorrow. Tap to view details.')).toBeTruthy();
  });

  it('AC-4: a past day shows No Upcoming Training', async () => {
    assignmentApi.getUserAssignments.mockResolvedValue([{ ...A2, startDate: '2026-11-29T00:00:00.000Z' }]);
    await mount();
    expect(screen.getByText('No Upcoming Training')).toBeTruthy();
  });
});
