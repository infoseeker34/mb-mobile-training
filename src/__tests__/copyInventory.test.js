import fs from 'fs';
import path from 'path';

// AC-P4-2 / BR-E3: no retired game word or emoji remains in the athlete app (design 4.6, PRD 6 and 7 rule 6,
// decision D-05d), and the plain-area files carry no train word.
const SRC = path.resolve(__dirname, '..');
const SKIP_DIRS = new Set(['__tests__', '__fixtures__', 'node_modules']);
// File -> why it is excluded from every scan (path relative to src/).
const EXCLUDED = {
  // Unused, unrouted mock screen with emoji avatars and icons. The human has not decided whether to delete
  // it, so it stays (as in themeLiterals.test.js) until they do.
  'screens/messages/MessagesScreen.js': 'unused, unrouted mock kept until the human decides',
};
// PRD 6 "where plain words stay": sign-in, sign-up, consent, account type, profile setup, add athlete,
// profile, settings, organisations, messages, invitations, and the schedule form.
const PLAIN_AREAS = [
  /^screens\/auth\//,
  /^screens\/profile\//,
  /^screens\/messages\//,
  /^components\/(InviteDetailModal|OrgSwitcherModal|OrgBrandLogo|AssignmentModal)\.js$/,
];

const stripComments = (s) => s.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '').replace(/\s\/\/ .*$/gm, '');
// The user-facing text of a file: string and template literals plus JSX text, with comments and
// console.* lines and `new Error(` lines (developer errors thrown by the API layer, never rendered; the
// screens show their own strings) removed, and API paths skipped. Identifiers (handleCelebrate, currentStreak) are not text.
export const userText = (source) => {
  const code = stripComments(source).split('\n').filter((l) => !/\bconsole\.\w+\(|\bnew Error\(/.test(l)).join('\n');
  const out = [];
  const literal = /'((?:[^'\\\n]|\\.)*)'|"((?:[^"\\\n]|\\.)*)"|`((?:[^`\\]|\\.)*)`/g;
  let m;
  while ((m = literal.exec(code))) out.push(m[1] ?? m[2] ?? m[3]);
  // JSX text runs from a `>` or `}` to the next `<` or `{`; after a `}` it can also be object-literal code.
  const jsx = /([>}])([^<>{}]+)(?=[<{])/g;
  while ((m = jsx.exec(code))) if (m[1] === '>' || !/[;=()]|^\s*[,.]|:\s*$|^\s*async\b/.test(m[2])) out.push(m[2]);
  return out.map((t) => t.replace(/\$\{[^}]*\}/g, '').replace(/\s+/g, ' ').trim()).filter((t) => t && !t.startsWith('/'));
};

const walk = (dir) =>
  fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) return SKIP_DIRS.has(e.name) ? [] : walk(p);
    return /\.(js|jsx|ts|tsx)$/.test(e.name) ? [p] : [];
  });
const rel = (p) => path.relative(SRC, p).split(path.sep).join('/');
const files = walk(SRC).filter((f) => !(rel(f) in EXCLUDED));
const isPlain = (f) => PLAIN_AREAS.some((re) => re.test(rel(f)));
const texts = (f) => userText(fs.readFileSync(f, 'utf8'));

// Words retired by the Full Steam reskin (design 4.6). Each rule says what it is allowed to sit inside.
const RETIRED = [
  { re: /Steamers/i },
  { re: /Celebrat/i },
  { re: /Achievement Unlocked/i },
  { re: /Team Streak/i },
  { re: /Workout Complete/i },
  { re: /Start Training/i },
  { re: /Current Level/i },
  { re: /\bstreak\b/i, allow: /ON TRACK · DAY STREAK|on track, day streak/g },
  { re: /\bXP\b/, allow: /STEAM · XP/g },
];
// "Level" is retired outside the plain areas (sign-in keeps "Level up!"); it may only sit in the plain-word
// label or the spoken form of it (BR-S9 AC-8, BR-S10).
const RETIRED_OUTSIDE_PLAIN = [{ re: /\bLevel\b/i, allow: /STATION · LEVEL|station, level/g }];
// Emoji used as icons: PRD 7 rule 6 (outside the plain areas) and D-05d (everywhere in the athlete app).
const RULE6_EMOJI = ['🎉', '👋', '⚡', '🏆', '💪', '⚽'];
const D05D_EMOJI = ['📅', '⏱'];
const TRAIN_WORDS = /\b(steam|on track|lost steam|station|next stop|homework|whistle|full steam ahead|rest stop)\b/i;

const findings = (list, f, rules) =>
  list.flatMap((t) =>
    rules.filter(({ re, allow }) => re.test(allow ? t.replace(allow, '') : t)).map(({ re }) => `${rel(f)}: "${t}" matches ${re}`));
const emojiFindings = (list, f, emoji) =>
  list.flatMap((t) => emoji.filter((e) => t.includes(e)).map((e) => `${rel(f)}: "${t}" contains ${e}`));

describe('AC-P4-2: copy guard scans the app', () => {
  it('scans the app (guard against an empty scan)', () => {
    expect(files.length).toBeGreaterThan(50);
    expect(files.map(rel)).toEqual(expect.arrayContaining(['screens/training/TrainingScreen.js', 'screens/home/HomeScreen.js', 'components/home/NextTrainingWidget.js', 'screens/auth/LoginScreen.js']));
    expect(files.filter(isPlain).length).toBeGreaterThan(10);
    expect(files.flatMap(texts).length).toBeGreaterThan(500);
  });

  it('AC-P4-2: every excluded file exists and has a reason', () => {
    Object.entries(EXCLUDED).forEach(([f, why]) => {
      expect(fs.existsSync(path.join(SRC, f))).toBe(true);
      expect(why.length).toBeGreaterThan(10);
    });
  });

  it('AC-P4-2: the extractor sees literals and JSX text, not comments, logs or identifiers', () => {
    const sample = `// "Celebrate" here\n const handleCelebrate = () => {}; console.log('Streak');\n const a = 'Hello'; <Text>⏱️ {n} min</Text> <Text>Day Streak</Text>`;
    expect(userText(sample)).toEqual(['Hello', '⏱️', 'min', 'Day Streak']);
    expect(userText('const s = { celebrateButton: {}, b: 1 }; const t = `${level}, station`;')).toEqual([', station']);
  });
});

describe('AC-P4-2 / BR-S8 AC-8, BR-S9 AC-7, BR-S10 AC-8, BR-S11 AC-8, BR-S12 AC-11: no retired word', () => {
  it('no retired word in any user-facing string', () => {
    const offenders = files.flatMap((f) => findings(texts(f), f, isPlain(f) ? RETIRED : [...RETIRED, ...RETIRED_OUTSIDE_PLAIN]));
    expect(offenders).toEqual([]);
  });

  it('AC-P4-2: "HomeWork" is spelled with a capital H and W, or in capitals (BR-S11 AC-8)', () => {
    const offenders = files.flatMap((f) => texts(f).filter((t) => t !== 'homework' && /homework/i.test(t) && !/HomeWork|HOMEWORK/.test(t)).map((t) => `${rel(f)}: "${t}"`));
    expect(offenders).toEqual([]);
  });
});

describe('AC-P4-2 / BR-S12 AC-11, BR-E3: no retired emoji', () => {
  it('no 🎉 👋 ⚡ 🏆 💪 ⚽ outside the plain areas', () => {
    const offenders = files.filter((f) => !isPlain(f)).flatMap((f) => emojiFindings(texts(f), f, RULE6_EMOJI));
    expect(offenders).toEqual([]);
  });

  it('D-05d: no 📅 or ⏱ (any variation selector) anywhere in the athlete app', () => {
    const offenders = files.flatMap((f) => emojiFindings(texts(f), f, D05D_EMOJI));
    expect(offenders).toEqual([]);
  });
});

describe('BR-S15 AC-5: plain areas carry no train word', () => {
  it('no train word in the plain-area files, apart from the product name "Full Steam"', () => {
    const offenders = files.filter(isPlain).flatMap((f) =>
      texts(f).filter((t) => TRAIN_WORDS.test(t.replace(/Full Steam/gi, ''))).map((t) => `${rel(f)}: "${t}"`));
    expect(offenders).toEqual([]);
  });
});
