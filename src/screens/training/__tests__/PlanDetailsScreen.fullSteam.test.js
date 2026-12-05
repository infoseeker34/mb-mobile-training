import React from 'react';
import { StyleSheet } from 'react-native';
import { render, screen, fireEvent } from '@testing-library/react-native';
import PlanDetailsScreen from '../PlanDetailsScreen';
import planApi from '../../../services/api/planApi';
import assignmentApi from '../../../services/api/assignmentApi';
import Colors from '../../../constants/Colors';
import { FONT_FAMILY } from '../../../constants/Typography';
import Glyph from '../../../components/common/Glyph';
import { contrastRatio } from '../../../services/utils/contrast';

jest.mock('../../../services/api/planApi', () => ({ __esModule: true, default: { getProgramDetails: jest.fn() } }));
jest.mock('../../../services/api/assignmentApi', () => ({
  __esModule: true,
  default: { checkProgramAssignment: jest.fn(), createAssignment: jest.fn(), updateAssignment: jest.fn() },
}));
jest.mock('../../../contexts/AuthContext', () => ({ useAuth: () => ({ user: { userId: 'me', role: 'player' } }) }));
let mockBrand = { primary: '#E46617' };
jest.mock('../../../contexts/BrandThemeContext', () => ({ useBrandColors: () => mockBrand }));

const plan = (over = {}) => ({
  programId: 'plan-1', name: 'Shooting Fundamentals', difficulty: 'medium', sportCategory: 'basketball',
  estimatedDuration: 30, totalXp: 100,
  tasks: [{ taskId: 't1', name: 'Form Shooting', timeTarget: 10, xpPerMinute: 2, xp: 20 }],
  ...over,
});
const unassigned = { isAssigned: false, assignment: null, assignmentType: null };
const team = (teamName) => ({
  isAssigned: true, assignmentType: 'team',
  assignment: { assignmentId: 'a-2', assignedToTeam: 'team-1', assignedBy: 'coach', ...(teamName ? { teamName } : {}) },
});
const personal = (assignedBy = 'me') => ({
  isAssigned: true, assignmentType: 'personal',
  assignment: { assignmentId: 'a-1', assignedToUser: 'me', assignedBy, startDate: '2026-12-01T00:00:00.000Z' },
});

const flat = (el) => StyleSheet.flatten(el.props.style) || {};
const up = (el, key) => {
  let n = el;
  while (n && flat(n)[key] === undefined) n = n.parent;
  return n ? flat(n)[key] : undefined;
};
const navigate = jest.fn();
const mount = async (planData = plan(), assignment = unassigned) => {
  planApi.getProgramDetails.mockResolvedValue(planData);
  assignmentApi.checkProgramAssignment.mockResolvedValue(assignment);
  render(<PlanDetailsScreen route={{ params: { programId: 'plan-1' } }} navigation={{ goBack: jest.fn(), navigate }} />);
  await screen.findByText('Form Shooting');
};
const hostTexts = (n) => n.findAll((x) => x.type === 'Text');
const valueNextTo = (labelEl) => {
  let n = labelEl.parent;
  while (n && hostTexts(n).length < 2) n = n.parent;
  return [].concat(hostTexts(n).filter((t) => t !== labelEl)[0].props.children).join('');
};
const allTexts = () => screen.UNSAFE_getAllByType('Text').map((t) => [].concat(t.props.children).join(''));
const glyphs = () => screen.UNSAFE_getAllByType(Glyph).map((g) => g.props);

beforeEach(() => {
  mockBrand = { primary: '#E46617' };
  navigate.mockReset();
  jest.spyOn(console, 'log').mockImplementation(() => {});
  jest.spyOn(console, 'error').mockImplementation(() => {});
});
afterEach(() => jest.restoreAllMocks());

describe('Plan details: steam (BR-S8)', () => {
  it('AC-1: each task reads "N steam" and the total stat is labelled "STEAM"', async () => {
    await mount();
    expect(screen.getByText('20 steam')).toBeOnTheScreen();
    expect(valueNextTo(screen.getByText('STEAM'))).toBe('100');
    expect(allTexts().some((t) => /\bXP\b/.test(t))).toBe(false);
  });

  it('AC-3 / AC-T24: the total under STEAM is the same number the XP label showed (server total, and the sum fallback)', async () => {
    await mount(plan({ totalXp: 240 }));
    expect(valueNextTo(screen.getByText('STEAM'))).toBe('240');
  });

  it('AC-3 / AC-T24: with no totalXp the stat is the sum of task XP, as before', async () => {
    await mount(plan({ totalXp: undefined, tasks: [
      { taskId: 't1', name: 'Form Shooting', timeTarget: 10, xpPerMinute: 2, xp: 20 },
      { taskId: 't2', name: 'Free Throws', timeTarget: 10, xpPerMinute: 2, xp: 20 },
    ] }));
    expect(valueNextTo(screen.getByText('STEAM'))).toBe('40');
  });

  it('AC-4: 0 shows as 0 under the steam wording', async () => {
    await mount(plan({ totalXp: 0, tasks: [{ taskId: 't1', name: 'Form Shooting', timeTarget: 10, xpPerMinute: 2, xp: 0 }] }));
    expect(screen.getByText('0 steam')).toBeOnTheScreen();
    expect(valueNextTo(screen.getByText('STEAM'))).toBe('0');
  });

  it('AC-5: 1 reads "1 steam", never "1 steams"', async () => {
    await mount(plan({ tasks: [{ taskId: 't1', name: 'Form Shooting', timeTarget: 10, xpPerMinute: 2, xp: 1 }] }));
    expect(screen.getByText('1 steam')).toBeOnTheScreen();
    expect(allTexts().some((t) => /steams/i.test(t))).toBe(false);
  });

  it('AC-6: nothing a screen reader reads on this screen says XP', async () => {
    await mount();
    const labels = screen.root.findAll((n) => typeof n.props.accessibilityLabel === 'string').map((n) => n.props.accessibilityLabel);
    [...labels, ...allTexts()].forEach((t) => expect(t).not.toMatch(/\bXP\b/));
  });

  it('AC-7: the 60-minute note says steam', async () => {
    await mount(plan({ estimatedDuration: 90 }));
    expect(screen.getByText('Steam counts for the first 60 minutes of each session.')).toBeOnTheScreen();
    expect(screen.queryByText(/XP counts/)).toBeNull();
  });
});

describe('Plan details: HomeWork (BR-S11)', () => {
  it('AC-8 / AC-10 / AC-12: a coach-assigned plan reads "HomeWork · <team name>", and the screen reader reads that, not Team Assignment', async () => {
    await mount(plan(), team('Tigers'));
    const label = await screen.findByText('HomeWork · Tigers');
    expect(label).toBeOnTheScreen();
    expect(screen.queryByText(/Team Assignment/)).toBeNull();
    expect(label.props.accessibilityLabel).toBeUndefined(); // reads its own text
    expect(allTexts().filter((t) => /homework/i.test(t))).toEqual(['HomeWork · Tigers']);
  });

  it('AC-8: a team assignment without a team name reads "HomeWork" alone (no stray separator)', async () => {
    await mount(plan(), team());
    expect(await screen.findByText('HomeWork')).toBeOnTheScreen();
  });

  it('AC-9: a plan the player scheduled reads "My plan", not HomeWork', async () => {
    await mount(plan(), personal());
    expect(await screen.findByText('My plan')).toBeOnTheScreen();
    expect(allTexts().some((t) => /homework|Personal Assignment/i.test(t))).toBe(false);
  });

  it('AC-11: the schedule sheet copy stays plain and never says HomeWork', async () => {
    await mount();
    fireEvent.press(screen.getByText('Add'));
    expect(allTexts().some((t) => /homework/i.test(t))).toBe(false);
    expect(allTexts().filter((t) => /Add to Schedule/.test(t)).length).toBeGreaterThan(0);
  });

  it('AC-20: the label keeps its existing icon and no glyph was added next to it', async () => {
    await mount(plan(), team('Tigers'));
    await screen.findByText('HomeWork · Tigers');
    expect(glyphs().map((g) => g.name).sort()).toEqual(['full-ahead', 'steam', 'steam']);
  });
});

describe('Plan details: FULL STEAM AHEAD (BR-S13)', () => {
  const cases = [
    ['no assignment', () => mount(plan(), unassigned), ['Add']],
    ['personal assignment, assigner', () => mount(plan(), personal('me')), ['Update']],
    ['team assignment', () => mount(plan(), team('Tigers')), []],
  ];

  it.each(cases)('AC-13 / AC-14: %s shows FULL STEAM AHEAD in Display, secondary labels unchanged', async (_n, go, secondary) => {
    await go();
    const start = screen.getByText('FULL STEAM AHEAD');
    expect(flat(start).fontFamily).toBe(FONT_FAMILY.display);
    expect(flat(start).color).toBe(Colors.onPrimary);
    expect(up(start, 'backgroundColor')).toBe(Colors.primary);
    secondary.forEach((l) => expect(screen.getByText(l)).toBeOnTheScreen());
    expect(screen.queryByText('Start Training')).toBeNull();
    expect(screen.getAllByText('FULL STEAM AHEAD')).toHaveLength(1);
  });

  it('AC-15: tapping it starts the session exactly as Start Training did', async () => {
    await mount(plan(), team('Tigers'));
    fireEvent.press(screen.getByText('FULL STEAM AHEAD'));
    expect(navigate).toHaveBeenCalledTimes(1);
    expect(navigate).toHaveBeenCalledWith('ActiveTraining', expect.objectContaining({ assignmentId: 'a-2' }));
  });

  it('AC-15: with no assignment it starts with assignmentId null', async () => {
    await mount();
    fireEvent.press(screen.getByText('FULL STEAM AHEAD'));
    expect(navigate).toHaveBeenCalledWith('ActiveTraining', expect.objectContaining({ assignmentId: null }));
  });

  it('AC-15: the button is not disabled and has no loading state', async () => {
    await mount();
    const btn = screen.getByText('FULL STEAM AHEAD');
    let n = btn;
    while (n && n.props.onPress === undefined) n = n.parent;
    expect(n.props.accessibilityState?.disabled).toBeFalsy();
    expect(screen.queryByTestId('start-loading')).toBeNull();
  });

  it('AC-17: a screen reader reads "Full steam ahead, button"', async () => {
    await mount();
    const btn = screen.getByRole('button', { name: 'Full steam ahead' });
    expect(btn).toBeOnTheScreen();
  });


  // Web ignores adjustsFontSizeToFit and truncates, so the label must fit as laid out.
  // "FULL STEAM AHEAD" in Big Shoulders Display Black measured 125.8 px at 18 px in a browser (320 px viewport).
  it('AC-16: at 320 pt the label, glyph and gap fit one line in the narrowest button (Add + start, start is 2/3 of the row)', async () => {
    await mount();
    const label = screen.getByText('FULL STEAM AHEAD');
    let footer = label;
    while (footer && !(flat(footer).borderTopWidth === 1)) footer = footer.parent;
    let row = label;
    while (row && flat(row).gap === undefined) row = row.parent;
    const rowWidth = 320 - 2 * flat(footer).padding;
    const startWidth = ((rowWidth - flat(row).gap) * 2) / 3;
    const needed = (125.8 * flat(label).fontSize) / 18 + 20 + flat(label).marginLeft;
    expect(flat(label).fontSize).toBe(18);
    expect(startWidth).toBeGreaterThanOrEqual(needed); // 184.7 available, 153.8 needed
  });
});

describe('Plan details: glyphs (BR-S14)', () => {
  it('AC-19: the plan stat, each task and the start button use the steam and full-ahead glyphs', async () => {
    await mount();
    expect(glyphs().map((g) => g.name).sort()).toEqual(['full-ahead', 'steam', 'steam']);
    expect(screen.queryByTestId('icon-trophy-outline')).toBeNull();
  });

  it('AC-19: steam glyphs are Firebox Orange; the start glyph is Coal Black (the button text colour)', async () => {
    await mount();
    glyphs().filter((g) => g.name === 'steam').forEach((g) => expect(g.color).toBe(Colors.primary));
    expect(glyphs().find((g) => g.name === 'full-ahead').color).toBe(Colors.onPrimary);
  });

  it('AC-21: with an org colour the start glyph stays Coal Black and no glyph gets the org colour', async () => {
    mockBrand = { primary: '#3A9BDC' };
    await mount();
    glyphs().forEach((g) => expect(g.color.toLowerCase()).not.toBe('#3a9bdc'));
    expect(glyphs().find((g) => g.name === 'full-ahead').color).toBe(Colors.onPrimary);
  });

  it('AC-19: decorative, like the Ionicons they replace (no accessibility label)', async () => {
    await mount();
    glyphs().forEach((g) => expect(g.accessibilityLabel).toBeUndefined());
  });

  it('AC-19: contrast, each glyph against its real background is at least 3:1', async () => {
    await mount();
    const stat = screen.UNSAFE_getAllByType(Glyph).filter((g) => g.props.name === 'steam');
    // real backgrounds: nearest ancestor with a backgroundColor
    stat.forEach((g) => {
      const bg = up(g, 'backgroundColor');
      expect(bg).toBe(Colors.card); // Iron
      expect(contrastRatio(g.props.color, bg)).toBeGreaterThanOrEqual(3); // 4.38
    });
    const start = screen.UNSAFE_getByProps({ name: 'full-ahead' });
    expect(up(start, 'backgroundColor')).toBe(Colors.primary);
    expect(contrastRatio(Colors.onPrimary, Colors.primary)).toBeGreaterThanOrEqual(3); // 6.03
  });

  it('AC-19: contrast, the start glyph on the lowest-contrast org fill the guard lets through is still at least 3:1', async () => {
    // The org-colour guard keeps a colour only at >= 3:1 against Coal Black, which is the glyph colour.
    const WORST_FILL = '#2559ad'; // 3.02:1 against Coal Black
    mockBrand = { primary: WORST_FILL };
    await mount();
    const start = screen.UNSAFE_getByProps({ name: 'full-ahead' });
    expect(up(start, 'backgroundColor')).toBe(WORST_FILL);
    expect(contrastRatio(start.props.color, WORST_FILL)).toBeGreaterThanOrEqual(3);
  });
});
