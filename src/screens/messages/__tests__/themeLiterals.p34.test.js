import fs from 'fs';
import path from 'path';

// The colour-literal scan for these files moved to src/__tests__/themeLiterals.test.js (AC-P3-1, whole src/).
const FILES = [
  'ConversationListScreen.js', 'ThreadDetailScreen.js', 'ComposeMessageScreen.js', 'InvitationsScreen.js',
  'TeamMessagesScreen.js', 'UnifiedMessagesScreen.js',
  '../../components/InviteDetailModal.js', '../../components/common/DarkTextInput.js',
].map((f) => path.join('..', f));

describe('P3.4 screens', () => {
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
