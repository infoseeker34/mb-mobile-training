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

/**
 * @param {Array<{xpRate: number, timeTarget: number, minutes: number, completed: boolean}>} items
 *   in plan order; `minutes` is the time actually trained
 * @returns {number} estimated total XP
 */
export function estimateSessionXP(items) {
  let budget = SESSION_XP_MINUTES_CAP;
  let total = 0;
  for (const { xpRate, timeTarget, minutes, completed } of items) {
    const usable = completed === true && Number.isFinite(minutes) && minutes > 0;
    const trained = usable ? Math.min(minutes, timeTarget) : 0;
    const earning = Math.min(trained, budget);
    budget -= earning;
    const base = Math.floor(earning * (xpRate || 0));
    const timeBonus = base > 0 && trained >= timeTarget ? Math.floor(base * 0.1) : 0;
    total += base + timeBonus;
  }
  return total;
}

// The XP the server awarded, or null when the response carries none (an API before TL P3b.2).
export function serverTotalXP(data) {
  const value = data?.session?.totalXP ?? data?.xpCalculation?.totalXP;
  return typeof value === 'number' && Number.isFinite(value) ? value : null;
}
