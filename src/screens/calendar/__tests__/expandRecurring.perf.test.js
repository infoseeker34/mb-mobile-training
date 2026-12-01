import { expandRecurringAssignment } from '../CalendarScreen';

jest.mock('../../../services/api/assignmentApi', () => ({ __esModule: true, default: {} }));
jest.mock('../../../contexts/AuthContext', () => ({ useAuth: () => ({ user: null }) }));
jest.mock('@react-navigation/native', () => ({ useFocusEffect: () => {} }));
jest.mock('expo-linear-gradient', () => ({ LinearGradient: 'LinearGradient' }));
jest.mock('@expo/vector-icons', () => ({ Ionicons: 'Ionicons' }));

const TODAY = '2026-11-30';
const base = {
  programName: 'Drills', assignmentType: 'team', isRecurring: true, status: 'scheduled', completedDates: [],
  daysOfWeek: [1, 4], recurrenceFrequency: 'weekly',
};

describe('expandRecurringAssignment cost', () => {
  it('AC-T2: expanding 50 assignments with no end date, the fastest of 5 runs is under 50 ms', () => {
    const list = Array.from({ length: 50 }, (_, i) => ({
      ...base, assignmentId: `a${i}`, recurrenceFrequency: i % 2 ? 'daily' : 'weekly',
      startDate: '2026-06-01T00:00:00.000Z', endDate: null,
    }));
    list.forEach((a) => expandRecurringAssignment(a, TODAY)); // warm up
    const runs = [];
    for (let r = 0; r < 5; r += 1) {
      const t0 = performance.now();
      list.forEach((a) => expandRecurringAssignment(a, TODAY));
      runs.push(performance.now() - t0);
    }
    expect(Math.min(...runs)).toBeLessThan(50);
  });

  it('AC-T2: a daily assignment ending in 2099 gives at most the 90-day window of events', () => {
    const events = expandRecurringAssignment(
      { ...base, assignmentId: 'far', recurrenceFrequency: 'daily', startDate: '2026-11-30T00:00:00.000Z', endDate: '2099-12-31T00:00:00.000Z' },
      TODAY,
    );
    expect(events).toHaveLength(91);
    expect(events[events.length - 1].date).toBe('2027-02-28');
  });
});
