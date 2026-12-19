import { estimateSessionXP } from '../sessionXp';

const item = (over = {}) => ({ xpRate: 10, timeTarget: 3, durationSeconds: 150, minutes: 0, completed: true, ...over });

describe('estimateSessionXP for interval items (IT P3.4, AC-9)', () => {
  it('AC-3: the full total (2.5 min) earns 25 + the 10% time bonus', () => {
    expect(estimateSessionXP([item({ minutes: 2.5 })])).toBe(27);
  });

  it('AC-4: 1.25 min trained earns the XP of 1.25 min, no bonus', () => {
    expect(estimateSessionXP([item({ minutes: 1.25 })])).toBe(12);
  });

  it('AC-9: within 1 s of the total counts as full, with the bonus', () => {
    expect(estimateSessionXP([item({ minutes: 149 / 60 })])).toBe(27); // exactly 1 s short
    expect(estimateSessionXP([item({ minutes: 2.49 })])).toBe(27); // 149.4 s
  });

  it('AC-9: more than 1 s short is not full', () => {
    expect(estimateSessionXP([item({ minutes: 148.9 / 60 })])).toBe(24);
    expect(estimateSessionXP([item({ minutes: 2.48 })])).toBe(24); // 148.8 s
  });

  it('AC-9: the target is the exact duration, not the rounded-up minutes', () => {
    expect(estimateSessionXP([item({ minutes: 3 })])).toBe(27);
    expect(estimateSessionXP([item({ xpRate: 20, minutes: 3 })])).toBe(55);
  });

  it('AC-6: a skipped or unstarted interval item earns nothing', () => {
    expect(estimateSessionXP([item({ completed: false, minutes: 1.5 })])).toBe(0);
    expect(estimateSessionXP([item({ minutes: 0 })])).toBe(0);
  });

  it('AC-T: a record without durationSeconds keeps the whole-minute rule', () => {
    expect(estimateSessionXP([item({ durationSeconds: undefined, minutes: 2.9 })])).toBe(29);
    expect(estimateSessionXP([item({ durationSeconds: null, minutes: 3 })])).toBe(33);
  });

  it('AC-T: interval items share the 60-minute budget with plain ones', () => {
    const items = [item({ xpRate: 1, timeTarget: 59, durationSeconds: 3540, minutes: 59 }), item({ minutes: 2.5 })];
    // item 1: 59 + 5 bonus; item 2 has 1 min of budget left: 10 + 1 bonus (it was fully trained)
    expect(estimateSessionXP(items)).toBe(59 + 5 + 10 + 1);
  });
});
