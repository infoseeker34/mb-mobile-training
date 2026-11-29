// A plan as the API returned it before phases: no phase, reps, game, xp or planTaskId.
export const legacyPlan = {
  programId: 'plan-legacy',
  name: 'Shooting Fundamentals',
  description: 'Build a reliable jump shot.',
  difficulty: 'medium',
  sportCategory: 'basketball',
  estimatedDurationMinutes: 30,
  totalXp: 240,
  tasks: [
    {
      taskId: 't1',
      name: 'Form Shooting',
      description: 'Close-range form work',
      timeTarget: 10,
      xpPerMinute: 8,
      primaryVideoUrl: 'https://example.com/form.mp4',
      instructions: 'Keep your elbow in.',
      equipment: ['Ball', 'Hoop'],
    },
    { taskId: 't2', name: 'Free Throws', timeTarget: 20, xpPerMinute: 8 },
  ],
};
