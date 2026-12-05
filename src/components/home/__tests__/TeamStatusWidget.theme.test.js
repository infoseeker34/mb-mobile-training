import React from 'react';
import { StyleSheet, ActivityIndicator } from 'react-native';
import { render, screen, act, fireEvent } from '@testing-library/react-native';
import TeamStatusWidget from '../TeamStatusWidget';
import teamApi from '../../../services/api/teamApi';
import teamActivityApi from '../../../services/api/teamActivityApi';
import assignmentApi from '../../../services/api/assignmentApi';
import Colors from '../../../constants/Colors';
import { FONT_FAMILY } from '../../../constants/Typography';
import { contrastRatio } from '../../../services/utils/contrast';

jest.mock('../../../services/api/teamApi', () => ({ __esModule: true, default: { getTeamMembers: jest.fn(), getTeamStreak: jest.fn() } }));
jest.mock('../../../services/api/teamActivityApi', () => ({
  __esModule: true,
  default: { getTodaysNudges: jest.fn(), getTodaysAssignmentCompletions: jest.fn(), sendNudge: jest.fn() },
}));
jest.mock('../../../services/api/assignmentApi', () => ({ __esModule: true, default: { getUserAssignments: jest.fn() } }));

const flat = (el) => StyleSheet.flatten(el.props.style) || {};
const up = (el, key) => {
  let n = el;
  while (n && flat(n)[key] === undefined) n = n.parent;
  return n ? flat(n)[key] : undefined;
};

describe('TeamStatusWidget theme', () => {
  beforeEach(() => {
    jest.spyOn(console, 'log').mockImplementation(() => {});
    jest.spyOn(console, 'error').mockImplementation(() => {});
  });
  afterEach(() => jest.restoreAllMocks());

  it('AC-5/AC-7: the existing error card keeps its words; Retry is the orange primary button with Coal Black text', async () => {
    teamApi.getTeamMembers.mockRejectedValue(new Error('x'));
    render(<TeamStatusWidget teamId="t" teamName="Hawks" userId="me" />);
    await act(async () => {});
    const err = flat(screen.getByText('Unable to load team data'));
    expect([Colors.text, Colors.error]).toContain(err.color);
    const retryText = flat(screen.getByText('Retry'));
    expect(up(screen.getByText('Retry'), 'backgroundColor')).toBe(Colors.primary);
    expect(retryText.color).toBe(Colors.onPrimary);
    expect(retryText.fontFamily).toBe(FONT_FAMILY.label);
  });

  it('AC-5: the loading spinner is Firebox Orange', () => {
    teamApi.getTeamMembers.mockReturnValue(new Promise(() => {}));
    const { UNSAFE_getByType } = render(<TeamStatusWidget teamId="t" teamName="Hawks" userId="me" />);
    expect(UNSAFE_getByType(ActivityIndicator).props.color).toBe(Colors.primary);
  });

  describe('loaded', () => {
    const load = async () => {
      teamApi.getTeamMembers.mockResolvedValue([
        { user_id: 'me', display_name: 'Me' }, { user_id: 'u1', display_name: 'Uma' }, { user_id: 'u2', display_name: 'Ben' },
      ]);
      teamApi.getTeamStreak.mockResolvedValue({ currentStreak: 9999 });
      assignmentApi.getUserAssignments.mockResolvedValue([{
        assignmentId: 'a', teamId: 't', status: 'active', isRecurring: true, daysOfWeek: [0, 1, 2, 3, 4, 5, 6], programName: 'Speed',
      }]);
      teamActivityApi.getTodaysNudges.mockResolvedValue([]);
      teamActivityApi.getTodaysAssignmentCompletions.mockResolvedValue({ completed: 1, total: 3, completedUserIds: ['u1'] });
      render(<TeamStatusWidget teamId="t" teamName="Hawks" userId="me" />);
      await act(async () => {});
    };

    it('AC-5/AC-13/AC-14: team stat numbers are Display and do not truncate; labels are Label', async () => {
      await load();
      const n = screen.getByText('9999');
      expect(flat(n).fontFamily).toBe(FONT_FAMILY.display);
      expect(n.props.numberOfLines).toBe(1);
      expect(n.props.adjustsFontSizeToFit).toBe(true);
      expect(flat(screen.getByText('Team Streak')).fontFamily).toBe(FONT_FAMILY.label);
    });

    it('AC-5: done marks are Signal Green; text pairs are readable', async () => {
      await load();
      fireEvent.press(screen.getByText('Hawks'));
      expect(flat(screen.getByText('Done')).color).toBe(Colors.success);
      const nudge = flat(screen.getByText(/Nudge$/));
      const nudgeBg = up(screen.getByText(/Nudge$/), 'backgroundColor');
      expect(contrastRatio(nudge.color, nudgeBg)).toBeGreaterThanOrEqual(4.5);
    });
  });
});
