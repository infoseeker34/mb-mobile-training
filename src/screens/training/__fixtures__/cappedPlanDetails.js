// Plan details as the API returns them once the server applies the 60-minute session XP rule (TD P9.16):
// a Medium plan of 30, 25 and 20 minutes (75 in all) earns 240 + 200 + 40 = 480 XP.
export const cappedPlan = {
  programId: 'plan-capped',
  name: 'Long Medium Plan',
  difficulty: 'medium',
  sportCategory: 'basketball',
  estimatedDuration: 75,
  totalXp: 480,
  tasks: [
    { taskId: 't1', planTaskId: 'pt1', name: 'Endurance Block', timeTarget: 30, xpPerMinute: 8, xp: 240 },
    { taskId: 't2', planTaskId: 'pt2', name: 'Ball Handling', timeTarget: 25, xpPerMinute: 8, xp: 200 },
    { taskId: 't3', planTaskId: 'pt3', name: 'Free Throws', timeTarget: 20, xpPerMinute: 8, xp: 40 },
  ],
};
