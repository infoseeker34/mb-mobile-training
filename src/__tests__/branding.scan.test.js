import fs from 'fs';
import path from 'path';

const ROOT = path.resolve(__dirname, '../..');
const SRC = path.join(ROOT, 'src');
const walk = (dir) =>
  fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) return e.name === '__tests__' || e.name === 'node_modules' ? [] : walk(p);
    return /\.(js|jsx|ts|tsx)$/.test(e.name) ? [p] : [];
  });
const files = walk(SRC);
const read = (p) => fs.readFileSync(p, 'utf8');
const rel = (p) => path.relative(ROOT, p);

describe('Branding leftovers', () => {
  it('AC-4: "Steamers" never appears in user-facing strings (src, app.json)', () => {
    const hits = files.filter((f) => /Steamers/.test(read(f))).map(rel);
    // Colour-token comments in Colors.js are handled by the colour card (P2.2), not user-facing.
    const userFacing = hits.filter((f) => !/constants\/Colors\.js$/.test(f));
    expect(userFacing).toEqual([]);
    expect(read(path.join(ROOT, 'app.json'))).not.toMatch(/Steamers/);
  });

  it('AC-1: expo.name is Full Steam and APP_CONFIG.appName matches', () => {
    expect(JSON.parse(read(path.join(ROOT, 'app.json'))).expo.name).toBe('Full Steam');
    expect(read(path.join(SRC, 'constants/Config.js'))).toMatch(/appName: 'Full Steam'/);
  });

  it('AC-5/AC-T18: bundle id, android package and scheme are unchanged', () => {
    const { expo } = JSON.parse(read(path.join(ROOT, 'app.json')));
    expect(expo.ios.bundleIdentifier).toBe('com.magicboard.training');
    expect(expo.android.package).toBe('com.magicboard.training');
    expect(expo.scheme).toBe('mbtraining');
  });

  it('AC-12/AC-T17: no hotlinked crest and no remote image literal outside org-logo code', () => {
    const offenders = files.filter((f) => {
      const s = read(f);
      return /lirp\.cdn-website\.com/.test(s) || /https?:\/\/[^\s'"`]+\.(png|jpe?g|svg)/i.test(s);
    }).map(rel);
    expect(offenders).toEqual([]);
  });

  it('AC-8: README and wiki call the app Full Steam (formerly Steamers Crew Training)', () => {
    for (const f of ['README.md', 'docs/WIKI.md']) {
      const s = read(path.join(ROOT, f));
      expect(s).toMatch(/Full Steam/);
      const stray = (s.match(/Steamers Crew Training/g) || []).length;
      const formerly = (s.match(/formerly Steamers Crew Training/g) || []).length;
      expect(stray).toBe(formerly);
    }
  });

  it('AC-10/AC-11: bundled brand images exist', () => {
    expect(fs.existsSync(path.join(ROOT, 'assets/brand/mark.png'))).toBe(true);
    expect(fs.existsSync(path.join(ROOT, 'assets/brand/mascot.png'))).toBe(true);
  });
});
