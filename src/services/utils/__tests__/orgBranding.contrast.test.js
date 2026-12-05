import { resolveActiveBrandColors } from '../orgBranding';
import { contrastRatio } from '../contrast';

const DEFAULTS = { primary: '#E46617', accent: '#E46617' };
const org = (primaryColor, accentColor = primaryColor, extra = {}) => ({
  isActive: true,
  tenancyType: 'enterprise',
  branding: { primaryColor, accentColor },
  ...extra,
});

// Find a grey whose ratio against Coal Black is just at/above 3:1 and one a step below.
const grey = (n) => '#' + n.toString(16).padStart(2, '0').repeat(3);
const ratio = (n) => contrastRatio(grey(n), '#050505');
let boundary = 0;
while (ratio(boundary) < 3) boundary += 1;

describe('resolveActiveBrandColors: 3:1 contrast guard against Coal Black (OQ-1 b)', () => {
  it('AC-T16: a navy #0b3d91 falls back to the default', () => {
    expect(resolveActiveBrandColors([org('#0b3d91')], DEFAULTS)).toEqual(DEFAULTS);
  });
  it('AC-T16: a colour at or above 3:1 is kept', () => {
    expect(ratio(boundary)).toBeGreaterThanOrEqual(3);
    expect(resolveActiveBrandColors([org(grey(boundary))], DEFAULTS)).toEqual({
      primary: grey(boundary), accent: grey(boundary),
    });
  });
  it('AC-T16: a colour one step below 3:1 falls back', () => {
    expect(ratio(boundary - 1)).toBeLessThan(3);
    expect(resolveActiveBrandColors([org(grey(boundary - 1))], DEFAULTS)).toEqual(DEFAULTS);
  });
  it('AC-T16: primary and accent are guarded independently', () => {
    expect(resolveActiveBrandColors([org('#ffcc00', '#0b3d91')], DEFAULTS)).toEqual({
      primary: '#ffcc00', accent: DEFAULTS.accent,
    });
  });
  it('AC-T16: a malformed value falls back', () => {
    expect(resolveActiveBrandColors([org('not-a-colour')], DEFAULTS)).toEqual(DEFAULTS);
    expect(resolveActiveBrandColors([org('#12345')], DEFAULTS)).toEqual(DEFAULTS);
  });
  it('AC-T16/AC-9: a personal org, no active org, or no orgs use the default', () => {
    expect(resolveActiveBrandColors([org('#ffcc00', '#ffcc00', { tenancyType: 'personal', isPersonal: true })], DEFAULTS)).toEqual(DEFAULTS);
    expect(resolveActiveBrandColors([org('#ffcc00', '#ffcc00', { isActive: false })], DEFAULTS)).toEqual(DEFAULTS);
    expect(resolveActiveBrandColors([], DEFAULTS)).toEqual(DEFAULTS);
    expect(resolveActiveBrandColors(undefined, DEFAULTS)).toEqual(DEFAULTS);
  });
});
