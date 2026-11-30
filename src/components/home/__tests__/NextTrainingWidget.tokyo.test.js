/**
 * @jest-timezone Asia/Tokyo
 */

import React from 'react';
import { render, screen, act } from '@testing-library/react-native';
import NextTrainingWidget from '../NextTrainingWidget';
import assignmentApi from '../../../services/api/assignmentApi';

jest.mock('@react-navigation/native', () => ({ useNavigation: () => ({ navigate: jest.fn() }) }));
jest.mock('../../../services/api/assignmentApi', () => ({
  __esModule: true,
  default: { getUserAssignments: jest.fn() },
}));

// Monday 30 Nov 2026, 12:00 in Asia/Tokyo
const NOW = '2026-11-30T03:00:00.000Z';
const A1 = {
  assignmentId: 'a1', programId: 'p1', programName: 'Speed Ladder', assignmentType: 'team',
  isRecurring: false, status: 'cancelled', completedDates: [], startDate: '2026-11-30T00:00:00.000Z',
};
const A2 = { ...A1, assignmentId: 'a2', status: 'scheduled' };

describe('NextTrainingWidget east of UTC', () => {
  beforeEach(() => {
    jest.useFakeTimers({
      now: new Date(NOW),
      doNotFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval', 'setImmediate', 'clearImmediate', 'nextTick', 'queueMicrotask'],
    });
  });
  afterEach(() => jest.useRealTimers());

  it('AC-11: the AC-1 input still shows TODAY', async () => {
    expect(new Date('2026-11-30T00:00:00.000Z').getDate()).toBe(30);
    assignmentApi.getUserAssignments.mockResolvedValue([A1, A2]);
    render(<NextTrainingWidget userId="user-me" />);
    await act(async () => {});
    expect(screen.getByText('TODAY')).toBeTruthy();
    expect(screen.getByText('Speed Ladder')).toBeTruthy();
  });
});
