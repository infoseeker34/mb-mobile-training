// A plan longer than the 60-minute XP cap, and the POST /sessions/:id/complete response the server
// (mb-cloud-services P3b.2 + P9.11, services/gamification-service) returns for it when every item
// is trained in full. Rate 8 XP/min. Budget 60 min, used in plan order:
//   item 1: 45 min -> base 360, time bonus 36 -> 396
//   item 2: 30 min trained, only 15 min of budget left -> base 120, time bonus 12 -> 132
//   total: base 480, time bonus 48 -> 528 (an uncapped sum would be 600 + 60)
const plan = {
  programId: 'plan-long',
  name: 'Long Plan',
  difficulty: 'medium',
  tasks: [
    { taskId: 't1', planTaskId: 'pt1', name: 'Endurance Block', timeTarget: 45, xpPerMinute: 8, primaryVideoUrl: null },
    { taskId: 't2', planTaskId: 'pt2', name: 'Ball Handling', timeTarget: 30, xpPerMinute: 8, primaryVideoUrl: null },
  ],
};

const response = {
  status: 'success',
  data: {
    session: {
      sessionId: 's1',
      status: 'completed',
      totalTime: 75,
      tasksCompleted: 2,
      tasksTotal: 2,
      baseXP: 480,
      bonusXP: 48,
      totalXP: 528,
      performanceData: [
        { planTaskId: 'pt1', taskId: 't1', taskName: 'Endurance Block', timeTarget: 45, xpRate: 8, timeSpent: 45, completed: true, performanceMet: false, xpEarned: 396 },
        { planTaskId: 'pt2', taskId: 't2', taskName: 'Ball Handling', timeTarget: 30, xpRate: 8, timeSpent: 30, completed: true, performanceMet: false, xpEarned: 132 },
      ],
    },
    xpCalculation: { baseXP: 480, timeBonus: 48, performanceBonus: 0, totalXP: 528 },
    levelInfo: { oldLevel: 1, newLevel: 1, leveledUp: false, levelsGained: 0, totalXP: 528, xpToNextLevel: 472 },
  },
};

module.exports = { plan, response };
