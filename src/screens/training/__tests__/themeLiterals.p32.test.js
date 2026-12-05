import fs from 'fs';
import path from 'path';

// Scoped AC-P3-1 check for P3.2; P3.6 replaces it with the repo-wide src/__tests__/themeLiterals.test.js.
const FILES = ['../PlanDetailsScreen.js', '../ActiveTrainingScreen.js'];
const LITERALS = [/#[0-9a-fA-F]{3,8}\b/, /\brgba?\(/, /['"](white|black)['"]/];
const stripComments = (src) => src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');

describe('P3.2 screens carry no colour literals (AC-T11)', () => {
  it.each(FILES)('AC-T11: %s has no #hex, rgb(), rgba(), white or black literals', (rel) => {
    const src = stripComments(fs.readFileSync(path.join(__dirname, rel), 'utf8'));
    LITERALS.forEach((re) => expect(src).not.toMatch(re));
    expect(src).not.toMatch(/Colors\.(white|black|primaryLight|lightBackground|streakFire|xpGradientStart|xpGradientEnd|gradientXP|warningLight|warningText|coachNoteBackground|textInverse)\b/);
  });
});
