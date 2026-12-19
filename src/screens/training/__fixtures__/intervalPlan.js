// A plan as GET /plans/:id returns it once tasks carry intervals (IT P1.2): 3 x 30 s work, 30 s rest.
// The server sends `reps` = intervals.summary for old builds, and `timeTarget` in whole minutes.
export const INTERVALS_3x30 = {
  workSeconds: 30,
  restSeconds: 30,
  rounds: 3,
  totalSeconds: 150,
  summary: '3 × 30 s, 30 s rest',
};

export const intervalItem = (over = {}) => ({
  taskId: 't-int',
  planTaskId: 'pt-int',
  name: 'Stop & Go Lines',
  timeTarget: 3,
  durationSeconds: 150,
  intervals: INTERVALS_3x30,
  reps: INTERVALS_3x30.summary,
  xpPerMinute: 10,
  primaryVideoUrl: null,
  ...over,
});

export const plainItem = (over = {}) => ({
  taskId: 't-plain',
  planTaskId: 'pt-plain',
  name: 'Form Shooting',
  timeTarget: 2,
  durationSeconds: 120,
  intervals: null,
  xpPerMinute: 10,
  primaryVideoUrl: null,
  ...over,
});

export const intervalPlan = (tasks = [intervalItem(), plainItem()]) => ({
  programId: 'plan-int',
  name: 'Interval Plan',
  difficulty: 'medium',
  tasks,
});
