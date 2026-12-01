/**
 * Assignment days.
 *
 * The coach picks a day and the portal stores it as UTC midnight, so an assignment's day is the UTC
 * date of its `startDate`. "Today" is the device's local date. Days are compared as `YYYY-MM-DD`
 * strings, never by parsing one back with `new Date('YYYY-MM-DD')` (that is UTC midnight, which is
 * the previous evening west of UTC).
 */

const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const DAY_MS = 24 * 60 * 60 * 1000;

const pad = (n) => String(n).padStart(2, '0');
const toDay = (y, m, d) => `${y}-${pad(m + 1)}-${pad(d)}`;
const parts = (day) => {
  const [y, m, d] = day.split('-').map(Number);
  return { y, m: m - 1, d };
};

/** The day the coach picked: the UTC date of an assignment's `startDate`. */
export const assignmentDay = (startDate) => new Date(startDate).toISOString().split('T')[0];

/** The device's local date. */
export const localToday = (now = new Date()) => toDay(now.getFullYear(), now.getMonth(), now.getDate());

/** `day` plus a number of calendar days (negative to go back). */
export const addDays = (day, n) => {
  const { y, m, d } = parts(day);
  return new Date(Date.UTC(y, m, d + n)).toISOString().split('T')[0];
};

/** `day` plus a number of calendar months, in the same way `Date#setMonth` does. */
export const addMonths = (day, n) => {
  const { y, m, d } = parts(day);
  const date = new Date(y, m + n, d);
  return toDay(date.getFullYear(), date.getMonth(), date.getDate());
};

/** Whole calendar days from `from` to `to` (negative when `to` is earlier). */
export const daysBetween = (from, to) => {
  const a = parts(from);
  const b = parts(to);
  return Math.round((Date.UTC(b.y, b.m, b.d) - Date.UTC(a.y, a.m, a.d)) / DAY_MS);
};

/** The day of the week of `day`, 0 (Sunday) to 6. */
export const weekdayOf = (day) => {
  const { y, m, d } = parts(day);
  return new Date(Date.UTC(y, m, d)).getUTCDay();
};

/** "Wednesday, Dec 2" */
export const formatDay = (day) => {
  const { m, d } = parts(day);
  return `${WEEKDAYS[weekdayOf(day)]}, ${MONTHS[m]} ${d}`;
};

/** "Dec 2" */
export const formatShortDay = (day) => {
  const { m, d } = parts(day);
  return `${MONTHS[m]} ${d}`;
};

/** True when `startDate` is something `new Date()` can read as a moment in time. */
const isReadable = (value) =>
  value !== undefined && value !== null && value !== '' && !Number.isNaN(new Date(value).getTime());

const NO_END_DAYS = 90;

/**
 * The days an assignment falls on, as sorted 'YYYY-MM-DD' strings. This is the one rule both Home and
 * the Calendar use, and it works only on day strings (never a local `Date`), so it gives the same days in
 * every time zone.
 *
 * - A missing or unparseable `startDate` gives `[]` (the caller skips the assignment).
 * - One-off: the start day.
 * - Recurring: every day from the start day to the last day, inclusive, kept by frequency: daily keeps
 *   all, weekly keeps `daysOfWeek` (all when empty), monthly keeps the start day of each month. The last
 *   day is the `endDate` day, or the later of start + 90 days and `today` + 90 days when there is no
 *   usable `endDate` or it is further out than that (which keeps the walk short).
 *
 * @param {object} assignment
 * @param {string} [today] 'YYYY-MM-DD', the device's local date
 */
export const occurrenceDays = (assignment, today = localToday()) => {
  if (!isReadable(assignment.startDate)) return [];
  const start = assignmentDay(assignment.startDate);
  if (!assignment.isRecurring) return [start];

  // The window: the later of start + 90 days and today + 90 days. It is the last day when there is no
  // (or an unparseable) endDate, and it caps a far-future endDate so the walk stays short.
  const startPlus = addDays(start, NO_END_DAYS);
  const todayPlus = addDays(today, NO_END_DAYS);
  const window = startPlus > todayPlus ? startPlus : todayPlus;
  const end = isReadable(assignment.endDate) ? assignmentDay(assignment.endDate) : window;
  const last = end < window ? end : window;

  const days = [];
  if (assignment.recurrenceFrequency === 'monthly') {
    for (let k = 0, day = start; day <= last; k += 1, day = addMonths(start, k)) days.push(day);
    return days;
  }

  const every = assignment.recurrenceFrequency === 'daily';
  const weekdays = assignment.daysOfWeek || [];
  const all = every || weekdays.length === 0;
  let weekday = weekdayOf(start);
  for (let day = start; day <= last; day = addDays(day, 1), weekday = (weekday + 1) % 7) {
    if (all || weekdays.includes(weekday)) days.push(day);
  }
  return days;
};
