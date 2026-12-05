import React from 'react';
import { StyleSheet, TouchableOpacity } from 'react-native';
import { render, screen, act, fireEvent, within, waitFor } from '@testing-library/react-native';
import { Ionicons } from '@expo/vector-icons';
import HomeScreen from '../HomeScreen';
import Glyph from '../../../components/common/Glyph';
import Colors from '../../../constants/Colors';
import { contrastRatio } from '../../../services/utils/contrast';
import teamActivityApi from '../../../services/api/teamActivityApi';
import progressApi from '../../../services/api/progressApi';
import teamApi from '../../../services/api/teamApi';

jest.mock('../../../services/api/teamActivityApi', () => ({
  __esModule: true,
  default: { getUserTeamsIncompleteAssignments: jest.fn(), getUserTeamsActivityFeed: jest.fn(), sendNudge: jest.fn(), celebrateActivity: jest.fn() },
}));
jest.mock('../../../services/api/progressApi', () => ({
  __esModule: true, default: { getPlayerProgress: jest.fn(), getStreakData: jest.fn() },
}));
jest.mock('../../../services/api/teamApi', () => ({ __esModule: true, default: { getTeams: jest.fn() } }));
jest.mock('../../../contexts/AuthContext', () => ({
  useAuth: () => ({ user: { userId: 'me', displayName: 'Maya', role: 'player' } }),
}));
// The org colour must never reach a glyph: give it a loud value the tests can look for.
jest.mock('../../../contexts/BrandThemeContext', () => ({ useBrandColors: () => ({ primary: '#123456' }) }));
jest.mock('../../../components/home/NextTrainingWidget', () => () => null);
jest.mock('../../../components/home/TeamStatusWidget', () => () => null);

const flat = (el) => StyleSheet.flatten(el.props.style) || {};
const now = new Date().toISOString();
const FEED = [
  { activityId: 1, activityType: 'level_up', activityData: { new_level: 6 }, userName: 'Ana', createdAt: now, userCelebrated: false },
  { activityId: 2, activityType: 'streak_milestone', activityData: { streak_days: 30 }, userName: 'Bo', createdAt: now, userCelebrated: true },
  { activityId: 3, activityType: 'sessions_milestone', activityData: { total_sessions: 50 }, userName: 'Cy', createdAt: now, userCelebrated: false },
  { activityId: 4, activityType: 'achievement_unlocked', activityData: {}, userName: 'Di', createdAt: now, userCelebrated: false },
  { activityId: 5, activityType: 'achievement_unlocked', activityData: { achievement_name: 'Iron Will' }, userName: 'Ed', createdAt: now, userCelebrated: false },
];
const OVERDUE = [
  { assignmentId: 'A', userId: 'u1', userName: 'Uma', teamName: 'Hawks', programName: 'Speed', daysOverdue: 2 },
  { assignmentId: 'B', userId: 'u2', userName: 'Ben', teamName: 'Hawks', programName: 'Agility', daysOverdue: 1 },
  { assignmentId: 'C', userId: 'u3', userName: 'Kai', teamName: 'Hawks', programName: 'Power', daysOverdue: 0 },
];

const mount = async ({ level = 5, streak = 12, feed = FEED, incomplete = OVERDUE, teams = [{ id: 't', name: 'Hawks' }], statsFail = false, whistleFails = false } = {}) => {
  progressApi.getPlayerProgress.mockImplementation(statsFail ? () => Promise.reject(new Error('x')) : () => Promise.resolve({ currentLevel: level }));
  progressApi.getStreakData.mockResolvedValue(streak === null ? null : { currentStreak: streak });
  teamActivityApi.getUserTeamsIncompleteAssignments.mockResolvedValue(incomplete);
  teamActivityApi.getUserTeamsActivityFeed.mockResolvedValue(feed);
  teamActivityApi.celebrateActivity.mockImplementation(whistleFails ? () => Promise.reject(new Error('x')) : () => Promise.resolve({}));
  teamActivityApi.sendNudge.mockResolvedValue({});
  teamApi.getTeams.mockResolvedValue({ teams });
  const r = render(<HomeScreen navigation={{ navigate: jest.fn() }} />);
  await act(async () => {});
  return r;
};

// The card of a teammate: walk up from their name to the node that holds a button.
const cardOf = (name) => {
  let n = screen.getByText(name);
  while (n && !n.findAll((x) => x.type === TouchableOpacity).length) n = n.parent;
  return n;
};
const glyphsIn = (root) => root.findAll((n) => n.type === Glyph);
const textsOf = () => screen.root.findAll((n) => n.type === 'Text').map((t) => [].concat(t.props.children).join('')).filter((t) => t && !/^[\uE000-\uF8FF]+$/.test(t)); // icon glyph characters are not text

describe('HomeScreen speaks Full Steam', () => {
  beforeEach(() => {
    jest.spyOn(console, 'log').mockImplementation(() => {});
    jest.spyOn(console, 'error').mockImplementation(() => {});
  });
  afterEach(() => jest.restoreAllMocks());

  // ---- BR-S9 on track -------------------------------------------------------------
  it('AC-1/AC-T26: a streak of 12 reads "12" under ON TRACK · DAY STREAK', async () => {
    await mount({ streak: 12 });
    expect(screen.getByText('12')).toBeTruthy();
    expect(screen.getByText('ON TRACK · DAY STREAK')).toBeTruthy();
    expect(screen.queryByText('Day Streak')).toBeNull();
  });

  it.each([[0], [1]])('AC-2: a streak of %i shows the number and the same label, nothing added', async (n) => {
    await mount({ streak: n, feed: [], incomplete: [], teams: [] });
    expect(screen.getByText(String(n))).toBeTruthy();
    expect(screen.getByText('ON TRACK · DAY STREAK')).toBeTruthy();
    // Welcome back, name, level, its label, the streak and its label: nothing else.
    expect(textsOf()).toEqual(['Welcome back,', 'Maya', '5', 'STATION · LEVEL', String(n), 'ON TRACK · DAY STREAK']);
  });

  it('AC-2: a player with no streak yet (null) shows 0 as today', async () => {
    await mount({ streak: null, feed: [], incomplete: [], teams: [] });
    expect(screen.getByText('0')).toBeTruthy();
  });

  it('AC-3: a teammate streak milestone reads "N days on track"', async () => {
    await mount();
    expect(screen.getByText('30 days on track')).toBeTruthy();
    expect(screen.queryByText('30-Day Streak')).toBeNull();
  });

  it('AC-4: a stats failure replaces the card with the reworded message', async () => {
    await mount({ statsFail: true });
    expect(screen.getByText("Couldn't load your stats.")).toBeTruthy();
    expect(screen.queryByText('ON TRACK · DAY STREAK')).toBeNull();
    expect(screen.queryByText('STATION · LEVEL')).toBeNull();
  });

  it('AC-5/AC-9/AC-T26: the same numbers show as before for the same account (4-digit values, level and streak)', async () => {
    await mount({ level: 1234, streak: 987 });
    const level = within(screen.getByLabelText('1234, station, level'));
    const streak = within(screen.getByLabelText('987, on track, day streak'));
    expect(level.getByText('1234')).toBeTruthy();
    expect(level.getByText('STATION · LEVEL')).toBeTruthy();
    expect(streak.getByText('987')).toBeTruthy();
    expect(streak.getByText('ON TRACK · DAY STREAK')).toBeTruthy();
  });

  it('AC-6: the streak stat reads "12, on track, day streak" to a screen reader', async () => {
    await mount({ streak: 12 });
    expect(screen.getByLabelText('12, on track, day streak')).toBeTruthy();
  });

  // ---- BR-S10 stations ----------------------------------------------------------
  it('AC-7: level 5 reads "5" under STATION · LEVEL, the number in Brass', async () => {
    await mount({ level: 5 });
    expect(within(screen.getByLabelText('5, station, level')).getByText('STATION · LEVEL')).toBeTruthy();
    expect(flat(screen.getByText('5')).color).toBe(Colors.station);
    expect(screen.queryByText('Current Level')).toBeNull();
  });

  it('AC-8: a teammate level-up reads "Reached Station N"', async () => {
    await mount();
    expect(screen.getByText('Reached Station 6')).toBeTruthy();
    expect(screen.queryByText('Reached Level 6')).toBeNull();
  });

  it('AC-10: the station stat reads "5, station, level" to a screen reader', async () => {
    await mount({ level: 5 });
    expect(screen.getByLabelText('5, station, level')).toBeTruthy();
  });

  // ---- BR-S12 whistle -----------------------------------------------------------
  it('AC-11/AC-17: the button reads Whistle; an already-celebrated milestone reads Whistled and is disabled', async () => {
    await mount();
    expect(within(cardOf('Ana')).getByText('Whistle')).toBeTruthy();
    const done = within(cardOf('Bo')).getByText('Whistled');
    expect(within(cardOf('Bo')).UNSAFE_getByType(TouchableOpacity).props.disabled).toBe(true);
    expect(done).toBeTruthy();
    expect(screen.queryByText(/Celebrat/)).toBeNull();
  });

  it('AC-11: tapping Whistle calls the same API and flips only that card to Whistled', async () => {
    await mount();
    fireEvent.press(within(cardOf('Ana')).getByText('Whistle'));
    await waitFor(() => expect(within(cardOf('Ana')).getByText('Whistled')).toBeTruthy());
    expect(teamActivityApi.celebrateActivity).toHaveBeenCalledTimes(1);
    expect(teamActivityApi.celebrateActivity).toHaveBeenCalledWith(1);
    expect(within(cardOf('Cy')).getByText('Whistle')).toBeTruthy();
  });

  it('AC-12: a failed whistle behaves as before: logged, no message, button stays Whistle', async () => {
    global.alert = jest.fn();
    await mount({ whistleFails: true });
    fireEvent.press(within(cardOf('Ana')).getByText('Whistle'));
    await waitFor(() => expect(console.error).toHaveBeenCalledWith('Error celebrating milestone:', expect.any(Error)));
    expect(global.alert).not.toHaveBeenCalled();
    expect(within(cardOf('Ana')).getByText('Whistle')).toBeTruthy();
  });

  it('AC-13: an unnamed achievement reads "New badge"; a named one shows its name', async () => {
    await mount();
    expect(screen.getByText('New badge')).toBeTruthy();
    expect(screen.getByText('Iron Will')).toBeTruthy();
    expect(screen.queryByText('Achievement Unlocked')).toBeNull();
  });

  it('AC-14: a sessions milestone reads "N sessions done"', async () => {
    await mount();
    expect(screen.getByText('50 sessions done')).toBeTruthy();
    expect(screen.queryByText('Completed 50 Sessions')).toBeNull();
  });

  it('AC-15: section header and subtitle are reworded', async () => {
    await mount();
    expect(screen.getByText('TEAM MILESTONES')).toBeTruthy();
    expect(screen.getByText('Give a teammate a whistle.')).toBeTruthy();
    expect(screen.queryByText("Celebrate your teammates' achievements")).toBeNull();
    expect(screen.queryByText(/🏆/)).toBeNull();
  });

  it('AC-16: with no team and no feed there is no team section or milestone section', async () => {
    await mount({ teams: [], feed: [], incomplete: [] });
    expect(screen.queryByText('MY TEAMS')).toBeNull();
    expect(screen.queryByText('TEAM MILESTONES')).toBeNull();
  });

  it('AC-18: the Whistle button is labelled "Whistle" / "Whistled" for a screen reader', async () => {
    await mount();
    expect(within(cardOf('Ana')).UNSAFE_getByType(TouchableOpacity).props.accessibilityLabel).toBe('Whistle');
    expect(within(cardOf('Bo')).UNSAFE_getByType(TouchableOpacity).props.accessibilityLabel).toBe('Whistled');
  });

  // ---- BR-S14 glyphs ------------------------------------------------------------
  it('AC-19/AC-21: stat and milestone icons are brand glyphs in the table colours, never the org colour', async () => {
    await mount();
    const all = glyphsIn(screen.root).map((g) => [g.props.name, g.props.color]);
    // Stats: next-stop Brass (station), on-track Firebox Orange (streak).
    expect(all).toContainEqual(['next-stop', Colors.station]);
    expect(all).toContainEqual(['on-track', Colors.primary]);
    // Milestones.
    expect(glyphsIn(cardOf('Ana')).map((g) => [g.props.name, g.props.color])).toContainEqual(['next-stop', Colors.station]);
    expect(glyphsIn(cardOf('Bo')).map((g) => [g.props.name, g.props.color])).toContainEqual(['on-track', Colors.primary]);
    expect(glyphsIn(cardOf('Di')).map((g) => [g.props.name, g.props.color])).toContainEqual(['brass-plate', Colors.station]);
    glyphsIn(screen.root).forEach((g) => expect(g.props.color).not.toBe('#123456'));
    // Brass only for stations and badges; orange for on-track.
    all.filter(([, c]) => c === Colors.station).forEach(([n]) => expect(['next-stop', 'brass-plate']).toContain(n));
  });

  it('AC-19: the replaced Ionicons are gone (flash, flame, trophy for level-up, star); the sessions ribbon stays', async () => {
    await mount();
    const names = screen.UNSAFE_getAllByType(Ionicons).map((i) => i.props.name);
    ['flash', 'flame', 'star'].forEach((n) => expect(names).not.toContain(n));
    expect(names).not.toContain('trophy');
    expect(names).toContain('ribbon');
    expect(names).toContain('alarm');
  });

  it('AC-19: the whistle glyph is Coal Black on the orange button and a done colour that reads on Smokebox', async () => {
    await mount();
    const active = glyphsIn(cardOf('Ana')).find((g) => g.props.name === 'whistle');
    expect(active.props.color).toBe(Colors.onPrimary);
    const done = glyphsIn(cardOf('Bo')).find((g) => g.props.name === 'whistle');
    expect(done.props.color).toBe(Colors.onPrimary);
    expect(done.props.accessibilityLabel).toBeUndefined();
  });

  it('S14 AC-7: every glyph colour reaches 3:1 on its real background (incl. the done whistle on Smokebox)', async () => {
    await mount();
    // [glyph colour, background it sits on]
    const pairs = [
      [Colors.station, Colors.card], [Colors.primary, Colors.card],       // stat glyphs on Iron
      [Colors.station, Colors.card], [Colors.primary, Colors.card],       // milestone glyphs on Iron (tint is lighter than card by < 1%)
      [Colors.onPrimary, Colors.primary],                                 // whistle on orange
      [Colors.onPrimary, Colors.disabled],                                // whistle when done, on Smokebox Grey
    ];
    pairs.forEach(([fg, bg]) => expect(contrastRatio(fg, bg)).toBeGreaterThanOrEqual(3));
    // The old choice fails, which is why it was changed.
    expect(contrastRatio(Colors.textSecondary, Colors.disabled)).toBeLessThan(3);
  });

  it('AC-20: places with no icon today get no glyph (no glyph beside the zero-streak number, Nudge or section titles)', async () => {
    await mount({ streak: 0, feed: [], incomplete: OVERDUE });
    const names = glyphsIn(screen.root).map((g) => g.props.name);
    expect(names.sort()).toEqual(['next-stop', 'on-track']); // the two stat icons only (they existed as icons)
    expect(within(cardOf('Uma')).queryAllByText('Nudge').length).toBe(1);
    expect(glyphsIn(cardOf('Uma'))).toHaveLength(0);
  });

  // ---- BR-S15 voice -------------------------------------------------------------
  it('AC-22: greeting, headers and nudge feed use the new strings', async () => {
    await mount();
    expect(screen.getByText('Welcome back,')).toBeTruthy();
    const name = screen.getByText('Maya');
    expect(flat(name).textTransform).toBe('uppercase'); // renders MAYA
    expect(screen.queryByText(/👋/)).toBeNull();
    expect(screen.getByText('MY TEAMS')).toBeTruthy();
    expect(screen.getByText('NOT DONE YET TODAY')).toBeTruthy();
    expect(screen.getByText('A quick nudge helps.')).toBeTruthy();
    expect(screen.getAllByText('Not done yet today')).toHaveLength(3);
    expect(screen.getByText('Due 2 days ago')).toBeTruthy();
    expect(screen.getByText('Due 1 day ago')).toBeTruthy();
    expect(screen.queryByText(/overdue/)).toBeNull();
    expect(screen.getAllByText('Nudge')).toHaveLength(3);
  });

  it('AC-22: no overdue line for a teammate who is not overdue', async () => {
    await mount();
    expect(within(cardOf('Kai')).queryByText(/Due /)).toBeNull();
  });

  it('AC-23: the overdue count is Steam Grey (not Redline) and the alarm icon stays, Steam Grey', async () => {
    await mount();
    expect(flat(screen.getByText('Due 2 days ago')).color).toBe(Colors.textSecondary);
    const alarms = screen.UNSAFE_getAllByType(Ionicons).filter((i) => i.props.name === 'alarm');
    expect(alarms).toHaveLength(3);
    alarms.forEach((a) => expect(a.props.color).toBe(Colors.textSecondary));
  });

  it('AC-25: Nudge flips to Nudged and disables, as Nudged! did', async () => {
    await mount();
    fireEvent.press(within(cardOf('Uma')).getByText('Nudge'));
    await waitFor(() => expect(within(cardOf('Uma')).getByText('Nudged')).toBeTruthy());
    expect(within(cardOf('Uma')).UNSAFE_getByType(TouchableOpacity).props.disabled).toBe(true);
    expect(teamActivityApi.sendNudge).toHaveBeenCalledWith('u1', 'A');
  });

  it('AC-24: text nodes and buttons are the pre-change numbers; only wording, glyphs and colour differ', async () => {
    // The fixture the pre-change screen was measured with: 4 milestones, 1 overdue teammate, 1 team.
    await mount({ feed: FEED.slice(0, 4), incomplete: [OVERDUE[0]] });
    expect(textsOf()).toHaveLength(33);
    expect(screen.UNSAFE_getAllByType(TouchableOpacity)).toHaveLength(6);
  });
});
