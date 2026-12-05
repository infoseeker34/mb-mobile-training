import React from 'react';
import fs from 'fs';
import path from 'path';
import { StyleSheet, RefreshControl } from 'react-native';
import { render, screen, fireEvent, act } from '@testing-library/react-native';
import TrainingScreen from '../TrainingScreen';
import planApi from '../../../services/api/planApi';
import sessionApi from '../../../services/api/sessionApi';
import progressApi from '../../../services/api/progressApi';
import Colors from '../../../constants/Colors';
import Layout from '../../../constants/Layout';
import { FONT_FAMILY } from '../../../constants/Typography';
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
const style = (text) => flat(screen.getByText(text));
// the nearest ancestor (or self) that sets `key`
const up = (el, key) => {
  let n = el;
  while (n && flat(n)[key] === undefined) n = n.parent;
  return n ? flat(n)[key] : undefined;
};
const countTexts = () => screen.UNSAFE_getAllByType('Text').length;

const PLAN = { programId: 'p1', name: 'Shooting Fundamentals', sportCategory: 'basketball', difficulty: 'beginner', description: 'Form work', estimatedDuration: 30 };
const SESSION = { sessionId: 's1', programName: 'Speed', status: 'completed', completedAt: '2026-12-01T10:00:00Z', durationMinutes: 20, completionPercentage: 100, xpEarned: 40 };

const mount = async ({ plans = [PLAN], history = [SESSION], progress = { currentLevel: 3, tierName: 'Beginner', totalXP: 9999, xpToNextLevel: 100, totalSessionsCompleted: 1000, totalTrainingTime: 5000 }, streak = { currentStreak: 1000 }, fail = {} } = {}) => {
  planApi.browsePrograms.mockImplementation(fail.plans ? () => Promise.reject(new Error('plans down')) : () => Promise.resolve({ plans, total: plans.length }));
  sessionApi.getSessionHistory.mockImplementation(fail.history ? () => Promise.reject(new Error('history down')) : () => Promise.resolve({ sessions: history }));
  progressApi.getPlayerProgress.mockImplementation(fail.progress ? () => Promise.reject(new Error('progress down')) : () => Promise.resolve(progress));
  progressApi.getStreakData.mockResolvedValue(streak);
  require('../../../services/api/teamApi').default.getTeams.mockResolvedValue({ teams: [] });
  const r = render(<TrainingScreen navigation={{ navigate: jest.fn() }} />);
  await act(async () => {});
  return r;
};
const goTo = (tab) => fireEvent.press(screen.getByText(tab));

beforeEach(() => {
  jest.spyOn(console, 'log').mockImplementation(() => {});
  jest.spyOn(console, 'error').mockImplementation(() => {});
});
afterEach(() => jest.restoreAllMocks());

// Walk every rendered Text and check its colour against the nearest background.
const textPairs = () => {
  const out = [];
  screen.UNSAFE_getAllByType('Text').forEach((t) => {
    const s = flat(t);
    const bg = up(t, 'backgroundColor');
    if (typeof s.color === 'string' && typeof bg === 'string' && s.color.startsWith('#') && bg.startsWith('#')) {
      out.push({ fg: s.color, bg, size: s.fontSize || 14, text: String(t.props.children) });
    }
  });
  return out;
};

describe('Training tab: dark theme (BR-S6 AC-1)', () => {
  it('AC-1: Coal Black screen, Iron cards, Steam White / Steam Grey text, Smoke borders', async () => {
    await mount();
    expect(up(screen.getByText('Training'), 'backgroundColor')).toBe(Colors.background);
    expect(up(screen.getByText('Shooting Fundamentals'), 'backgroundColor')).toBe(Colors.card);
    expect(style('Shooting Fundamentals').color).toBe(Colors.text);
    expect(style('Form work').color).toBe(Colors.textSecondary);
    expect(style('Discover Training Plans').color).toBe(Colors.text);
    goTo('History');
    expect(up(screen.getByText('Speed'), 'backgroundColor')).toBe(Colors.card);
    expect(up(screen.getByText('Duration'), 'borderTopColor')).toBe(Colors.border);
  });

  it('AC-1: the header is flat Coal Black, not a gradient', async () => {
    await mount();
    expect(screen.UNSAFE_queryAllByType('LinearGradient')).toHaveLength(0);
    expect(up(screen.getByText('Training'), 'backgroundColor')).toBe(Colors.background);
    expect(style('Training').color).toBe(Colors.text);
  });

  it('AC-1: the segmented control is Iron; the active segment is the accent with Coal Black text', async () => {
    await mount();
    expect(up(screen.getByText('History'), 'backgroundColor')).toBe(Colors.card);
    const active = { backgroundColor: up(screen.getByText('Browse'), 'backgroundColor') };
    expect(active.backgroundColor).toBe('#ff00aa');
    expect(style('Browse').color).toBe(Colors.onPrimary);
    expect(style('History').color).toBe(Colors.text);
  });

  it('AC-1: difficulty badges are dark with readable text', async () => {
    await mount();
    expect(up(screen.getByText('Beginner'), 'backgroundColor')).toBe(Colors.background);
  });

  it('AC-1 (D-05b): every difficulty renders in a neutral colour on Coal Black; the label tells levels apart', async () => {
    const levels = ['Beginner', 'Intermediate', 'Advanced'];
    await mount({ plans: levels.map((d, i) => ({ ...PLAN, programId: `p${i}`, name: `Plan ${d}`, difficulty: d })) });
    levels.forEach((d) => {
      const t = screen.getByText(d);
      expect(flat(t).color).toBe(Colors.text);
      expect(up(t, 'backgroundColor')).toBe(Colors.background);
      [Colors.success, Colors.station, Colors.error].forEach((c) => expect(flat(t).color).not.toBe(c));
    });
  });

  it('AC-1: no hard-coded colour literals or legacy colour keys in the Training tab and schedule sheet', () => {
    const LEGACY = /Colors\.(white|black|primaryLight|lightBackground|lightGray|streakFire|xpGradientStart|xpGradientEnd|gradientXP|info|textTertiary|buttonSecondary)\b/;
    const LITERAL = /#[0-9a-fA-F]{3,8}\b|rgba?\(|['"](white|black)['"]/;
    ['../TrainingScreen.js', '../../../components/AssignmentModal.js'].forEach((rel) => {
      const src = fs.readFileSync(path.join(__dirname, rel), 'utf8');
      expect(src).not.toMatch(LITERAL);
      expect(src).not.toMatch(LEGACY);
    });
  });
});

describe('Training tab: level bar (BR-S6 AC-5)', () => {
  it('AC-2: the fill is the Firebox Orange to Brass gradient, same width as before, on a Smoke track', async () => {
    await mount({ progress: { currentLevel: 3, totalXP: 150, xpToNextLevel: 200, tierName: 'Beginner' } });
    goTo('Progress');
    const grads = screen.UNSAFE_queryAllByType('LinearGradient');
    expect(grads).toHaveLength(1);
    const g = grads[0];
    expect(g.props.colors).toEqual(Colors.gradientStation);
    expect(g.props.start).toEqual({ x: 0, y: 0 });
    expect(g.props.end).toEqual({ x: 1, y: 0 });
    expect(flat(g).width).toBe('25%'); // (150 % 100) / 200 * 100
    expect(flat(g.parent).backgroundColor).toBe(Colors.border);
  });

  it('AC-2: the level number is Brass in Display type', async () => {
    await mount();
    goTo('Progress');
    const s = style('Level 3');
    expect(s.color).toBe(Colors.station);
    expect(s.fontFamily).toBe(FONT_FAMILY.display);
  });

  it('AC-2: with no progress data the bar is empty (width 0%), as before', async () => {
    await mount({ progress: {} });
    goTo('Progress');
    expect(flat(screen.UNSAFE_getAllByType('LinearGradient')[0]).width).toBe('0%');
  });
});

describe('Training tab: existing error states (BR-S6 AC-6)', () => {
  it.each([
    ['plans', 'Browse', 'plans down'],
    ['history', 'History', 'history down'],
    ['progress', 'Progress', 'progress down'],
  ])('AC-3: the %s error shows only colours: Redline icon, Steam White text, orange Retry', async (key, tab, msg) => {
    await mount({ fail: { [key]: true } });
    goTo(tab);
    const text = style(msg);
    expect(text.color).toBe(Colors.text);
    const { Ionicons } = require('@expo/vector-icons');
    const icon = screen.UNSAFE_getAllByType(Ionicons).find((i) => i.props.name === 'alert-circle');
    expect(icon.props.color).toBe(Colors.error);
    expect(style('Retry').color).toBe(Colors.onPrimary);
    expect(up(screen.getByText('Retry'), 'backgroundColor')).toBe('#ff00aa');
    expect(screen.getAllByText('Retry')).toHaveLength(1);
  });
});

describe('Training tab: existing empty states (BR-S6 AC-7)', () => {
  it('AC-4: "No plans found" text and emoji are Steam Grey, wording unchanged', async () => {
    await mount({ plans: [] });
    expect(style('No plans found').color).toBe(Colors.textSecondary);
    expect(style('Check back later for new plans').color).toBe(Colors.textSecondary);
    expect(style('🔍').color).toBe(Colors.textSecondary);
  });

  it('AC-4: "No sessions found" text and emoji are Steam Grey, wording unchanged', async () => {
    await mount({ history: [] });
    goTo('History');
    expect(style('No sessions found').color).toBe(Colors.textSecondary);
    expect(style('📋').color).toBe(Colors.textSecondary);
  });
});

describe('Training tab: org colour (BR-S6 AC-10)', () => {
  it('AC-7: accents (refresh, active segment, Assign to Schedule outline) use the guarded brand primary', async () => {
    const { UNSAFE_getAllByType } = await mount();
    const rc = UNSAFE_getAllByType(RefreshControl)[0];
    expect(rc.props.tintColor).toBe('#ff00aa');
    expect(rc.props.colors).toEqual(['#ff00aa']);
    expect(up(screen.getByText('Assign to Schedule').parent, 'borderColor')).toBe('#ff00aa');
    expect(up(screen.getByText('Assign to Schedule').parent, 'backgroundColor')).toBe(Colors.background);
  });

  it('AC-7: the level fill gradient stays Orange to Brass whatever the org colour', async () => {
    await mount();
    goTo('Progress');
    expect(screen.UNSAFE_getAllByType('LinearGradient')[0].props.colors).toEqual(Colors.gradientStation);
  });
});

describe('Training tab: type roles (BR-S4 AC-1, AC-2, AC-7)', () => {
  it('AC-8: title is Display; section headers, tab labels, buttons and badges are Label; sentences are Body', async () => {
    await mount();
    expect(style('Training').fontFamily).toBe(FONT_FAMILY.display);
    expect(style('Discover Training Plans').fontFamily).toBe(FONT_FAMILY.label);
    expect(style('Browse').fontFamily).toBe(FONT_FAMILY.label);
    expect(style('Assign to Schedule').fontFamily).toBe(FONT_FAMILY.label);
    expect(style('Beginner').fontFamily).toBe(FONT_FAMILY.label);
    expect(style('Form work').fontFamily).toBe(FONT_FAMILY.body);
    expect(style('Form work')).not.toHaveProperty('fontWeight');
    expect(style('Training')).not.toHaveProperty('fontWeight');
  });

  it('AC-8: no Text on any tab sets fontWeight', async () => {
    await mount();
    ['Browse', 'History', 'Progress'].forEach((tab) => {
      goTo(tab);
      screen.UNSAFE_getAllByType('Text').forEach((t) => expect([undefined, 'normal']).toContain(flat(t).fontWeight));
    });
  });

  it('AC-9: every stat number is Display and every stat label is Label', async () => {
    await mount();
    goTo('Progress');
    ['1000', '9999'].forEach((n) => screen.getAllByText(n).forEach((el) => expect(flat(el).fontFamily).toBe(FONT_FAMILY.display)));
    ['Total Sessions', 'Total XP', 'Current Streak', 'Avg Minutes'].forEach((l) => expect(style(l).fontFamily).toBe(FONT_FAMILY.label));
    expect(screen.getAllByText('Sessions')[0]).toBeTruthy();
    screen.getAllByText('Sessions').forEach((el) => expect(flat(el).fontFamily).toBe(FONT_FAMILY.label));
    screen.getAllByText('Minutes').forEach((el) => expect(flat(el).fontFamily).toBe(FONT_FAMILY.label));
    screen.getAllByText('XP Earned').forEach((el) => expect(flat(el).fontFamily).toBe(FONT_FAMILY.label));
  });

  it('AC-9: history stat values are Display and their labels Label', async () => {
    await mount();
    goTo('History');
    expect(style('20 min').fontFamily).toBe(FONT_FAMILY.display);
    expect(style('Duration').fontFamily).toBe(FONT_FAMILY.label);
  });

  it('AC-10: a 4-digit stat number is one line and its card is at least 4 Display digits wide at 320 pt', async () => {
    await mount();
    goTo('Progress');
    const num = screen.getByText('9999');
    expect(num.props.numberOfLines).toBe(1);
    expect(flat(num).fontSize).toBeLessThanOrEqual(Layout.fontSize.xxxl);
    const hosts = screen.UNSAFE_root.findAll((n) => typeof n.type === 'string');
    const grid = hosts.map(flat).find((s) => s.flexWrap === 'wrap' && s.gap);
    const card = hosts.map(flat).find((s) => s.minWidth === '45%');
    const inner = 320 - 2 * grid.paddingHorizontal - grid.gap; // two cards per row
    const width = inner / 2 - 2 * card.padding;
    expect(width).toBeGreaterThanOrEqual(4 * 0.5 * flat(num).fontSize);
  });
});

describe('Training tab: contrast (BR-S6 AC-9)', () => {
  it.each(['Browse', 'History', 'Progress'])('AC-6: every text/background pair on %s meets WCAG AA', async (tab) => {
    await mount();
    goTo(tab);
    const pairs = textPairs();
    expect(pairs.length).toBeGreaterThan(5);
    pairs.forEach(({ fg, bg, size, text }) => {
      const large = size >= 24;
      expect({ text, ratio: contrastRatio(fg, bg) >= (large ? 3 : 4.5) }).toEqual({ text, ratio: true });
    });
  });

  it('AC-6: error and empty states meet AA too', async () => {
    await mount({ plans: [], fail: { history: true } });
    textPairs().forEach(({ fg, bg, text }) => expect({ text, ok: contrastRatio(fg, bg) >= 4.5 }).toEqual({ text, ok: true }));
    goTo('History');
    textPairs().forEach(({ fg, bg, text }) => expect({ text, ok: contrastRatio(fg, bg) >= 4.5 }).toEqual({ text, ok: true }));
  });
});

describe('Training tab: nothing added or removed (AC-T12)', () => {
  it('AC-T12: the same number of Text nodes and buttons per tab as before the reskin', async () => {
    await mount();
    const out = {};
    ['Browse', 'History', 'Progress'].forEach((tab) => {
      goTo(tab);
      out[tab] = countTexts();
    });
    expect(out).toEqual({ Browse: 22, History: 19, Progress: 41 });
  });
});
