import fs from 'fs';
import path from 'path';

const ROOT = path.resolve(__dirname, '../..');
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');
const { expo } = JSON.parse(read('app.json'));

// PNG colour types (IHDR byte 25): 0 grey, 2 RGB, 3 palette, 4 grey+alpha, 6 RGBA.
const png = (rel) => {
  const buf = fs.readFileSync(path.join(ROOT, rel));
  expect(buf.subarray(1, 4).toString()).toBe('PNG');
  expect(buf.subarray(12, 16).toString()).toBe('IHDR');
  const chunks = [];
  for (let o = 8; o < buf.length; o += 12 + buf.readUInt32BE(o)) {
    chunks.push(buf.subarray(o + 4, o + 8).toString());
  }
  return { width: buf.readUInt32BE(16), height: buf.readUInt32BE(20), colorType: buf[25], chunks };
};
const hasAlpha = (p) => p.colorType === 4 || p.colorType === 6 || p.chunks.includes('tRNS');

describe('Athlete app icon and splash (BR-S2)', () => {
  it('AC-1: expo.icon is the derived engine icon', () => {
    expect(expo.icon).toBe('./assets/icon.png');
  });

  it('AC-2: adaptive icon uses the padded foreground on Coal Black', () => {
    expect(expo.android.adaptiveIcon).toEqual({
      foregroundImage: './assets/adaptive-icon.png',
      backgroundColor: '#050505',
    });
  });

  it('AC-3/AC-T11: icon.png is 1024x1024 with no alpha channel', () => {
    const p = png('assets/icon.png');
    expect([p.width, p.height]).toEqual([1024, 1024]);
    expect(hasAlpha(p)).toBe(false);
  });

  it('AC-2/AC-T11: adaptive-icon.png is a 1024x1024 square', () => {
    const p = png('assets/adaptive-icon.png');
    expect([p.width, p.height]).toEqual([1024, 1024]);
  });

  it('AC-4/AC-5/AC-T11: splash.png is a 1024x1024 square (mascot padded inside the circle)', () => {
    const p = png('assets/splash.png');
    expect([p.width, p.height]).toEqual([1024, 1024]);
  });

  it('AC-4/AC-5/AC-6: splash plugin shows splash.png contained on Coal Black', () => {
    const entry = expo.plugins.find((p) => Array.isArray(p) && p[0] === 'expo-splash-screen');
    expect(entry).toBeDefined();
    expect(entry[1]).toEqual({
      image: './assets/splash.png',
      backgroundColor: '#050505',
      imageWidth: 200,
      resizeMode: 'contain',
    });
  });

  it('AC-4/AC-6: no blue splash left, and no legacy top-level splash', () => {
    expect(expo.splash).toBeUndefined();
    expect(read('app.json')).not.toMatch(/0b3d91/i);
  });

  it('AC-7: every image app.json references is bundled in the repo', () => {
    const refs = read('app.json').match(/\.\/assets\/[^"]+/g);
    expect(refs.length).toBeGreaterThanOrEqual(4);
    refs.forEach((r) => expect(fs.existsSync(path.join(ROOT, r))).toBe(true));
  });

  it('AC-T10: bundle id, android package and scheme are unchanged', () => {
    expect(expo.ios.bundleIdentifier).toBe('com.magicboard.training');
    expect(expo.android.package).toBe('com.magicboard.training');
    expect(expo.scheme).toBe('mbtraining');
  });

  it('AC-T12: web favicon is the brand mark', () => {
    expect(expo.web.favicon).toBe('./assets/brand/mark.png');
  });

  it('AC-8/AC-T11: README lists each derived asset as interim with its source', () => {
    const readme = read('README.md');
    ['assets/icon.png', 'assets/adaptive-icon.png', 'assets/splash.png'].forEach((f) => {
      const line = readme.split('\n').find((l) => l.includes(f));
      expect(line).toBeDefined();
      expect(line).toMatch(/interim \(BR-S20 replaces\)/);
    });
    expect(readme).toMatch(/app-icon\.png/);
    expect(readme).toMatch(/mascot-full\.png/);
  });
});
