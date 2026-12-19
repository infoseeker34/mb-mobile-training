/**
 * Helpers for the training session's XP.
 *
 * The server decides the XP (POST /api/gamification/sessions/:id/complete). `estimateSessionXP` is
 * only what the summary shows until that response arrives (or when the API does not send a total),
 * so it follows the server's rule: one shared budget of SESSION_XP_MINUTES_CAP minutes, used up
 * item by item in plan order, and the time bonus is worked out on the capped base. The performance
 * bonus is not estimated; the app does not track it.
 */

// Keep in step with SESSION_XP_MINUTES_CAP in mb-cloud-services (xp-calculator.ts).
export const SESSION_XP_MINUTES_CAP = 60;

// How a plan item is identified in a session: its plan item id, else its task id (older API).
export const itemKey = (task) => task.planTaskId || task.taskId;

// An interval item counts as fully trained within this many seconds of its exact duration (same
// rule as the server's scoreItems, IT P1.3). The epsilon only absorbs the float error of
// minutes * 60 (a value exactly 1 s short can land ~1e-14 under the line on the server).
export const FULL_WITHIN_SECONDS = 1;
const FLOAT_EPSILON = 1e-9;

/**
 * @param {Array<{xpRate: number, timeTarget: number, durationSeconds?: number|null, minutes: number, completed: boolean}>} items
 *   in plan order; `minutes` is the time actually trained. `durationSeconds` is the exact duration
 *   of an interval item (from the session-start record); without it the whole-minute rule applies.
 * @returns {number} estimated total XP
 */
export function estimateSessionXP(items) {
  let budget = SESSION_XP_MINUTES_CAP;
  let total = 0;
  for (const { xpRate, timeTarget, durationSeconds, minutes, completed } of items) {
    const usable = completed === true && Number.isFinite(minutes) && minutes > 0;
    const exact = Number.isFinite(durationSeconds) && durationSeconds > 0 ? durationSeconds : null;
    const target = exact !== null ? exact / 60 : timeTarget;
    const full = usable && exact !== null && minutes * 60 >= exact - FULL_WITHIN_SECONDS - FLOAT_EPSILON;
    const trained = usable ? (full ? target : Math.min(minutes, target)) : 0;
    const earning = Math.min(trained, budget);
    budget -= earning;
    const base = Math.floor(earning * (xpRate || 0));
    const timeBonus = base > 0 && trained >= target ? Math.floor(base * 0.1) : 0;
    total += base + timeBonus;
  }
  return total;
}

// The XP the server awarded, or null when the response carries none (an API before TL P3b.2).
export function serverTotalXP(data) {
  const value = data?.session?.totalXP ?? data?.xpCalculation?.totalXP;
  return typeof value === 'number' && Number.isFinite(value) ? value : null;
}
