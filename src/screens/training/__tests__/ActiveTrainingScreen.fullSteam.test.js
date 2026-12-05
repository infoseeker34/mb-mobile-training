import React from 'react';
import { StyleSheet, Text, TouchableOpacity } from 'react-native';
import { render, screen, fireEvent, act, within } from '@testing-library/react-native';
import ActiveTrainingScreen from '../ActiveTrainingScreen';
import apiClient from '../../../services/api/apiClient';
import planApi from '../../../services/api/planApi';
import Colors from '../../../constants/Colors';
import Glyph from '../../../components/common/Glyph';
import { FONT_FAMILY } from '../../../constants/Typography';
import { contrastRatio } from '../../../services/utils/contrast';

jest.mock('../../../services/api/apiClient', () => ({ __esModule: true, default: { post: jest.fn() } }));
jest.mock('../../../services/api/planApi', () => ({ __esModule: true, default: { getProgramDetails: jest.fn() } }));
let mockBrand = { primary: '#E46617' };
jest.mock('../../../contexts/BrandThemeContext', () => ({ useBrandColors: () => mockBrand }));
jest.mock('@expo/vector-icons', () => {
  const { Text } = require('react-native');
  return { Ionicons: ({ name, color }) => <Text testID={`icon-${name}`} accessibilityHint={color}>{`icon:${name}`}</Text> };
});

const START = { data: { status: 'success', data: { session: { sessionId: 's1' } } } };
const task = (over = {}) => ({
  taskId: 't1', planTaskId: 'pt1', name: 'Form Shooting', description: 'Close-range form work',
  timeTarget: 10, xpPerMinute: 8, primaryVideoUrl: null, instructions: 'Keep your elbow in.',
  coachNotes: 'Elbow in, follow through', game: { name: 'Target Practice' }, ...over,
});
const planOf = (tasks) => ({ programId: 'plan-1', name: 'Plan', difficulty: 'medium', tasks });

const flat = (el) => StyleSheet.flatten(el.props.style) || {};
const up = (el, key) => {
  let n = el;
  while (n && flat(n)[key] === undefined) n = n.parent;
  return n ? flat(n)[key] : undefined;
};
const style = (text) => flat(screen.getByText(text));
const iconColor = (name) => screen.getAllByTestId(`icon-${name}`)[0].props.accessibilityHint;

const mount = async (planData, extra = {}) => {
  const view = render(<ActiveTrainingScreen route={{ params: { planData, ...extra } }} navigation={{ goBack: jest.fn() }} />);
  await act(async () => {});
  return view;
};
const tick = (s) => { for (let i = 0; i < s; i++) act(() => { jest.advanceTimersByTime(1000); }); };
const toSummary = async () => {
  fireEvent.press(screen.getByText('icon:play'));
  tick(30);
  fireEvent.press(screen.getByText('Finish'));
  await act(async () => { jest.advanceTimersByTime(2000); });
};
const statCard = (label) => within(screen.getByText(label).parent.parent);

beforeEach(() => {
  mockBrand = { primary: '#E46617' };
  jest.useFakeTimers();
  jest.spyOn(console, 'log').mockImplementation(() => {});
  jest.spyOn(console, 'error').mockImplementation(() => {});
  apiClient.post.mockReset();
  apiClient.post.mockImplementation(() => Promise.resolve(START));
  planApi.getProgramDetails.mockReset();
});
afterEach(() => { jest.useRealTimers(); jest.restoreAllMocks(); });

const withXp = (n) => ({ data: { status: 'success', data: { session: { sessionId: 's1', totalXP: n }, xpCalculation: { totalXP: n } } } });
const summaryWith = async (xp) => {
  apiClient.post.mockImplementation((url) => Promise.resolve(url.endsWith('/complete') && xp !== undefined ? withXp(xp) : START));
  await mount(planOf([task()]));
  await toSummary();
};
const allTexts = () => screen.UNSAFE_getAllByType(Text).map((t) => [].concat(t.props.children).join(''));

describe('Session complete: steam (BR-S8, BR-S15)', () => {
  it('AC-2: the earned number reads "+N" in Display type, labelled "STEAM EARNED"', async () => {
    await summaryWith(40);
    const card = statCard('STEAM EARNED');
    const num = card.getByText('+40');
    expect(flat(num).fontFamily).toBe(FONT_FAMILY.display);
    expect(card.getByText('STEAM EARNED')).toBeOnTheScreen();
    expect(screen.queryByText('XP Earned')).toBeNull();
  });

  it('AC-3 / AC-T24: the number is the server total, the same one the XP label showed', async () => {
    await summaryWith(528);
    expect(statCard('STEAM EARNED').getByText('+528')).toBeOnTheScreen();
  });

  it('AC-3 / AC-T24: without a server total it is the same local estimate as before (2 min x 10 + 10% bonus = 22)', async () => {
    await mount(planOf([task({ timeTarget: 2, xpPerMinute: 10 })]));
    fireEvent.press(screen.getByText('icon:play'));
    tick(120);
    await act(async () => { jest.advanceTimersByTime(2000); });
    expect(statCard('STEAM EARNED').getByText('+22')).toBeOnTheScreen();
  });

  it('AC-4: 0 shows as +0 exactly where 0 showed, with the steam wording', async () => {
    await summaryWith(0);
    expect(statCard('STEAM EARNED').getByText('+0')).toBeOnTheScreen();
  });

  it('AC-6: a screen reader on the stat reads the number and "STEAM EARNED", never XP', async () => {
    await summaryWith(40);
    const labels = screen.root.findAll((n) => typeof n.props.accessibilityLabel === 'string').map((n) => n.props.accessibilityLabel);
    [...labels, ...allTexts()].forEach((t) => expect(t).not.toMatch(/\bXP\b/));
    const card = statCard('STEAM EARNED');
    expect(card.getByText('+40')).toBeOnTheScreen();
  });

  it('AC-22: the title reads "Session done." with no emoji; the plan name and header stay', async () => {
    await summaryWith(40);
    expect(screen.getByText('Session done.')).toBeOnTheScreen();
    expect(screen.queryByText(/Workout Complete/)).toBeNull();
    expect(screen.getByText('Plan')).toBeOnTheScreen();
    expect(allTexts().some((t) => /🎉/.test(t))).toBe(false);
  });

  it('AC-23: the summary has the same number of Text nodes and buttons as before (title, plan, 2 stats x2, Done)', async () => {
    await summaryWith(40);
    const texts = allTexts().filter((t) => !t.startsWith('icon:'));
    expect(texts).toEqual(['Session done.', 'Plan', '1', 'Tasks Completed', '+40', 'STEAM EARNED', 'Done']);
    expect(screen.UNSAFE_getAllByType(TouchableOpacity)).toHaveLength(1);
  });
});

describe('Session complete: glyph (BR-S14)', () => {
  it('AC-19: the trophy became the steam glyph, Firebox Orange, size 80, decorative', async () => {
    await summaryWith(40);
    expect(screen.queryByTestId('icon-trophy')).toBeNull();
    const g = screen.UNSAFE_getByType(Glyph);
    expect(g.props).toMatchObject({ name: 'steam', size: 80, color: Colors.primary });
    expect(g.props.accessibilityLabel).toBeUndefined();
  });

  it('AC-19: contrast, orange steam on its real background (Coal Black) is at least 3:1', async () => {
    await summaryWith(40);
    const g = screen.UNSAFE_getByType(Glyph);
    const bg = up(g, 'backgroundColor') ?? Colors.background;
    expect(bg).toBe(Colors.background);
    expect(contrastRatio(g.props.color, bg)).toBeGreaterThanOrEqual(3); // 6.03
  });

  it('AC-21: an org colour does not change the glyph; the orange stays the brand orange', async () => {
    mockBrand = { primary: '#3A9BDC' };
    await summaryWith(40);
    expect(screen.UNSAFE_getByType(Glyph).props.color).toBe(Colors.primary);
  });
});

describe('Session: leftover strings (BR-S8 AC-12)', () => {
  it('AC-7: the timer hint says steam', async () => {
    await mount(planOf([task()]));
    expect(screen.getByText('Start the timer to earn steam for this task.')).toBeOnTheScreen();
    expect(screen.queryByText(/earn XP/)).toBeNull();
  });
  it('AC-7: the plain "Training Session" fallback name stays plain', async () => {
    await mount({ ...planOf([task()]), name: undefined });
    await toSummary();
    expect(screen.getByText('Training Session')).toBeOnTheScreen();
  });
});
