import { occurrenceDays } from '../assignmentDates';

const W = {
  assignmentId: 'w1', isRecurring: true, recurrenceFrequency: 'weekly', daysOfWeek: [1],
  startDate: '2026-11-30T00:00:00.000Z', endDate: '2026-12-21T00:00:00.000Z',
};
const TODAY = '2026-11-30';

describe('occurrenceDays', () => {
  it('AC-T1: a one-off assignment is its start day', () => {
    expect(occurrenceDays({ isRecurring: false, startDate: '2026-12-02T00:00:00.000Z' }, TODAY)).toEqual(['2026-12-02']);
  });

  it('AC-T1: weekly keeps the chosen weekdays, inclusive of both ends', () => {
    expect(occurrenceDays(W, TODAY)).toEqual(['2026-11-30', '2026-12-07', '2026-12-14', '2026-12-21']);
    expect(occurrenceDays({ ...W, daysOfWeek: [1, 3] }, TODAY)).toEqual([
      '2026-11-30', '2026-12-02', '2026-12-07', '2026-12-09', '2026-12-14', '2026-12-16', '2026-12-21',
    ]);
  });

  it('AC-T1: weekly with no weekdays is every day', () => {
    expect(occurrenceDays({ ...W, daysOfWeek: [], endDate: '2026-12-02T00:00:00.000Z' }, TODAY))
      .toEqual(['2026-11-30', '2026-12-01', '2026-12-02']);
  });

  it('AC-T1: daily is every day, across a daylight-saving change', () => {
    expect(occurrenceDays({ ...W, recurrenceFrequency: 'daily', daysOfWeek: [], startDate: '2027-03-12T00:00:00.000Z', endDate: '2027-03-16T00:00:00.000Z' }, '2027-03-12'))
      .toEqual(['2027-03-12', '2027-03-13', '2027-03-14', '2027-03-15', '2027-03-16']);
  });

  it('AC-T1: monthly is the start day of each month', () => {
    expect(occurrenceDays({ ...W, recurrenceFrequency: 'monthly', daysOfWeek: [], startDate: '2026-11-15T00:00:00.000Z', endDate: '2027-01-20T00:00:00.000Z' }, TODAY))
      .toEqual(['2026-11-15', '2026-12-15', '2027-01-15']);
  });

  it('AC-T1: no end date runs to the later of start + 90 and today + 90', () => {
    const days = occurrenceDays({ ...W, startDate: '2026-08-03T00:00:00.000Z', endDate: null }, TODAY);
    expect(days[0]).toBe('2026-08-03');
    expect(days[days.length - 1]).toBe('2027-02-22');
    const future = occurrenceDays({ ...W, daysOfWeek: [], recurrenceFrequency: 'daily', startDate: '2027-06-01T00:00:00.000Z', endDate: undefined }, TODAY);
    expect(future[future.length - 1]).toBe('2027-08-30');
  });

  it('AC-13: an unparseable end date is treated as no end date', () => {
    const days = occurrenceDays({ ...W, endDate: 'not-a-date' }, TODAY);
    expect(days[days.length - 1]).toBe('2027-02-22');
  });

  it('AC-10: a missing or unparseable start date gives no days', () => {
    [undefined, null, '', 'not-a-date'].forEach((startDate) => {
      expect(occurrenceDays({ ...W, startDate }, TODAY)).toEqual([]);
      expect(occurrenceDays({ isRecurring: false, startDate }, TODAY)).toEqual([]);
    });
  });

  it('AC-T1: an end date before the start gives no days', () => {
    expect(occurrenceDays({ ...W, endDate: '2026-11-01T00:00:00.000Z' }, TODAY)).toEqual([]);
  });

  it('AC-T1: a readable end date is honoured exactly, even far past the 90-day window', () => {
    const weekly = { ...W, startDate: '2026-11-30T00:00:00.000Z', endDate: '2027-11-22T00:00:00.000Z' };
    const days = occurrenceDays(weekly, TODAY);
    expect(days).toHaveLength(52);
    expect(days[0]).toBe('2026-11-30');
    expect(days[days.length - 1]).toBe('2027-11-22');
    const far = occurrenceDays({ ...W, recurrenceFrequency: 'daily', daysOfWeek: [], endDate: '2099-12-31T00:00:00.000Z' }, TODAY);
    expect(far[far.length - 1]).toBe('2099-12-31');
  });

  it('AC-T1: an end date inside the window is kept as is', () => {
    const days = occurrenceDays({ ...W, recurrenceFrequency: 'daily', daysOfWeek: [], endDate: '2026-12-02T00:00:00.000Z' }, TODAY);
    expect(days).toEqual(['2026-11-30', '2026-12-01', '2026-12-02']);
  });

  it('AC-T2: 50 assignments with no end date, each about 180 days, give at most one day per calendar day of the window', () => {
    // start = today - 90, so the window (later of start + 90 and today + 90) is 180 days long
    const list = Array.from({ length: 50 }, (_, i) => ({
      ...W, recurrenceFrequency: i % 2 ? 'daily' : 'weekly', daysOfWeek: i % 2 ? [] : [1, 4],
      startDate: '2026-09-01T00:00:00.000Z', endDate: null,
    }));
    const results = list.map((a) => occurrenceDays(a, TODAY));
    results.forEach((days, i) => {
      expect(days[0] >= '2026-09-01').toBe(true);
      expect(days[days.length - 1] <= '2027-02-28').toBe(true);
      expect(days.length).toBeLessThanOrEqual(181);
      if (i % 2) expect(days).toHaveLength(181);
    });
    expect(results.reduce((n, d) => n + d.length, 0)).toBeLessThanOrEqual(50 * 181);
  });
});
