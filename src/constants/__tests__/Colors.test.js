import fs from 'fs';
import path from 'path';
import Colors from '../Colors';

const SRC = path.resolve(__dirname, '../..');
const SKIP_DIRS = new Set(['__tests__', '__fixtures__', 'node_modules']);

// --- scanner (pure functions; the probes below feed them strings) ---------------------------------
const isSourceFile = (name) => /\.(js|jsx|ts|tsx)$/.test(name);

const sourceFiles = (dir) =>
  fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const full = path.join(dir, e.name);
    if (e.isDirectory()) return SKIP_DIRS.has(e.name) ? [] : sourceFiles(full);
    return isSourceFile(e.name) ? [full] : [];
  });

const IDENT = '[A-Za-z_$][\\w$]*';
const FILE_EXT = new Set(['js', 'jsx', 'ts', 'tsx']); // "Colors.js" is a file name, not a key
const COLORS_MODULE = /(^|\/)Colors(\.(js|jsx|ts|tsx))?$/;

// The names the Colors object is called in this file: `Colors`, plus a default import or require
// of the Colors module under another name.
const colorsNames = (text) => {
  const names = new Set(['Colors']);
  for (const m of text.matchAll(new RegExp(`\\bimport\\s+(${IDENT})\\s*(?:,\\s*\\{[^}]*\\})?\\s*from\\s*['"]([^'"]+)['"]`, 'g'))) {
    if (COLORS_MODULE.test(m[2])) names.add(m[1]);
  }
  for (const m of text.matchAll(new RegExp(`\\b(?:const|let|var)\\s+(${IDENT})\\s*=\\s*require\\(\\s*['"]([^'"]+)['"]\\s*\\)`, 'g'))) {
    if (COLORS_MODULE.test(m[2])) names.add(m[1]);
  }
  return [...names];
};

// One property access at `from`: `.key`, `?.key` or `['key']` (spaces and line breaks allowed), or a
// computed `[expr]`, which can't be checked statically.
const accessAt = (text, from) => {
  const dot = new RegExp(`\\s*(?:\\?\\.|\\.)\\s*(${IDENT})`, 'y');
  const lit = /\s*(?:\?\.)?\s*\[\s*(?:'([^']*)'|"([^"]*)")\s*\]/y;
  const dyn = /\s*(?:\?\.)?\s*\[([^\]]*)\]/y;
  for (const [re, kind] of [[dot, 'key'], [lit, 'key'], [dyn, 'dynamic']]) {
    re.lastIndex = from;
    const m = re.exec(text);
    if (m) return kind === 'dynamic' ? { dynamic: m[1].trim(), end: re.lastIndex } : { key: m[1] ?? m[2] ?? m[3], end: re.lastIndex };
  }
  return null;
};

// Splits a destructuring pattern on top-level commas, so `a = f(x, y)` stays one element.
const splitTopLevel = (body) => {
  const parts = [];
  let depth = 0;
  let cur = '';
  for (const ch of body) {
    if ('([{'.includes(ch)) depth++;
    if (')]}'.includes(ch)) depth--;
    if (ch === ',' && depth === 0) { parts.push(cur); cur = ''; } else cur += ch;
  }
  return [...parts, cur];
};

// Every Colors use in `text`: { name, key, palette } for a key, { name, dynamic } for `Colors[expr]`.
const uses = (text) => {
  const found = [];
  for (const name of colorsNames(text)) {
    const esc = name.replace(/\$/g, '\\$');
    // C.key, C['key'], C?.key, C\n.key, C.palette.key
    for (const m of text.matchAll(new RegExp(`(?<![\\w$.])${esc}(?![\\w$])`, 'g'))) {
      const first = accessAt(text, m.index + name.length);
      if (!first) continue;
      if (first.dynamic !== undefined) { found.push({ name, dynamic: first.dynamic }); continue; }
      if (FILE_EXT.has(first.key)) continue;
      found.push({ name, key: first.key, palette: false });
      if (first.key === 'palette') {
        const second = accessAt(text, first.end);
        if (second?.dynamic !== undefined) found.push({ name: `${name}.palette`, dynamic: second.dynamic });
        else if (second) found.push({ name, key: second.key, palette: true });
      }
    }
    // const { a, b: c, d = 1, ...rest } = C   (nested patterns are out of scope)
    const destructure = new RegExp(`\\b(?:const|let|var)\\s*\\{([^}]*)\\}\\s*=\\s*${esc}(?![\\w$])(?!\\s*(?:\\?\\.|\\.|\\[))`, 'g');
    for (const m of text.matchAll(destructure)) {
      for (const part of splitTopLevel(m[1])) {
        const k = part.trim().match(new RegExp(`^(${IDENT})\\s*(?:[:=]|$)`));
        if (k) found.push({ name, key: k[1], palette: false });
      }
    }
  }
  return found;
};

// What is wrong with the Colors uses in `text`, checked against `colors`.
const problems = (text, colors) => {
  const out = [];
  for (const u of uses(text)) {
    if (u.dynamic !== undefined) out.push(`${u.name}[${u.dynamic}] (dynamic key, cannot be checked)`);
    else if (!(u.key in (u.palette ? colors.palette : colors))) out.push(`${u.name}.${u.palette ? 'palette.' : ''}${u.key}`);
  }
  return out;
};

// --- tests ----------------------------------------------------------------------------------------
describe('Colors keys used in src/', () => {
  it('AC-8: every Colors.<key> used by a source file is exported by Colors.js', () => {
    const missing = [];
    for (const file of sourceFiles(SRC)) {
      for (const p of new Set(problems(fs.readFileSync(file, 'utf8'), Colors))) {
        missing.push(`${path.relative(SRC, file)}: ${p}`);
      }
    }
    expect(missing).toEqual([]);
  });

  it('AC-7: the keys the screens rely on exist', () => {
    expect(Colors.warningLight).toBe(Colors.palette.amberLight);
    expect(Colors.warningText).toBe('#92400e');
    // Legacy keys stay (remapped to Full Steam roles); P3.6 deletes them.
    expect(Colors.lightBackground).toBe(Colors.card);
    expect(Colors.lightGray).toBe(Colors.border);
  });
});

describe('Colors scanner probes', () => {
  const fake = { primary: '#1', error: '#2', warning: '#3', palette: { gray100: '#4' } };
  const bad = (src) => problems(src, fake);

  it('AC-B1: .js, .jsx, .ts and .tsx files are scanned; other files are not', () => {
    for (const n of ['x.js', 'x.jsx', 'x.ts', 'x.tsx']) expect(isSourceFile(n)).toBe(true);
    for (const n of ['x.json', 'x.d.ts.map', 'x.png', 'x.js.map']) expect(isSourceFile(n)).toBe(false);
  });

  it('AC-B2: bracket access with a string literal is checked', () => {
    expect(bad(`Colors['primary']; Colors["primary"];`)).toEqual([]);
    expect(bad(`Colors['nope']`)).toEqual(['Colors.nope']);
    expect(bad(`Colors["nope"]`)).toEqual(['Colors.nope']);
  });

  it('AC-B3: optional chaining and line breaks do not hide a key; file names are not keys', () => {
    expect(bad('Colors?.primary; Colors\n  .primary; Colors .primary; Colors\n  ?.primary')).toEqual([]);
    expect(bad('Colors?.nope')).toEqual(['Colors.nope']);
    expect(bad('Colors\n  .nope')).toEqual(['Colors.nope']);
    expect(bad('Colors .nope')).toEqual(['Colors.nope']);
    expect(bad(`import Colors from '../constants/Colors.js'; // Colors.ts Colors.tsx Colors.jsx`)).toEqual([]);
  });

  it('AC-B4: Colors.palette.<key> is checked against the palette', () => {
    expect(bad(`Colors.palette.gray100; Colors.palette['gray100']; Colors?.palette?.gray100`)).toEqual([]);
    expect(bad('Colors.palette.nope')).toEqual(['Colors.palette.nope']);
    expect(bad(`Colors.palette['nope']`)).toEqual(['Colors.palette.nope']);
    expect(bad('Colors.palette.primary')).toEqual(['Colors.palette.primary']);
    expect(bad('const p = Colors.palette;')).toEqual([]);
  });

  it('AC-B5: destructuring from Colors is checked', () => {
    expect(bad(`const { primary, error: errorColor, warning = '#000' } = Colors;`)).toEqual([]);
    expect(bad(`let {\n  primary,\n  error: e,\n} = Colors;`)).toEqual([]);
    expect(bad('const { nope } = Colors')).toEqual(['Colors.nope']);
    expect(bad('const { primary, nope: n, ...rest } = Colors;')).toEqual(['Colors.nope']);
    expect(bad('const { primary, ...rest } = Colors;')).toEqual([]);
    expect(bad('const { warning = pick(a, b), nope } = Colors;')).toEqual(['Colors.nope']);
  });

  it('AC-B6: a default import under another name is checked like Colors', () => {
    const imp = `import C from '../../constants/Colors';\n`;
    expect(bad(`${imp}C.primary; C['primary']; const { primary } = C;`)).toEqual([]);
    expect(bad(`${imp}C.nope`)).toEqual(['C.nope']);
    expect(bad(`${imp}C['nope']`)).toEqual(['C.nope']);
    expect(bad(`${imp}const { nope } = C;`)).toEqual(['C.nope']);
    expect(bad(`import C from '../constants/Colors.js';\nC.nope`)).toEqual(['C.nope']);
    expect(bad(`const C = require('../constants/Colors').default;\nC.nope`)).toEqual(['C.nope']);
    // not a Colors import, so not checked; a longer name is never mistaken for Colors
    expect(bad(`import C from '../constants/Other';\nC.nope`)).toEqual([]);
    expect(bad('C.nope')).toEqual([]);
    expect(bad('brandColors.nope; useBrandColors().nope; MyColors.nope')).toEqual([]);
  });

  it('AC-B7: a dynamic Colors[expr] is reported, never skipped silently', () => {
    expect(bad('Colors[name]')).toEqual(['Colors[name] (dynamic key, cannot be checked)']);
    expect(bad('Colors[`x${y}`]')).toEqual(['Colors[`x${y}`] (dynamic key, cannot be checked)']);
    expect(bad('Colors.palette[name]')).toEqual(['Colors.palette[name] (dynamic key, cannot be checked)']);
  });
});
