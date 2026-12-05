import fs from 'fs';
import path from 'path';
import { parse } from '@babel/parser';
import traverseModule from '@babel/traverse';

const traverse = traverseModule.default || traverseModule;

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

// The user-facing text of a file, read from the syntax tree: every string literal, template-literal chunk
// and JSX text. Comments and identifiers (handleCelebrate, currentStreak) are not text. Skipped by AST
// position: arguments of console.*(), of `new Error(...)` (developer errors thrown by the API layer, never
// rendered; the screens show their own strings), import sources, require() arguments, and API paths.
const isConsoleCall = (n) => n.type === 'CallExpression' && n.callee.type === 'MemberExpression' && n.callee.object.name === 'console';
const isNewError = (n) => n.type === 'NewExpression' && n.callee.name === 'Error';
const isRequire = (n) => n.type === 'CallExpression' && n.callee.name === 'require';
export const userText = (source) => {
  const ast = parse(source, { sourceType: 'module', plugins: ['jsx'] });
  const out = [];
  const add = (path, text) => {
    if (path.findParent((p) => isConsoleCall(p.node) || isNewError(p.node) || isRequire(p.node) || p.isImportDeclaration())) return;
    out.push(text);
  };
  traverse(ast, {
    StringLiteral: (path) => add(path, path.node.value),
    TemplateElement: (path) => add(path, path.node.value.cooked ?? path.node.value.raw),
    JSXText: (path) => add(path, path.node.value),
  });
  return out.map((t) => t.replace(/\s+/g, ' ').trim()).filter((t) => t && !t.startsWith('/'));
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

  it('AC-P4-2: the extractor sees literals and JSX text, not comments, logs, errors, imports or identifiers', () => {
    const sample = `import x from 'Celebrate-lib';\n// "Celebrate" here\n const handleCelebrate = () => {}; console.log('Streak', \`XP \${a}\`); const e = new Error(m || 'Failed XP'); const r = require('Level'); const u = '/api/streak';\n const a = 'Hello'; const j = <><Text>⏱️ {n} min</Text><Text>Day Streak</Text></>;`;
    expect(userText(sample)).toEqual(['Hello', '⏱️', 'min', 'Day Streak']);
    expect(userText('const s = { celebrateButton: {}, b: 1 }; const t = `${level}, station`;')).toEqual([', station']);
  });

  // The verifier's bypasses: JSX text after a {expression} that the earlier regex extractor skipped.
  it.each([
    ['<Text>{teamName} XP (bonus)</Text>', 'XP (bonus)'],
    ['<Text>{teamName} Level up (now)</Text>', 'Level up (now)'],
    ['<Text>{n} Level:</Text>', 'Level:'],
    ['<Text>{a}, Day Streak</Text>', ', Day Streak'],
    ['<Text>{n}. Celebrate!</Text>', '. Celebrate!'],
    ['<Text>{n} 🏆 (today)</Text>', '🏆 (today)'],
    ['<Text>{n} min ⏱ (est.)</Text>', 'min ⏱ (est.)'],
    ['<Text>{a} x = 1; y</Text>', 'x = 1; y'],
  ])('AC-P4-2: the extractor returns text after an expression: %s', (src, text) => {
    expect(userText(src)).toContain(text);
  });

  it('AC-P4-2: each bypass is caught by the guard rules', () => {
    const hit = (src) => findings(userText(src), path.join(SRC, 'x.js'), [...RETIRED, ...RETIRED_OUTSIDE_PLAIN]).length + emojiFindings(userText(src), path.join(SRC, 'x.js'), [...RULE6_EMOJI, ...D05D_EMOJI]).length;
    ['<Text>{t} XP (bonus)</Text>', '<Text>{t} Level up (now)</Text>', '<Text>{n} Level:</Text>', '<Text>{a}, Day Streak</Text>',
      '<Text>{n}. Celebrate!</Text>', '<Text>{n} 🏆 (today)</Text>', '<Text>{n} min ⏱ (est.)</Text>'].forEach((src) => expect(hit(src)).toBeGreaterThan(0));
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
