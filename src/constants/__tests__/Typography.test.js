import fs from 'fs';
import path from 'path';
import Typography, { labelFor } from '../Typography';

describe('Typography roles', () => {
  it('AC-1: display is Big Shoulders Display Black, uppercase, with no fontWeight', () => {
    expect(Typography.display.fontFamily).toBe('BigShouldersDisplay-Black');
    expect(Typography.display.textTransform).toBe('uppercase');
    expect(Typography.display).not.toHaveProperty('fontWeight');
  });

  it('AC-1: label is Barlow Condensed SemiBold with 0.04-0.1em letter-spacing and no fontWeight', () => {
    const l = labelFor(14);
    expect(l.fontFamily).toBe('BarlowCondensed-SemiBold');
    expect(l).not.toHaveProperty('fontWeight');
    expect(l.letterSpacing / 14).toBeGreaterThanOrEqual(0.04);
    expect(l.letterSpacing / 14).toBeLessThanOrEqual(0.1);
    expect(Typography.label.fontFamily).toBe('BarlowCondensed-SemiBold');
  });

  it('AC-1: body is Barlow Regular with no fontWeight', () => {
    expect(Typography.body.fontFamily).toBe('Barlow-Regular');
    expect(Typography.body).not.toHaveProperty('fontWeight');
  });
});

describe('Frame uses the roles', () => {
  const read = (p) => fs.readFileSync(path.join(__dirname, '../../..', p), 'utf8');

  it('AC-1: shared Button text uses the label role and no fontWeight', () => {
    const src = read('src/components/common/Button.js');
    expect(src).toMatch(/labelFor|Typography\.label/);
    expect(src).not.toMatch(/fontWeight/);
  });

  it('AC-1: navigator header titles use display and tab labels use label, no fontWeight', () => {
    const src = read('src/navigation/MainNavigator.js');
    expect(src).toMatch(/Typography\.display/);
    expect(src).toMatch(/labelFor|Typography\.label/);
    expect(src).not.toMatch(/fontWeight/);
  });
});
