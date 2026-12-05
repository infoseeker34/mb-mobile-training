import fs from 'fs';
import path from 'path';
const { expo } = JSON.parse(fs.readFileSync(path.resolve(__dirname, '../../app.json'), 'utf8'));
const pkg = JSON.parse(fs.readFileSync(path.resolve(__dirname, '../../package.json'), 'utf8'));

describe('app.json dark always', () => {
  it('AC-T17/AC-2: userInterfaceStyle is dark and background is Coal Black', () => {
    expect(expo.userInterfaceStyle).toBe('dark');
    expect(expo.backgroundColor).toBe('#050505');
  });
  it('AC-T17: expo-system-ui is installed so the setting applies on Android', () => {
    expect(pkg.dependencies['expo-system-ui']).toBeTruthy();
  });
});
