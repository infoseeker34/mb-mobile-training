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
  it('AC-T2: the event time is formatted once per assignment, not once per day', () => {
    const spy = jest.spyOn(Date.prototype, 'toLocaleTimeString');
    const list = Array.from({ length: 50 }, (_, i) => ({
      ...base, assignmentId: `a${i}`, recurrenceFrequency: 'daily', isAllDay: false,
      startDate: '2026-09-01T00:00:00.000Z', endDate: null,
    }));
    const events = list.flatMap((a) => expandRecurringAssignment(a, TODAY));
    expect(events).toHaveLength(50 * 181);
    expect(spy).toHaveBeenCalledTimes(50);
    spy.mockRestore();
  });

  it('AC-T2: an all-day assignment never formats a time', () => {
    const spy = jest.spyOn(Date.prototype, 'toLocaleTimeString');
    expandRecurringAssignment({ ...base, assignmentId: 'x', isAllDay: true, startDate: '2026-09-01T00:00:00.000Z', endDate: null }, TODAY);
    expect(spy).not.toHaveBeenCalled();
    spy.mockRestore();
  });

  it('AC-T1: a year-long weekly assignment gives every Monday to its end date', () => {
    const events = expandRecurringAssignment(
      { ...base, assignmentId: 'year', daysOfWeek: [1], startDate: '2026-11-30T00:00:00.000Z', endDate: '2027-11-22T00:00:00.000Z' },
      TODAY,
    );
    expect(events).toHaveLength(52);
    expect(events[51].date).toBe('2027-11-22');
  });
});
