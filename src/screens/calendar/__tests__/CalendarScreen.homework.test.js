import React from 'react';
import { render, screen, fireEvent, act } from '@testing-library/react-native';
import CalendarScreen, { getEventStyle } from '../CalendarScreen';
import Glyph from '../../../components/common/Glyph';
import assignmentApi from '../../../services/api/assignmentApi';
import Colors from '../../../constants/Colors';
import { contrastRatio } from '../../../services/utils/contrast';

jest.mock('../../../services/api/assignmentApi', () => ({ __esModule: true, default: { getUserAssignments: jest.fn() } }));
jest.mock('../../../contexts/AuthContext', () => ({ useAuth: () => ({ user: { userId: 'me', role: 'player' } }) }));
jest.mock('@react-navigation/native', () => ({ useFocusEffect: () => {} }));
jest.mock('expo-linear-gradient', () => ({ LinearGradient: 'LinearGradient' }));
const PURPLE = '#8b5cf6';
jest.mock('../../../contexts/BrandThemeContext', () => ({ useBrandColors: () => ({ primary: '#8b5cf6' }) }));

const at = (days) => {
  const d = new Date();
  d.setDate(d.getDate() + days);
  return d.toISOString().split('T')[0] + 'T15:00:00.000Z';
};
const TEAM = { assignmentId: 't1', programName: 'Team passing', isRecurring: false, assignmentType: 'team', status: 'active', teamId: 'tm1', teamName: 'U12 Blue', assignedByName: 'Coach Dana', isAllDay: true, startDate: at(1), duration: 30 };
const PERSONAL = { assignmentId: 'p1', programName: 'Solo dribbling', isRecurring: false, assignmentType: 'personal', status: 'active', isAllDay: true, startDate: at(2), duration: 20 };

const mount = async (assignments = [TEAM, PERSONAL]) => {
  assignmentApi.getUserAssignments.mockResolvedValue(assignments);
  const r = render(<CalendarScreen navigation={{ navigate: jest.fn() }} />);
  await act(async () => {});
  return r;
};

beforeEach(() => {
  jest.spyOn(console, 'log').mockImplementation(() => {});
  jest.spyOn(console, 'error').mockImplementation(() => {});
});
afterEach(() => jest.restoreAllMocks());

describe('Calendar: HomeWork wording (BR-S11)', () => {
  it('AC-1: team items are labelled HomeWork, personal items My plan, events Event', async () => {
    await mount();
    expect(screen.getAllByText('HomeWork')).toHaveLength(1);
    expect(screen.getAllByText('My plan')).toHaveLength(1);
    expect(screen.queryByText('Team')).toBeNull();
    expect(screen.queryByText('Personal')).toBeNull();
    expect(getEventStyle('team').label).toBe('HomeWork');
    expect(getEventStyle('training').label).toBe('My plan');
    expect(getEventStyle('event').label).toBe('Event');
    expect(getEventStyle('other').label).toBe('Event');
  });

  it('AC-1: the filter chips read HomeWork and My plan and still filter the same items', async () => {
    await mount();
    fireEvent.press(screen.getByText('Filter'));
    // item badge + chip for each
    expect(screen.getAllByText('HomeWork')).toHaveLength(2);
    expect(screen.getAllByText('My plan')).toHaveLength(2);
    fireEvent.press(screen.getAllByText('HomeWork')[0]);
    expect(screen.queryByText('Solo dribbling')).toBeNull();
    expect(screen.getByText('Team passing')).toBeTruthy();
    fireEvent.press(screen.getAllByText('HomeWork')[0]);
    fireEvent.press(screen.getAllByText('My plan')[0]);
    expect(screen.queryByText('Team passing')).toBeNull();
    expect(screen.getByText('Solo dribbling')).toBeTruthy();
  });

  it('AC-2: empty state without filters reads No HomeWork yet / Your coach will add some soon', async () => {
    await mount([]);
    expect(screen.getByText('No HomeWork yet')).toBeTruthy();
    expect(screen.getByText('Your coach will add some soon')).toBeTruthy();
    expect(screen.queryByText('No assignments found')).toBeNull();
    expect(screen.queryByText('Your coach will assign training plans soon')).toBeNull();
  });

  it('AC-3: empty state with filters keeps its subtitle; the team filter empty line reads No HomeWork', async () => {
    await mount([]);
    fireEvent.press(screen.getByText('Filter'));
    fireEvent.press(screen.getByText('Next Week'));
    expect(screen.getByText('No HomeWork yet')).toBeTruthy();
    expect(screen.getByText('Try adjusting your filters')).toBeTruthy();
    expect(screen.getByText('No HomeWork')).toBeTruthy();
    expect(screen.queryByText('No team assignments')).toBeNull();
  });

  it('AC-4: loading reads Loading your schedule...', async () => {
    assignmentApi.getUserAssignments.mockReturnValue(new Promise(() => {}));
    render(<CalendarScreen navigation={{ navigate: jest.fn() }} />);
    await act(async () => {});
    expect(screen.getByText('Loading your schedule...')).toBeTruthy();
    expect(screen.queryByText('Loading assignments...')).toBeNull();
  });

  it("AC-4: a failure with no message reads Couldn't load your schedule and Retry still reloads", async () => {
    assignmentApi.getUserAssignments.mockRejectedValueOnce(new Error(''));
    render(<CalendarScreen navigation={{ navigate: jest.fn() }} />);
    await act(async () => {});
    expect(screen.getByText("Couldn't load your schedule")).toBeTruthy();
    expect(screen.queryByText('Failed to load assignments')).toBeNull();
    assignmentApi.getUserAssignments.mockResolvedValue([TEAM]);
    fireEvent.press(screen.getByText('Retry'));
    await act(async () => {});
    expect(screen.getByText('Team passing')).toBeTruthy();
  });

  it('AC-4: an error message from the API still shows as it did (unchanged behaviour)', async () => {
    assignmentApi.getUserAssignments.mockRejectedValueOnce(new Error('Network down'));
    render(<CalendarScreen navigation={{ navigate: jest.fn() }} />);
    await act(async () => {});
    expect(screen.getByText('Network down')).toBeTruthy();
  });

  it('AC-5: the word is spelled HomeWork everywhere it shows', async () => {
    await mount([]);
    fireEvent.press(screen.getByText('Filter'));
    const all = screen.UNSAFE_getAllByType('Text').map((t) => [].concat(t.props.children).join(''));
    all.filter((s) => /homework/i.test(s)).forEach((s) => expect(s).toMatch(/HomeWork/));
    expect(all.some((s) => /homework/i.test(s))).toBe(true);
  });

  it('AC-6: a screen reader finds the HomeWork wording on the item, never "Team Assignment"', async () => {
    await mount();
    const badge = screen.getByText('HomeWork');
    expect(badge.props.accessible).not.toBe(false);
    expect(screen.queryByText(/Team Assignment/i)).toBeNull();
    expect(screen.queryByLabelText(/Team Assignment/i)).toBeNull();
  });
});

describe('Calendar: HomeWork glyph on team items (BR-S14 AC-1 row Calendar team item)', () => {
  const glyphs = () => screen.UNSAFE_getAllByType(Glyph);

  it('AC-7: a team item shows the homework glyph in Firebox Orange instead of the people icon', async () => {
    await mount();
    expect(glyphs()).toHaveLength(1);
    expect(glyphs()[0].props.name).toBe('homework');
    expect(glyphs()[0].props.color).toBe(Colors.primary);
    expect(glyphs()[0].props.color).not.toBe(PURPLE);
    expect(glyphs()[0].props.accessibilityLabel).toBeUndefined();
    expect(screen.UNSAFE_queryAllByProps({ name: 'people' })).toHaveLength(0);
  });

  it('AC-7: the glyph is decorative, as the icon it replaced was', async () => {
    await mount();
    const svg = glyphs()[0].props;
    expect(svg.accessibilityLabel).toBeUndefined();
  });

  it('AC-8: no glyph is added to personal items or the empty state', async () => {
    await mount([PERSONAL]);
    expect(screen.UNSAFE_queryAllByType(Glyph)).toHaveLength(0);
  });

  it('AC-9: the glyph stays Firebox Orange whatever the org colour is', async () => {
    await mount();
    expect(glyphs()[0].props.color).toBe('#E46617');
  });

  it('AC-7: contrast of the real pairs (icon 3:1, badge text 4.5:1)', () => {
    // glyph: Firebox Orange on the Coal Black circle behind the item icon
    expect(contrastRatio(Colors.primary, Colors.background)).toBeGreaterThanOrEqual(3);
    // HomeWork badge text: Firebox Orange on the Coal Black badge
    expect(contrastRatio(Colors.primary, Colors.background)).toBeGreaterThanOrEqual(4.5);
    // My plan badge: Steam Grey on Coal Black
    expect(contrastRatio(Colors.textSecondary, Colors.background)).toBeGreaterThanOrEqual(4.5);
  });
});
