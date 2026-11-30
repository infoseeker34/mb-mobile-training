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
