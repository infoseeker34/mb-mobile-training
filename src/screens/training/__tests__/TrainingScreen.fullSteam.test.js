import React from 'react';
import fs from 'fs';
import path from 'path';
import { StyleSheet } from 'react-native';
import { render, screen, fireEvent, act } from '@testing-library/react-native';
import TrainingScreen from '../TrainingScreen';
import planApi from '../../../services/api/planApi';
import sessionApi from '../../../services/api/sessionApi';
import progressApi from '../../../services/api/progressApi';
import Colors from '../../../constants/Colors';
import Glyph from '../../../components/common/Glyph';
import { contrastRatio } from '../../../services/utils/contrast';

jest.mock('../../../services/api/planApi', () => ({ __esModule: true, default: { browsePrograms: jest.fn() } }));
jest.mock('../../../services/api/sessionApi', () => ({ __esModule: true, default: { getSessionHistory: jest.fn() } }));
jest.mock('../../../services/api/progressApi', () => ({
  __esModule: true, default: { getPlayerProgress: jest.fn(), getStreakData: jest.fn() },
}));
jest.mock('../../../services/api/teamApi', () => ({ __esModule: true, default: { getTeams: jest.fn() } }));
jest.mock('../../../services/api/assignmentApi', () => ({ __esModule: true, default: { createAssignment: jest.fn() } }));
jest.mock('../../../contexts/AuthContext', () => ({ useAuth: () => ({ user: { userId: 'me', role: 'player' } }) }));
jest.mock('../../../contexts/BrandThemeContext', () => ({ useBrandColors: () => ({ primary: '#ff00aa' }) }));
jest.mock('expo-linear-gradient', () => ({ LinearGradient: 'LinearGradient' }));

const flat = (el) => StyleSheet.flatten(el.props.style) || {};
const now = new Date().toISOString();
const SESSION = { sessionId: 's1', programName: 'Speed', status: 'completed', completedAt: now, durationMinutes: 20, completionPercentage: 100, xpEarned: 40 };
const PROGRESS = { currentLevel: 3, tierName: 'Beginner', totalXP: 150, xpToNextLevel: 200, totalSessionsCompleted: 7, totalTrainingTime: 500 };

const mount = async ({ history = [SESSION], progress = PROGRESS, streak = { currentStreak: 5 }, fail = {} } = {}) => {
  planApi.browsePrograms.mockResolvedValue({ plans: [], total: 0 });
  sessionApi.getSessionHistory.mockResolvedValue({ sessions: history });
  progressApi.getPlayerProgress.mockImplementation(fail.progress ? () => Promise.reject(new Error('down')) : () => Promise.resolve(progress));
  progressApi.getStreakData.mockResolvedValue(streak);
  require('../../../services/api/teamApi').default.getTeams.mockResolvedValue({ teams: [] });
  render(<TrainingScreen navigation={{ navigate: jest.fn() }} />);
  await act(async () => {});
};
const goTo = (tab) => fireEvent.press(screen.getByText(tab));
const texts = () => screen.UNSAFE_getAllByType('Text').map((t) => [].concat(t.props.children).join(''));
// the value Text that sits in the same stat block as a label Text
const hostTexts = (n) => n.findAll((x) => x.type === 'Text');
const valueNextTo = (labelEl) => {
  let n = labelEl.parent;
  while (n && hostTexts(n).length < 2) n = n.parent;
  const others = hostTexts(n).filter((t) => t !== labelEl);
  return others.length ? [].concat(others[0].props.children).join('') : '';
};

beforeEach(() => {
  jest.spyOn(console, 'log').mockImplementation(() => {});
  jest.spyOn(console, 'error').mockImplementation(() => {});
});
afterEach(() => jest.restoreAllMocks());

describe('Training tab: steam (BR-S8)', () => {
  it('AC-1: a history row shows "+N" labelled "Steam"', async () => {
    await mount();
    goTo('History');
    const label = screen.getByText('Steam');
    expect(valueNextTo(label)).toBe('+40');
    expect(screen.queryByText('XP Earned')).toBeNull();
  });

  it('AC-2: Your Progress total reads "STEAM · XP"; This Week and This Month read "Steam"', async () => {
    await mount();
    goTo('Progress');
    expect(screen.getByText('STEAM · XP')).toBeTruthy();
    expect(screen.getAllByText('Steam')).toHaveLength(2);
    expect(screen.queryByText('Total XP')).toBeNull();
    expect(screen.queryByText('XP Earned')).toBeNull();
  });

  it('AC-3 / AC-T15: the same numbers show under the new labels as under the old ones', async () => {
    // Before this change (develop dc6db48): Total XP = 150, XP Earned week = month = 40, history +40.
    await mount({ history: [SESSION, { ...SESSION, sessionId: 's2', xpEarned: 15 }] });
    goTo('Progress');
    expect(valueNextTo(screen.getByText('STEAM · XP'))).toBe('150');
    screen.getAllByText('Steam').forEach((l) => expect(valueNextTo(l)).toBe('55'));
    goTo('History');
    expect(screen.getAllByText('Steam').map(valueNextTo)).toEqual(['+40', '+15']);
  });

  it('AC-4: zero steam shows 0 where it showed 0 before, with the new wording', async () => {
    await mount({ history: [{ ...SESSION, xpEarned: 0 }], progress: { ...PROGRESS, totalXP: 0 } });
    goTo('History');
    expect(valueNextTo(screen.getByText('Steam'))).toBe('+0');
    goTo('Progress');
    expect(valueNextTo(screen.getByText('STEAM · XP'))).toBe('0');
    screen.getAllByText('Steam').forEach((l) => expect(valueNextTo(l)).toBe('0'));
  });

  it('AC-4: a missing progress record still shows 0 under "STEAM · XP"', async () => {
    await mount({ progress: null, history: [] });
    goTo('Progress');
    expect(valueNextTo(screen.getByText('STEAM · XP'))).toBe('0');
  });

  it('AC-5: no text or accessibility label on the History or Progress tab says "XP" on its own', async () => {
    await mount();
    ['History', 'Progress'].forEach((tab) => {
      goTo(tab);
      const labels = screen.UNSAFE_root.findAll((n) => n.props && n.props.accessibilityLabel).map((n) => n.props.accessibilityLabel);
      [...texts().map((t) => t.replace('STEAM · XP', '')), ...labels].forEach((s) => expect(s).not.toMatch(/\bXP\b/));
    });
  });
});

describe('Training tab: on track (BR-S9)', () => {
  it('AC-6: "Current Streak" reads "ON TRACK · DAY STREAK" and the number is unchanged', async () => {
    await mount({ streak: { currentStreak: 5 } });
    goTo('Progress');
    expect(valueNextTo(screen.getByText('ON TRACK · DAY STREAK'))).toBe('5');
    expect(screen.queryByText('Current Streak')).toBeNull();
  });

  it('AC-6: a missing streak shows 0 as before', async () => {
    await mount({ streak: null });
    goTo('Progress');
    expect(valueNextTo(screen.getByText('ON TRACK · DAY STREAK'))).toBe('0');
  });
});

describe('Training tab: next stop (BR-S10)', () => {
  it('AC-7 / AC-11: title "NEXT STOP", "Station N", same tier, "N steam • N to next station"', async () => {
    await mount();
    goTo('Progress');
    expect(screen.getByText('NEXT STOP')).toBeTruthy();
    expect(screen.getByText('Station 3')).toBeTruthy();
    expect(screen.getByText('Beginner')).toBeTruthy();
    expect(screen.getByText('150 steam • 200 to next station')).toBeTruthy();
    expect(screen.queryByText('Level Progress')).toBeNull();
    expect(screen.queryByText('Level 3')).toBeNull();
  });

  it('AC-7: "Station N" stays Brass', async () => {
    await mount();
    goTo('Progress');
    expect(flat(screen.getByText('Station 3')).color).toBe(Colors.station);
  });

  it('AC-8: the fill is the Orange to Brass gradient and its width is computed as before', async () => {
    await mount({ progress: { ...PROGRESS, totalXP: 150, xpToNextLevel: 200 } });
    goTo('Progress');
    const g = screen.UNSAFE_getByType('LinearGradient');
    expect(g.props.colors).toEqual(Colors.gradientStation);
    expect(flat(g).width).toBe('25%'); // (150 % 100) / 200 * 100, unchanged
  });

  it('AC-9: with no progress data the fallbacks use the new words', async () => {
    await mount({ progress: {} });
    goTo('Progress');
    expect(screen.getByText('Station 1')).toBeTruthy();
    expect(screen.getByText('0 steam • 100 to next station')).toBeTruthy();
    expect(screen.getByText('Beginner')).toBeTruthy();
  });

  it('AC-10: when progress fails to load the existing error and Retry show as today', async () => {
    await mount({ fail: { progress: true } });
    goTo('Progress');
    expect(screen.queryByText('NEXT STOP')).toBeNull();
    expect(screen.getByText('Retry')).toBeTruthy();
    expect(screen.UNSAFE_queryAllByType('Text').length).toBeGreaterThan(0);
  });
});

describe('Training tab: glyphs (BR-S14)', () => {
  it('AC-12: This Week and This Month show the steam glyph in Firebox Orange, not the lightning emoji', async () => {
    await mount();
    goTo('Progress');
    expect(texts().join('|')).not.toContain('⚡');
    const glyphs = screen.UNSAFE_getAllByType(Glyph);
    expect(glyphs).toHaveLength(2);
    glyphs.forEach((g) => {
      expect(g.props.name).toBe('steam');
      expect(g.props.color).toBe(Colors.primary);
      expect(g.props.accessibilityLabel).toBeUndefined(); // decorative, as the emoji was
    });
  });

  it('AC-14: the steam glyph ignores the org colour', async () => {
    await mount();
    goTo('Progress');
    screen.UNSAFE_getAllByType(Glyph).forEach((g) => expect(g.props.color).not.toBe('#ff00aa'));
  });

  it('AC-12: the steam glyph is 3:1 against its real background, the Iron period card', () => {
    expect(contrastRatio(Colors.primary, Colors.card)).toBeGreaterThanOrEqual(3);
  });

  it('AC-13: no glyph is added anywhere else on the tab (stats, history, level card)', async () => {
    await mount();
    goTo('History');
    expect(screen.UNSAFE_queryAllByType(Glyph)).toHaveLength(0);
    goTo('Browse');
    expect(screen.UNSAFE_queryAllByType(Glyph)).toHaveLength(0);
  });

  it('AC-14: the file passes no org colour to a Glyph', () => {
    const src = fs.readFileSync(path.join(__dirname, '..', 'TrainingScreen.js'), 'utf8');
    (src.match(/<Glyph[^>]*>/g) || []).forEach((tag) => expect(tag).not.toMatch(/color=\{\s*(primary|brand\w*)\b/));
  });
});

describe('Training tab: new strings contrast (AC-T15)', () => {
  it.each([
    ['stat label (Steam Grey) on Iron', Colors.textSecondary, Colors.card],
    ['Station N (Brass) on Iron', Colors.station, Colors.card],
    ['NEXT STOP title (Steam White) on Iron', Colors.text, Colors.card],
  ])('%s meets AA', (_n, fg, bg) => {
    expect(contrastRatio(fg, bg)).toBeGreaterThanOrEqual(4.5);
  });
});
