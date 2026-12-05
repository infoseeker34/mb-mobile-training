import React from 'react';
import { StyleSheet, Alert, Text, TouchableOpacity } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { render, screen, act, fireEvent } from '@testing-library/react-native';
import TeamStatusWidget from '../TeamStatusWidget';
import NextTrainingWidget from '../NextTrainingWidget';
import Glyph from '../../common/Glyph';
import teamApi from '../../../services/api/teamApi';
import teamActivityApi from '../../../services/api/teamActivityApi';
import assignmentApi from '../../../services/api/assignmentApi';
import Colors from '../../../constants/Colors';
import { localToday } from '../../../services/utils/assignmentDates';
import { contrastRatio } from '../../../services/utils/contrast';

jest.mock('@react-navigation/native', () => ({ useNavigation: () => ({ navigate: jest.fn() }) }));
jest.mock('../../../services/api/teamApi', () => ({ __esModule: true, default: { getTeamMembers: jest.fn(), getTeamStreak: jest.fn() } }));
jest.mock('../../../services/api/teamActivityApi', () => ({
  __esModule: true,
  default: { getTodaysNudges: jest.fn(), getTodaysAssignmentCompletions: jest.fn(), sendNudge: jest.fn() },
}));
jest.mock('../../../services/api/assignmentApi', () => ({ __esModule: true, default: { getUserAssignments: jest.fn() } }));

const flat = (el) => StyleSheet.flatten(el.props.style) || {};
// Text nodes that are words on screen (an Ionicon renders its own Text for the glyph font).
const inIcon = (n) => { for (let p = n.parent; p; p = p.parent) if (p.type === Ionicons) return true; return false; };
const texts = (root) => root.UNSAFE_getAllByType(Text).filter((t) => !inIcon(t)).length;
const buttons = (root) => root.UNSAFE_queryAllByType(TouchableOpacity).length;

// Counts of Text nodes before the reskin (same lines, only wording changed).
const TEXTS_COLLAPSED = 5;
const TEXTS_EXPANDED = 14;
const TEXTS_FUTURE = 5;
const TEXTS_TODAY = 4 // was 5: the approved AC-10 drops the bolt;

const MEMBERS = [
  { user_id: 'me', display_name: 'Me' }, { user_id: 'u1', display_name: 'Uma' }, { user_id: 'u2', display_name: 'Ben' },
];
const TODAY_ASSIGNMENT = {
  assignmentId: 'a', teamId: 't', status: 'active', isRecurring: true, daysOfWeek: [0, 1, 2, 3, 4, 5, 6], programName: 'Speed',
};

const loadTeam = async ({ assignments = [TODAY_ASSIGNMENT] } = {}) => {
  teamApi.getTeamMembers.mockResolvedValue(MEMBERS);
  teamApi.getTeamStreak.mockResolvedValue({ currentStreak: 7 });
  assignmentApi.getUserAssignments.mockResolvedValue(assignments);
  teamActivityApi.getTodaysNudges.mockResolvedValue([]);
  teamActivityApi.getTodaysAssignmentCompletions.mockResolvedValue({ completed: 1, total: 3, completedUserIds: ['u1'] });
  const r = render(<TeamStatusWidget teamId="t" teamName="Hawks" userId="me" />);
  await act(async () => {});
  return r;
};

describe('P4.3 team card speaks Full Steam', () => {
  beforeEach(() => {
    jest.spyOn(console, 'log').mockImplementation(() => {});
    jest.spyOn(console, 'error').mockImplementation(() => {});
  });
  afterEach(() => jest.restoreAllMocks());

  it('AC-2 / AC-T11: "Team Streak" reads TEAM STEAM and the number is unchanged', async () => {
    await loadTeam();
    expect(screen.getByText('TEAM STEAM')).toBeTruthy();
    expect(screen.queryByText('Team Streak')).toBeNull();
    expect(screen.getByText('7')).toBeTruthy();
  });

  it('AC-3 / AC-T11: completion reads ON TRACK TODAY with the same N/M; no assignment keeps Team Members', async () => {
    await loadTeam();
    expect(screen.getByText('ON TRACK TODAY')).toBeTruthy();
    expect(screen.queryByText('Completed Today')).toBeNull();
    expect(screen.getByText('1/3')).toBeTruthy();
  });

  it('AC-3: with no assignment today the label stays Team Members', async () => {
    await loadTeam({ assignments: [] });
    expect(screen.getByText('Team Members')).toBeTruthy();
    expect(screen.queryByText('ON TRACK TODAY')).toBeNull();
    expect(screen.getByText('0/3')).toBeTruthy();
  });

  it("AC-1: the expanded section title reads TODAY'S HOMEWORK, the program name is unchanged", async () => {
    await loadTeam();
    fireEvent.press(screen.getByText('Hawks'));
    expect(screen.getByText("TODAY'S HOMEWORK")).toBeTruthy();
    expect(screen.queryByText("Today's Training")).toBeNull();
    expect(screen.getByText('Speed')).toBeTruthy();
  });

  it('AC-5: the team streak icon is the team-train glyph in Firebox Orange (not the org colour), decorative', async () => {
    const r = await loadTeam();
    const glyphs = r.UNSAFE_getAllByType(Glyph);
    expect(glyphs).toHaveLength(1);
    expect(glyphs[0].props.name).toBe('team-train');
    expect(glyphs[0].props.color).toBe(Colors.primary);
    expect(glyphs[0].props.accessibilityLabel).toBeUndefined();
    expect(r.UNSAFE_getAllByType(Ionicons).map((i) => i.props.name)).not.toContain('flame');
  });

  it('AC-5: the glyph is readable (3:1) on its Coal Black chip', () => {
    expect(contrastRatio(Colors.primary, Colors.background)).toBeGreaterThanOrEqual(3);
  });

  it('AC-6 / AC-9: no glyph or line added: the same text nodes, buttons and icons as before', async () => {
    const r = await loadTeam();
    expect(texts(r)).toBe(TEXTS_COLLAPSED);
    expect(buttons(r)).toBe(1);
    expect(r.UNSAFE_getAllByType(Ionicons)).toHaveLength(3); // people, chevron, checkmark (flame became a glyph)
    fireEvent.press(screen.getByText('Hawks'));
    expect(texts(r)).toBe(TEXTS_EXPANDED);
    expect(buttons(r)).toBe(2); // the card and Ben's Nudge (Me is self, Uma is done)
  });

  it("AC-8: the load error reads Couldn't load your team. with Retry unchanged", async () => {
    teamApi.getTeamMembers.mockRejectedValue(new Error('x'));
    render(<TeamStatusWidget teamId="t" teamName="Hawks" userId="me" />);
    await act(async () => {});
    expect(screen.getByText("Couldn't load your team.")).toBeTruthy();
    expect(screen.queryByText('Unable to load team data')).toBeNull();
    expect(screen.getByText('Retry')).toBeTruthy();
  });

  it('AC-10: nudge button reads Nudge then Nudged, and the confirmation reads Nudge sent', async () => {
    const alertSpy = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
    teamActivityApi.sendNudge.mockResolvedValue({});
    await loadTeam();
    fireEvent.press(screen.getByText('Hawks'));
    const nudges = screen.getAllByText('Nudge');
    expect(nudges).toHaveLength(1); // Ben only: Me is self, Uma is done
    expect(screen.queryByText('👋 Nudge')).toBeNull();
    await act(async () => { fireEvent.press(nudges[0]); });
    expect(alertSpy).toHaveBeenCalledWith('Nudge sent', 'Ben will receive a notification to complete their training.');
    expect(screen.getByText('Nudged')).toBeTruthy();
    expect(screen.queryByText('✓ Nudged')).toBeNull();
  });
});

describe('P4.3 next-training card speaks Full Steam', () => {
  const mount = async (a) => {
    assignmentApi.getUserAssignments.mockResolvedValue(a ? [a] : []);
    const r = render(<NextTrainingWidget userId="u" />);
    await act(async () => {});
    return r;
  };
  const A = (startDate) => ({
    assignmentId: 'a', programId: 'p', programName: 'Speed Ladder', isRecurring: false, status: 'scheduled', startDate,
  });
  const inDays = (n) => {
    const d = new Date(); d.setDate(d.getDate() + n);
    const p = (x) => String(x).padStart(2, '0');
    return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T00:00:00.000Z`;
  };

  it('AC-8: empty state reads the Full Steam title and message, same two lines', async () => {
    const r = await mount(null);
    expect(screen.getByText('Nothing scheduled yet')).toBeTruthy();
    expect(screen.getByText('Pick a plan in Training to schedule your next session.')).toBeTruthy();
    expect(screen.queryByText('No Upcoming Training')).toBeNull();
    expect(texts(r)).toBe(2); // title, message (D-05d: the 📅 text node is gone, no glyph in its place)
  });

  it('AC-8: a future session shows UP NEXT, not UPCOMING; the same lines', async () => {
    const r = await mount(A(inDays(3)));
    expect(screen.getByText('UP NEXT')).toBeTruthy();
    expect(screen.queryByText('UPCOMING')).toBeNull();
    expect(screen.getByText(/Your next training is in 3 days/)).toBeTruthy();
    expect(texts(r)).toBe(TEXTS_FUTURE);
  });

  it('AC-10: today shows TODAY with no bolt icon and no flexed-arm emoji; nothing else added or removed', async () => {
    const r = await mount(A(`${localToday()}T00:00:00.000Z`));
    expect(screen.getByText('TODAY')).toBeTruthy();
    expect(screen.queryByText('⚡')).toBeNull();
    expect(screen.getByText('Your training is scheduled for today! Tap to start your session.')).toBeTruthy();
    expect(screen.queryByText(/💪/)).toBeNull();
    expect(r.UNSAFE_queryAllByType(Glyph)).toHaveLength(0); // dropped, no glyph added
    expect(texts(r)).toBe(TEXTS_TODAY);
    expect(buttons(r)).toBe(1);
  });

  it("AC-8: the load error reads Couldn't load your schedule.", async () => {
    jest.spyOn(console, 'error').mockImplementation(() => {});
    assignmentApi.getUserAssignments.mockRejectedValue(new Error('x'));
    render(<NextTrainingWidget userId="u" />);
    await act(async () => {});
    expect(screen.getByText("Couldn't load your schedule.")).toBeTruthy();
    expect(screen.queryByText('Unable to load training schedule')).toBeNull();
  });
});
