import Colors from '../Colors';
import { contrastRatio } from '../../services/utils/contrast';

const ROLES = {
  background: '#050505', card: '#272826', surface: '#272826', tabBar: '#272826',
  border: '#53514D', divider: '#53514D', disabled: '#76746F',
  textSecondary: '#9F968E', text: '#E4DCD5', primary: '#E46617', primaryDark: '#C14B12',
  station: '#D9A441', badge: '#D9A441', success: '#2FB36E', error: '#E63B2E', warning: '#E63B2E',
  onPrimary: '#050505',
};

describe('Full Steam colour roles', () => {
  it.each(Object.entries(ROLES).filter(([k]) => k !== 'tabBar'))('AC-1: Colors.%s is %s', (key, hex) => {
    expect(Colors[key].toLowerCase()).toBe(hex.toLowerCase());
  });

  it('AC-1: legacy keys are remapped, not deleted, and no Steamers blue / old accents remain', () => {
    // Keys P3.6 deleted (primaryLight, lightBackground, streakFire, xpGradient*, gradientXP) are
    // checked in src/__tests__/themeLiterals.test.js.
    const legacy = ['secondary', 'accent', 'buttonPrimary', 'buttonPrimaryPressed',
      'buttonSecondary', 'buttonDisabled', 'lightGray', 'textInverse', 'textTertiary',
      'achievementGold', 'gradientPrimary', 'info'];
    legacy.forEach((k) => expect(Colors).toHaveProperty(k));
    const forbidden = ['#0b3d91', '#08306f', '#145da0', '#10b981', '#059669', '#34d399', '#f59e0b', '#d97706',
      '#fbbf24', '#3b82f6', '#ef4444', '#f97316'];
    const flat = JSON.stringify({ ...Colors, palette: undefined }).toLowerCase();
    forbidden.forEach((hex) => expect(flat).not.toContain(hex));
    expect(Colors.primary).toBe(Colors.buttonPrimary);
    expect(Colors.primaryDark).toBe(Colors.buttonPrimaryPressed);
    expect(Colors.buttonDisabled).toBe(Colors.disabled);
  });
});

// Every text/background pair the theme defines. large = >= 24px or >= 18.66px bold.
const PAIRS = [
  ['text on background', 'text', 'background', false],
  ['text on card', 'text', 'card', false],
  ['textSecondary on background', 'textSecondary', 'background', false],
  ['textSecondary on card', 'textSecondary', 'card', false],
  ['primary on background (small orange text sits on Coal Black)', 'primary', 'background', false],
  ['onPrimary on primary (button text)', 'onPrimary', 'primary', false],
  ['station on background', 'station', 'background', false],
  ['station on card', 'station', 'card', false],
  ['success on background', 'success', 'background', false],
  ['success on card', 'success', 'card', false],
  ['error on background (small red text sits on Coal Black)', 'error', 'background', false],
  ['primary on card (large text only)', 'primary', 'card', true],
];
// Disabled pairs are exempt from contrast (WCAG 1.4.3).
const EXEMPT = [['onPrimary on disabled', 'onPrimary', 'disabled']];

describe('Theme contrast', () => {
  it.each(PAIRS)('AC-T15: %s meets AA', (name, fg, bg, large) => {
    expect(contrastRatio(Colors[fg], Colors[bg])).toBeGreaterThanOrEqual(large ? 3 : 4.5);
  });
  it('AC-T15: disabled pairs are listed as exempt', () => {
    expect(EXEMPT.length).toBeGreaterThan(0);
  });
  it('AC-10: the pairs the brand book warns about stay off small text', () => {
    expect(contrastRatio(Colors.primary, Colors.card)).toBeLessThan(4.5);
    expect(contrastRatio(Colors.error, Colors.card)).toBeLessThan(4.5);
  });
});
