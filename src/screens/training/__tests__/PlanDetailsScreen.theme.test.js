import React from 'react';
import { StyleSheet, Text, TouchableOpacity } from 'react-native';
import { render, screen } from '@testing-library/react-native';
import PlanDetailsScreen from '../PlanDetailsScreen';
import planApi from '../../../services/api/planApi';
import assignmentApi from '../../../services/api/assignmentApi';
import Colors from '../../../constants/Colors';
import { FONT_FAMILY } from '../../../constants/Typography';
import { contrastRatio } from '../../../services/utils/contrast';

jest.mock('../../../services/api/planApi', () => ({ __esModule: true, default: { getProgramDetails: jest.fn() } }));
jest.mock('../../../services/api/assignmentApi', () => ({
  __esModule: true,
  default: { checkProgramAssignment: jest.fn(), createAssignment: jest.fn(), updateAssignment: jest.fn() },
}));
jest.mock('../../../contexts/AuthContext', () => ({ useAuth: () => ({ user: { userId: 'me', role: 'player' } }) }));
let mockBrand = { primary: '#E46617' };
jest.mock('../../../contexts/BrandThemeContext', () => ({ useBrandColors: () => mockBrand }));
jest.mock('@expo/vector-icons', () => {
  const { Text } = require('react-native');
  return { Ionicons: ({ name, color }) => <Text testID={`icon-${name}`} accessibilityHint={color}>{`icon:${name}`}</Text> };
});

const plan = {
  programId: 'plan-1', name: 'Shooting Fundamentals', description: 'Build a reliable jump shot.',
  difficulty: 'hard', sportCategory: 'basketball', estimatedDuration: 30, totalXp: 9999,
  tasks: [{ taskId: 't1', name: 'Form Shooting', description: 'Close-range', timeTarget: 10, xpPerMinute: 8,
    primaryVideoUrl: 'https://example.com/a.mp4', instructions: 'Keep your elbow in.', game: { name: 'Target Practice' } }],
};
// 33 before P4.5; the 3 Ionicon mocks that render as Text (task and plan trophy, start play) became SVG glyphs.
const BASELINE_TEXTS = 30;
const BASELINE_BUTTONS = 5;
const unassigned = { isAssigned: false, assignment: null, assignmentType: null };

const flat = (el) => StyleSheet.flatten(el.props.style) || {};
const up = (el, key) => {
  let n = el;
  while (n && flat(n)[key] === undefined) n = n.parent;
  return n ? flat(n)[key] : undefined;
};
const style = (text) => flat(screen.getByText(text));
const iconColor = (name) => screen.getAllByTestId(`icon-${name}`)[0].props.accessibilityHint;

const mount = async () => {
  planApi.getProgramDetails.mockResolvedValue(plan);
  assignmentApi.checkProgramAssignment.mockResolvedValue(unassigned);
  render(<PlanDetailsScreen route={{ params: { programId: 'plan-1' } }} navigation={{ goBack: jest.fn(), navigate: jest.fn() }} />);
  await screen.findByText('Form Shooting');
};

beforeEach(() => {
  mockBrand = { primary: '#E46617' };
  jest.spyOn(console, 'log').mockImplementation(() => {});
  jest.spyOn(console, 'error').mockImplementation(() => {});
});
afterEach(() => jest.restoreAllMocks());

describe('PlanDetailsScreen theme', () => {
  it('AC-1: Coal Black page and header, Iron cards, Steam White / Grey text, Smoke borders', async () => {
    await mount();
    const headerTitle = screen.getAllByText('Shooting Fundamentals')[0];
    expect(up(headerTitle, 'backgroundColor')).toBe(Colors.background);
    expect(up(headerTitle, 'borderBottomColor')).toBe(Colors.border);
    const planName = screen.getAllByText('Shooting Fundamentals')[1];
    expect(flat(planName).color).toBe(Colors.text);
    expect(up(planName, 'backgroundColor')).toBe(Colors.card);
    expect(up(screen.getByText('Form Shooting'), 'backgroundColor')).toBe(Colors.card);
    expect(style('Build a reliable jump shot.').color).toBe(Colors.textSecondary);
    expect(style('Close-range').color).toBe(Colors.textSecondary);
  });

  it('AC-1: no hard-coded white or black remains in the rendered styles', async () => {
    await mount();
    const bad = ['#fff', '#ffffff', '#000', '#000000', 'white', 'black'];
    const seen = JSON.stringify(screen.toJSON()).toLowerCase();
    bad.forEach((c) => expect(seen).not.toContain(`"${c}"`));
  });

  it('AC-2: Start is the only orange button; secondary actions are Iron with a Smoke outline', async () => {
    await mount();
    const start = screen.getByText('FULL STEAM AHEAD');
    expect(up(start, 'backgroundColor')).toBe(Colors.primary);
    expect(flat(start).color).toBe(Colors.onPrimary);
    const add = screen.getByText('Add');
    expect(up(add, 'backgroundColor')).toBe(Colors.card);
    expect(up(add, 'borderColor')).toBe(Colors.border);
    expect(flat(add).color).toBe(Colors.text);
    const demo = screen.getByText('Watch Demo');
    expect(up(demo, 'backgroundColor')).not.toBe(Colors.primary);
    expect(flat(demo).color).toBe(Colors.text);
    const orangeButtons = screen.UNSAFE_getAllByType(TouchableOpacity).filter((b) => flat(b).backgroundColor === Colors.primary);
    expect(orangeButtons).toHaveLength(1);
  });

  it('AC-7: the Start button takes the guarded org accent, with Coal Black text', async () => {
    mockBrand = { primary: '#3A9BDC' };
    await mount();
    expect(up(screen.getByText('FULL STEAM AHEAD'), 'backgroundColor')).toBe('#3A9BDC');
    expect(flat(screen.getByText('FULL STEAM AHEAD')).color).toBe(Colors.onPrimary);
  });

  it('AC-8/AC-9: Display for the title and stat numbers, Label for stat labels, buttons and badges, Body for sentences', async () => {
    await mount();
    expect(flat(screen.getAllByText('Shooting Fundamentals')[1]).fontFamily).toBe(FONT_FAMILY.display);
    expect(flat(screen.getAllByText('Shooting Fundamentals')[0]).fontFamily).toBe(FONT_FAMILY.display);
    ['30', '1', '9999'].forEach((n) => expect(flat(screen.getAllByText(n)[0]).fontFamily).toBe(FONT_FAMILY.display));
    ['minutes', 'tasks', 'STEAM'].forEach((l) => expect(style(l).fontFamily).toBe(FONT_FAMILY.label));
    expect(style('FULL STEAM AHEAD').fontFamily).toBe(FONT_FAMILY.display);
    expect(style('Add').fontFamily).toBe(FONT_FAMILY.label);
    expect(style('hard').fontFamily).toBe(FONT_FAMILY.label);
    expect(style('Training Tasks').fontFamily).toBe(FONT_FAMILY.label);
    expect(style('Build a reliable jump shot.').fontFamily).toBe(FONT_FAMILY.body);
    expect(style('Close-range').fontFamily).toBe(FONT_FAMILY.body);
  });

  it('AC-8: no style on this screen sets fontWeight (a weight with a custom family can fall back on Android)', async () => {
    await mount();
    const weights = screen.root.findAll((n) => typeof n.type === 'string' && flat(n).fontWeight !== undefined);
    expect(weights).toHaveLength(0);
  });

  it('AC-10: a 4-digit stat number sits on one line without a truncating ellipsis', async () => {
    await mount();
    const xp = screen.getByText('9999');
    expect(xp.props.numberOfLines).toBe(1);
    expect(xp.props.adjustsFontSizeToFit).toBe(true);
    expect(xp.props.ellipsizeMode).not.toBe('tail');
  });

  it('AC-1 (D-05b): the difficulty badge is neutral on Coal Black for every level; the label tells them apart', async () => {
    for (const level of ['beginner', 'medium', 'hard', 'elite', 'other']) {
      planApi.getProgramDetails.mockResolvedValue({ ...plan, difficulty: level });
      assignmentApi.checkProgramAssignment.mockResolvedValue(unassigned);
      const { unmount } = render(<PlanDetailsScreen route={{ params: { programId: 'plan-1' } }} navigation={{ goBack: jest.fn(), navigate: jest.fn() }} />);
      await screen.findByText('Form Shooting');
      const badge = screen.getByText(level);
      expect(flat(badge).color).toBe(Colors.textSecondary);
      expect(up(badge, 'backgroundColor')).toBe(Colors.background);
      unmount();
    }
  });

  it('AC-6: small orange or red text sits on Coal Black, never on Iron, and every pair meets AA', async () => {
    await mount();
    const pairs = [
      ['FULL STEAM AHEAD', Colors.onPrimary, Colors.primary],
      ['Add', Colors.text, Colors.card],
      ['hard', Colors.textSecondary, Colors.background],
      ['basketball', Colors.primary, Colors.background],
      ['Watch Demo', Colors.text, Colors.background],
      ['🎮 Play on Magic Board: Target Practice', Colors.primary, Colors.background],
    ];
    pairs.forEach(([text, fg, bg]) => {
      const node = screen.getByText(text);
      expect(flat(node).color).toBe(fg);
      expect(up(node, 'backgroundColor')).toBe(bg);
      expect(contrastRatio(fg, bg)).toBeGreaterThanOrEqual(4.5);
    });
  });

  it('AC-5: the load error shows a Redline icon, Steam White text and the orange Retry button', async () => {
    planApi.getProgramDetails.mockRejectedValue(new Error('boom'));
    assignmentApi.checkProgramAssignment.mockResolvedValue(unassigned);
    render(<PlanDetailsScreen route={{ params: { programId: 'plan-1' } }} navigation={{ goBack: jest.fn(), navigate: jest.fn() }} />);
    const retry = await screen.findByText('Retry');
    expect(up(retry, 'backgroundColor')).toBe(Colors.primary);
    expect(flat(retry).color).toBe(Colors.onPrimary);
    expect(flat(retry).fontFamily).toBe(FONT_FAMILY.label);
    expect(iconColor('alert-circle')).toBe(Colors.error);
    const msg = screen.getAllByText(/./).find((n) => flat(n).textAlign === 'center');
    expect(flat(msg).color).toBe(Colors.text);
  });
});

describe('PlanDetailsScreen structure (AC-T12)', () => {
  it('AC-T12: the same Text nodes and buttons render as before the reskin', async () => {
    await mount();
    expect({
      texts: screen.UNSAFE_getAllByType(Text).length,
      buttons: screen.UNSAFE_getAllByType(TouchableOpacity).length,
    }).toEqual({ texts: BASELINE_TEXTS, buttons: BASELINE_BUTTONS });
  });
});
