import fs from 'fs';
import path from 'path';
import Colors from '../constants/Colors';

// AC-P3-1 (whole app): no colour literal anywhere in src/ outside constants/Colors.js, and no legacy
// light/blue Colors keys. Replaces the scoped scans added by P3.1-P3.5.
const SRC = path.resolve(__dirname, '..');
const SKIP_DIRS = new Set(['__tests__', '__fixtures__', 'node_modules']);
// File -> why it is excluded from the literal scan (path relative to src/).
const EXCLUDED = {
  'constants/Colors.js': 'the one place the palette is defined',
  // Unused mock screen, not in navigation. The human has not decided whether to delete it, so it stays
  // (and keeps four rgba() literals) until they do.
  'screens/messages/MessagesScreen.js': 'unused, unrouted mock kept until the human decides',
};
const LITERALS = [/#[0-9a-fA-F]{3,8}\b/, /\brgba?\(/, /['"](white|black)['"]/];
const stripComments = (s) => s.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '').replace(/\s\/\/ .*$/gm, '');

const walk = (dir) =>
  fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) return SKIP_DIRS.has(e.name) ? [] : walk(p);
    return /\.(js|jsx|ts|tsx)$/.test(e.name) ? [p] : [];
  });
const rel = (p) => path.relative(SRC, p).split(path.sep).join('/');
const files = walk(SRC).filter((f) => !(rel(f) in EXCLUDED));

describe('AC-P3-1: no colour literals in src/', () => {
  it('scans the app (guard against an empty scan)', () => {
    expect(files.length).toBeGreaterThan(50);
    expect(files.map(rel)).toEqual(expect.arrayContaining(['screens/training/TrainingScreen.js', 'navigation/MainNavigator.js', 'services/utils/orgBranding.js']));
  });

  it('AC-P3-1: every excluded file exists and has a reason', () => {
    Object.entries(EXCLUDED).forEach(([f, why]) => {
      expect(fs.existsSync(path.join(SRC, f))).toBe(true);
      expect(why.length).toBeGreaterThan(10);
    });
  });

  it('AC-P3-1: no #hex, rgb(), rgba(), white or black literal outside Colors.js', () => {
    const offenders = files.flatMap((f) => {
      const src = stripComments(fs.readFileSync(f, 'utf8'));
      return LITERALS.filter((re) => re.test(src)).map((re) => `${rel(f)} ${re}`);
    });
    expect(offenders).toEqual([]);
  });
});

describe('AC-P3-1: Colors.js has no legacy keys', () => {
  it.each(['white', 'black', 'primaryLight', 'lightBackground', 'streakFire', 'xpGradientStart', 'xpGradientEnd', 'gradientXP', 'warningLight', 'warningText', 'coachNoteBackground'])(
    'AC-P3-1: Colors.%s is gone', (key) => {
      expect(Object.keys(Colors)).not.toContain(key);
    });

  it('AC-P3-1: no light or blue colour is left in the palette; `info` is not blue', () => {
    const light = ['#ffffff', '#000000', '#f9fafb', '#f3f4f6', '#e5e7eb', '#d1d5db', '#fef3c7', '#92400e', '#3b82f6', '#0b3d91', '#145da0'];
    const values = JSON.stringify(Colors).toLowerCase();
    light.forEach((hex) => expect(values).not.toContain(hex));
    expect(Colors.info).toBe(Colors.palette.steamGrey);
    ['white', 'black', 'gray100', 'gray900', 'amberLight', 'amberDark'].forEach((k) => expect(Object.keys(Colors.palette)).not.toContain(k));
  });

  it('AC-P3-1: no source file reads a removed key', () => {
    const REMOVED = /\bColors\.(white|black|primaryLight|lightBackground|streakFire|xpGradientStart|xpGradientEnd|gradientXP|warningLight|warningText|coachNoteBackground)\b/;
    const offenders = walk(SRC).filter((f) => REMOVED.test(stripComments(fs.readFileSync(f, 'utf8')))).map(rel);
    expect(offenders).toEqual([]);
  });
});

// Role-key hygiene moved here from the scoped P3.1/P3.3/P3.5 scans: these keys still exist in Colors.js
// (other screens may use them), but these screens must use the role keys instead.
const FORBIDDEN_IN = [
  { files: ['screens/training/TrainingScreen.js', 'components/AssignmentModal.js'], keys: ['lightGray', 'info', 'textTertiary', 'buttonSecondary'] },
  { files: ['screens/calendar/CalendarScreen.js'], keys: ['lightGray', 'info', 'textTertiary', 'buttonSecondary', 'warning'] },
  { files: ['screens/profile/ProfileScreen.js', 'components/OrgSwitcherModal.js', 'components/OrgBrandLogo.js'], keys: ['lightGray', 'info', 'textTertiary', 'buttonSecondary', 'textInverse', 'warning', 'buttonPrimary'] },
  {
    files: ['LoginScreen', 'SignUpScreen', 'VerifyEmailScreen', 'AccountTypeScreen', 'ConsentScreen', 'ProfileSetupScreen', 'AddAthleteScreen'].map((f) => `screens/auth/${f}.js`),
    keys: ['info', 'textTertiary', 'textInverse', 'warning', 'buttonPrimary'],
  },
];
const FILE_KEYS = FORBIDDEN_IN.flatMap(({ files, keys }) => files.map((f) => [f, keys]));

describe('AC-P3-1: screens use role keys, not the old aliases', () => {
  it.each(FILE_KEYS)('%s uses none of the aliases %j', (f, keys) => {
    const src = stripComments(fs.readFileSync(path.join(SRC, f), 'utf8'));
    expect(src).not.toMatch(new RegExp(`Colors\\.(${keys.join('|')})\\b`));
  });

  it.each(FORBIDDEN_IN.flatMap(({ files }) => files).filter((f) => f.startsWith('screens/auth/')))(
    'AC-T8: %s has no alpha-suffixed colour (Colors.x + \'..\') and no fontWeight', (f) => {
      const src = stripComments(fs.readFileSync(path.join(SRC, f), 'utf8'));
      expect(src).not.toMatch(/Colors\.\w+ \+ '/);
      expect(src).not.toMatch(/fontWeight/);
    });
});
