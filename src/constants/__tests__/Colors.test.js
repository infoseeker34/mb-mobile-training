import fs from 'fs';
import path from 'path';
import Colors from '../Colors';

const SRC = path.resolve(__dirname, '../..');
const SKIP_DIRS = new Set(['__tests__', '__fixtures__', 'node_modules']);

const sourceFiles = (dir) =>
  fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const full = path.join(dir, e.name);
    if (e.isDirectory()) return SKIP_DIRS.has(e.name) ? [] : sourceFiles(full);
    return e.name.endsWith('.js') ? [full] : [];
  });

// `Colors.<key>` uses; "Colors.js" (a file name in comments or imports) is not a key.
const usedKeys = (text) =>
  [...text.matchAll(/\bColors\.([A-Za-z_$][\w$]*)/g)]
    .map((m) => m[1])
    .filter((k) => k !== 'js');

describe('Colors keys used in src/', () => {
  it('AC-8: every Colors.<key> used by a source file is exported by Colors.js', () => {
    const missing = [];
    for (const file of sourceFiles(SRC)) {
      for (const key of new Set(usedKeys(fs.readFileSync(file, 'utf8')))) {
        if (!(key in Colors)) missing.push(`${path.relative(SRC, file)}: Colors.${key}`);
      }
    }
    expect(missing).toEqual([]);
  });

  it('AC-7: the keys the screens rely on exist', () => {
    expect(Colors.warningLight).toBe(Colors.palette.amberLight);
    expect(Colors.warningText).toBe('#92400e');
    expect(Colors.lightBackground).toBe(Colors.palette.gray100);
    expect(Colors.lightGray).toBe(Colors.palette.gray300);
  });
});
