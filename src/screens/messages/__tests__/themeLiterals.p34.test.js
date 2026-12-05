import fs from 'fs';
import path from 'path';

// Scoped AC-P3-1 check for P3.4; P3.6 replaces it with the repo-wide src/__tests__/themeLiterals.test.js.
const FILES = [
  'ConversationListScreen.js', 'ThreadDetailScreen.js', 'ComposeMessageScreen.js', 'InvitationsScreen.js',
  'TeamMessagesScreen.js', 'UnifiedMessagesScreen.js',
  '../../components/InviteDetailModal.js', '../../components/common/DarkTextInput.js',
].map((f) => path.join('..', f));
const LITERALS = [/#[0-9a-fA-F]{3,8}\b/, /\brgba?\(/, /['"](white|black)['"]/];
const LEGACY = /Colors\.(white|black|primaryLight|lightBackground|lightGray|streakFire|xpGradientStart|xpGradientEnd|gradientXP|gradientPrimary|warningLight|warningText|coachNoteBackground|textInverse|textTertiary|secondary|accent|info|success|warning)\b/;
const stripComments = (src) => src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '').replace(/\s\/\/ .*$/gm, '');

describe('P3.4 screens carry no colour literals (AC-T9)', () => {
  it.each(FILES)('AC-T9: %s has no #hex, rgb(), rgba(), white or black literals and no legacy keys', (rel) => {
    const src = stripComments(fs.readFileSync(path.join(__dirname, rel), 'utf8'));
    LITERALS.forEach((re) => expect(src).not.toMatch(re));
    expect(src).not.toMatch(LEGACY);
  });

  it('AC-T9: no fontWeight in the P3.4 files (a weight with a custom family can fall back on Android)', () => {
    FILES.forEach((rel) => expect(fs.readFileSync(path.join(__dirname, rel), 'utf8')).not.toMatch(/fontWeight/));
  });
});

describe('P3.4 system components (AC-7)', () => {
  it('AC-7: the app is dark at the system level, so Alert and ActionSheet render dark, and text inputs ask for the dark keyboard', () => {
    const { expo } = JSON.parse(fs.readFileSync(path.join(__dirname, '../../../../app.json'), 'utf8'));
    expect(expo.userInterfaceStyle).toBe('dark');
    expect(fs.readFileSync(path.join(__dirname, '../../../components/common/DarkTextInput.js'), 'utf8')).toMatch(/keyboardAppearance="dark"/);
  });
});
