import React from 'react';
import { StyleSheet, ActivityIndicator } from 'react-native';
import { render, screen, act } from '@testing-library/react-native';
import NextTrainingWidget from '../NextTrainingWidget';
import assignmentApi from '../../../services/api/assignmentApi';
import Colors from '../../../constants/Colors';
import { FONT_FAMILY } from '../../../constants/Typography';
import { localToday } from '../../../services/utils/assignmentDates';
import { contrastRatio } from '../../../services/utils/contrast';

jest.mock('@react-navigation/native', () => ({ useNavigation: () => ({ navigate: jest.fn() }) }));
jest.mock('../../../services/api/assignmentApi', () => ({ __esModule: true, default: { getUserAssignments: jest.fn() } }));

const flat = (el) => StyleSheet.flatten(el.props.style) || {};
const up = (el, key) => {
  let n = el;
  while (n && flat(n)[key] === undefined) n = n.parent;
  return n ? flat(n)[key] : undefined;
};
const A = (startDate) => ({
  assignmentId: 'a', programId: 'p', programName: 'Speed Ladder', isRecurring: false, status: 'scheduled', startDate,
});

const mount = async (a) => {
  assignmentApi.getUserAssignments.mockResolvedValue([a]);
  render(<NextTrainingWidget userId="u" />);
  await act(async () => {});
};

describe('NextTrainingWidget theme', () => {
  it('AC-5/AC-12: the TODAY highlight is orange with readable text, in the Label role; card is Iron', async () => {
    await mount(A(`${localToday()}T00:00:00.000Z`));
    const badge = flat(screen.getByText('TODAY'));
    expect(badge.fontFamily).toBe(FONT_FAMILY.label);
    const bgc = badge.backgroundColor || Colors.card;
    expect([badge.color, bgc].includes(Colors.primary)).toBe(true);
    expect(contrastRatio(badge.color, bgc)).toBeGreaterThanOrEqual(4.5);
    const t = screen.getByText('TODAY');
    expect(up(t, 'borderLeftColor')).toBe(Colors.primary);
    expect(up(screen.getByText('Speed Ladder'), 'backgroundColor')).toBe(Colors.card);
  });

  it('AC-5: the title is Steam White and the message is Body', async () => {
    await mount(A(`${localToday()}T00:00:00.000Z`));
    expect(flat(screen.getByText('Speed Ladder')).color).toBe(Colors.text);
    expect(flat(screen.getByText(/scheduled for today/)).fontFamily).toBe(FONT_FAMILY.body);
  });

  it('AC-5: the loading spinner is Firebox Orange', () => {
    assignmentApi.getUserAssignments.mockReturnValue(new Promise(() => {}));
    const { UNSAFE_getByType } = render(<NextTrainingWidget userId="u" />);
    expect(UNSAFE_getByType(ActivityIndicator).props.color).toBe(Colors.primary);
  });

  it('AC-7: the load error keeps its words and uses Steam White or Redline on Coal Black', async () => {
    assignmentApi.getUserAssignments.mockRejectedValue(new Error('x'));
    jest.spyOn(console, 'error').mockImplementation(() => {});
    render(<NextTrainingWidget userId="u" />);
    await act(async () => {});
    expect([Colors.text, Colors.error]).toContain(flat(screen.getByText('Unable to load training schedule')).color);
  });
});
