import React from 'react';
import { StyleSheet, RefreshControl, ActivityIndicator } from 'react-native';
import { render, screen, act } from '@testing-library/react-native';
import HomeScreen from '../HomeScreen';
import teamActivityApi from '../../../services/api/teamActivityApi';
import progressApi from '../../../services/api/progressApi';
import teamApi from '../../../services/api/teamApi';
import Layout from '../../../constants/Layout';
import Colors from '../../../constants/Colors';
import { FONT_FAMILY } from '../../../constants/Typography';

jest.mock('../../../services/api/teamActivityApi', () => ({
  __esModule: true,
  default: { getUserTeamsIncompleteAssignments: jest.fn(), getUserTeamsActivityFeed: jest.fn(), sendNudge: jest.fn(), celebrateActivity: jest.fn() },
}));
jest.mock('../../../services/api/progressApi', () => ({
  __esModule: true, default: { getPlayerProgress: jest.fn(), getStreakData: jest.fn() },
}));
jest.mock('../../../services/api/teamApi', () => ({ __esModule: true, default: { getTeams: jest.fn() } }));
jest.mock('../../../contexts/AuthContext', () => ({ useAuth: () => ({ user: { userId: 'me', role: 'player' } }) }));
jest.mock('../../../contexts/BrandThemeContext', () => ({ useBrandColors: () => ({ primary: '#123456' }) }));
jest.mock('../../../components/home/NextTrainingWidget', () => () => null);
jest.mock('../../../components/home/TeamStatusWidget', () => () => null);

const flat = (el) => StyleSheet.flatten(el.props.style) || {};
const up = (el, key) => {
  let n = el;
  while (n && flat(n)[key] === undefined) n = n.parent;
  return n ? flat(n)[key] : undefined;
};
const style = (text) => flat(screen.getByText(text));

const mount = async ({ level = 3, streak = 1000, incomplete = [], statsFail = false } = {}) => {
  progressApi.getPlayerProgress.mockImplementation(statsFail ? () => Promise.reject(new Error('x')) : () => Promise.resolve({ currentLevel: level }));
  progressApi.getStreakData.mockResolvedValue({ currentStreak: streak });
  teamActivityApi.getUserTeamsIncompleteAssignments.mockResolvedValue(incomplete);
  teamActivityApi.getUserTeamsActivityFeed.mockResolvedValue([]);
  teamApi.getTeams.mockResolvedValue({ teams: [] });
  const r = render(<HomeScreen navigation={{ navigate: jest.fn() }} />);
  await act(async () => {});
  return r;
};

describe('HomeScreen theme', () => {
  beforeEach(() => {
    jest.spyOn(console, 'log').mockImplementation(() => {});
    jest.spyOn(console, 'error').mockImplementation(() => {});
  });
  afterEach(() => jest.restoreAllMocks());

  it('AC-5: header is flat Coal Black (no gradient), ignoring the org colour', async () => {
    await mount();
    expect(screen.UNSAFE_queryAllByType('LinearGradient')).toHaveLength(0);
    expect(up(screen.getByText('Welcome back,'), 'backgroundColor')).toBe(Colors.background);
  });

  it('AC-5/AC-13: stats card is Iron; numbers are Display, level in Brass and streak in orange; labels are Label', async () => {
    await mount({ level: 3, streak: 1000 });
    const level = style('3');
    const streak = style('1000');
    expect(level.color).toBe(Colors.station);
    expect(streak.color).toBe(Colors.primary);
    [level, streak].forEach((s) => expect(s.fontFamily).toBe(FONT_FAMILY.display));
    expect(style('STATION · LEVEL').fontFamily).toBe(FONT_FAMILY.label);
    expect(style('ON TRACK · DAY STREAK').fontFamily).toBe(FONT_FAMILY.label);
    expect(up(screen.getByText('STATION · LEVEL'), 'backgroundColor')).toBe(Colors.card);
  });

  it('AC-14: a 4-digit stat number stays on one line and shrinks to fit rather than truncating', async () => {
    await mount({ level: 9999, streak: 1000 });
    const node = screen.getByText('9999');
    expect(node.props.numberOfLines).toBe(1);
    expect(node.props.adjustsFontSizeToFit).toBe(true);
    expect(node.props.ellipsizeMode).not.toBe('tail');
  });

  it('AC-5: pull-to-refresh and spinners are Firebox Orange', async () => {
    const { UNSAFE_getByType } = await mount();
    const rc = UNSAFE_getByType(RefreshControl);
    expect(rc.props.tintColor).toBe(Colors.primary);
    expect(rc.props.colors).toEqual([Colors.primary]);
  });

  it('AC-7: the stats error shows only a colour change: Redline text on Coal Black, same words', async () => {
    await mount({ statsFail: true });
    const s = style('Couldn\'t load your stats.');
    expect(s.color).toBe(Colors.error);
    expect(up(screen.getByText('Couldn\'t load your stats.').parent, 'backgroundColor')).toBe(Colors.background);
  });

  it('AC-6: a teammate who has not trained: icon and overdue text are Steam Grey, all text still shows', async () => {
    const { UNSAFE_getAllByType } = await mount({
      incomplete: [{ assignmentId: 'A', userId: 'u1', userName: 'Uma', teamName: 'Hawks', programName: 'Speed', daysOverdue: 2 }],
    });
    expect(style('Due 2 days ago').color).toBe(Colors.textSecondary);
    expect(screen.getByText('Uma')).toBeTruthy();
    expect(screen.getByText('Speed')).toBeTruthy();
    const { Ionicons } = require('@expo/vector-icons');
    const alarm = UNSAFE_getAllByType(Ionicons).find((i) => i.props.name === 'alarm');
    expect(alarm.props.color).toBe(Colors.textSecondary);
  });

  it('AC-5: section titles and body text use Display/Label/Body roles and no fontWeight', async () => {
    await mount({
      incomplete: [{ assignmentId: 'A', userId: 'u1', userName: 'Uma', teamName: 'Hawks', programName: 'Speed', daysOverdue: 0 }],
    });
    expect(style('NOT DONE YET TODAY').fontFamily).toBe(FONT_FAMILY.label);
    expect(style('Welcome back,').fontFamily).toBe(FONT_FAMILY.body);
    expect(style('Not done yet today').fontFamily).toBe(FONT_FAMILY.body);
    expect(style('Welcome back,')).not.toHaveProperty('fontWeight');
  });
});

describe('AC-14: 4-digit stat numbers fit on a 320 pt screen without relying on font shrinking', () => {
  beforeEach(() => {
    jest.spyOn(console, 'log').mockImplementation(() => {});
    jest.spyOn(console, 'error').mockImplementation(() => {});
  });
  afterEach(() => jest.restoreAllMocks());

  it('the stat column is at least as wide as 4 Display digits (react-native-web ignores adjustsFontSizeToFit)', async () => {
    await mount({ level: 9999, streak: 1000 });
    const hosts = screen.UNSAFE_root.findAll((n) => typeof n.type === 'string');
    const find = (pred) => hosts.find((n) => pred(flat(n)));
    const card = find((s) => s.flexDirection === 'row' && s.borderRadius === 16 && s.padding === 16);
    const icon = find((s) => s.width === 48 && s.height === 48 && s.borderRadius === 12);
    const divider = find((s) => s.width === 1 && s.height === 48);
    const num = flat(screen.getByText('9999'));
    const inner = 320 - 2 * Layout.spacing.lg - 2 * flat(card).padding;
    const d = flat(divider);
    const perItem = (inner - d.width - 2 * (d.marginHorizontal || 0)) / 2;
    const i = flat(icon);
    const column = perItem - i.width - (i.marginRight || 0);
    // Big Shoulders Display Black digits are about 0.5 em wide.
    expect(column).toBeGreaterThanOrEqual(4 * 0.5 * num.fontSize);
  });
});
