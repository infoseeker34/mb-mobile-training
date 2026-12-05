import { contrastRatio } from '../contrast';

describe('contrastRatio (WCAG 2.1)', () => {
  it('black on white is 21:1, same colour is 1:1', () => {
    expect(contrastRatio('#000000', '#ffffff')).toBeCloseTo(21, 5);
    expect(contrastRatio('#123456', '#123456')).toBeCloseTo(1, 5);
  });
  it('accepts #rgb shorthand and is symmetric', () => {
    expect(contrastRatio('#fff', '#000')).toBeCloseTo(21, 5);
    expect(contrastRatio('#050505', '#ffffff')).toBeCloseTo(contrastRatio('#ffffff', '#050505'), 10);
  });
  it('matches the design table: Firebox Orange on Coal Black is about 6.0', () => {
    expect(contrastRatio('#E46617', '#050505')).toBeGreaterThan(5.9);
    expect(contrastRatio('#E46617', '#050505')).toBeLessThan(6.2);
  });
});
