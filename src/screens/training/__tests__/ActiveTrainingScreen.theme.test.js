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
  apiClient.post.mockImplementation((url) => Promise.resolve(START));
  planApi.getProgramDetails.mockReset();
});
afterEach(() => { jest.useRealTimers(); jest.restoreAllMocks(); });

describe('ActiveTrainingScreen theme: task in progress', () => {
  it('AC-1: Iron timer and instructions cards, Steam Grey secondary text, no light colours', async () => {
    await mount(planOf([task()]));
    expect(up(screen.getByText('Target'), 'backgroundColor')).toBe(Colors.card);
    expect(up(screen.getByText('Keep your elbow in.'), 'backgroundColor')).toBe(Colors.card);
    expect(style('Close-range form work').color).toBe(Colors.textSecondary);
    const json = JSON.stringify(screen.toJSON()).toLowerCase();
    ['#fef3c7', '#92400e', '#fff', '#ffffff', '#000', '#000000', 'white', 'black'].forEach((c) =>
      expect(json).not.toContain(`"${c}"`));
  });

  it('AC-1: the coach note is an Iron card with Steam White text (no light amber)', async () => {
    await mount(planOf([task()]));
    expect(up(screen.getByText('Elbow in, follow through'), 'backgroundColor')).toBe(Colors.card);
    expect(style('Elbow in, follow through').color).toBe(Colors.text);
  });

  it('AC-3: the progress fill is Firebox Orange on a Smoke track', async () => {
    await mount(planOf([task(), task({ planTaskId: 'pt2', taskId: 't2' })]));
    const fills = screen.root.findAll((n) => typeof n.type === 'string' && flat(n).height === '100%');
    expect(fills).toHaveLength(1);
    expect(flat(fills[0]).backgroundColor).toBe(Colors.primary);
    const track = screen.root.findAll((n) => typeof n.type === 'string' && flat(n).height === 4 && flat(n).overflow === 'hidden');
    expect(track).toHaveLength(1);
    expect(flat(track[0]).backgroundColor).toBe(Colors.border);
  });

  it('AC-3/OQ-1: with an org colour the progress fill stays Firebox Orange (org colour is for buttons only)', async () => {
    mockBrand = { primary: '#7B2FBE' };
    await mount(planOf([task(), task({ planTaskId: 'pt2', taskId: 't2' })]));
    const fills = screen.root.findAll((n) => typeof n.type === 'string' && flat(n).height === '100%');
    expect(fills).toHaveLength(1);
    expect(flat(fills[0]).backgroundColor).toBe(Colors.primary);
    expect(up(screen.getByText('Finish'), 'backgroundColor')).toBe('#7B2FBE');
  });

  it('AC-3: Skip is a secondary style; Finish is the only orange button, with Coal Black text and icon', async () => {
    await mount(planOf([task()]));
    expect(up(screen.getByText('Skip'), 'backgroundColor')).toBe(Colors.card);
    expect(up(screen.getByText('Skip'), 'borderColor')).toBe(Colors.border);
    expect(style('Skip').color).toBe(Colors.text);
    expect(up(screen.getByText('Finish'), 'backgroundColor')).toBe(Colors.primary);
    expect(style('Finish').color).toBe(Colors.onPrimary);
    expect(iconColor('checkmark-circle')).toBe(Colors.onPrimary);
    const orange = screen.UNSAFE_getAllByType(TouchableOpacity).filter((b) => flat(b).backgroundColor === Colors.primary);
    expect(orange).toHaveLength(1);
  });

  it('AC-7: Finish takes the guarded org accent, with Coal Black text', async () => {
    mockBrand = { primary: '#3A9BDC' };
    await mount(planOf([task()]));
    expect(up(screen.getByText('Finish'), 'backgroundColor')).toBe('#3A9BDC');
    expect(style('Finish').color).toBe(Colors.onPrimary);
  });

  it('AC-8: Display for the timer, Label for labels, buttons and badges, Body for sentences', async () => {
    await mount(planOf([task()]));
    expect(style('10 min').fontFamily).toBe(FONT_FAMILY.display);
    ['Form Shooting', 'Target', 'Skip', 'Finish', 'Task 1/1', '🎮 Play on Magic Board: Target Practice'].forEach((t) =>
      expect(style(t).fontFamily).toBe(FONT_FAMILY.label));
    ['Close-range form work', 'Keep your elbow in.', 'Elbow in, follow through'].forEach((t) =>
      expect(style(t).fontFamily).toBe(FONT_FAMILY.body));
    const weights = screen.root.findAll((n) => typeof n.type === 'string' && flat(n).fontWeight !== undefined);
    expect(weights).toHaveLength(0);
  });

  it('AC-6: small orange text sits on Coal Black; every text/background pair meets AA', async () => {
    await mount(planOf([task()]));
    [
      ['Finish', Colors.onPrimary, Colors.primary],
      ['Skip', Colors.text, Colors.card],
      ['🎮 Play on Magic Board: Target Practice', Colors.primary, Colors.background],
      ['Elbow in, follow through', Colors.text, Colors.card],
      ['Keep your elbow in.', Colors.text, Colors.card],
      ['Target', Colors.textSecondary, Colors.card],
      ['Close-range form work', Colors.textSecondary, Colors.background],
    ].forEach(([text, fg, bg]) => {
      const node = screen.getByText(text);
      expect(flat(node).color).toBe(fg);
      expect(up(node, 'backgroundColor')).toBe(bg);
      expect(contrastRatio(fg, bg)).toBeGreaterThanOrEqual(4.5);
    });
    // Orange on Iron is only allowed for large text (>= 24 px).
    screen.root.findAll((n) => n.type === 'Text' && flat(n).color === Colors.primary && up(n, 'backgroundColor') === Colors.card)
      .forEach((n) => expect(flat(n).fontSize).toBeGreaterThanOrEqual(24));
  });

  it('AC-10: the running timer is Display orange', async () => {
    await mount(planOf([task()]));
    fireEvent.press(screen.getByText('icon:play'));
    expect(style('10:00').color).toBe(Colors.primary);
    expect(style('10:00').fontFamily).toBe(FONT_FAMILY.display);
  });
});

describe('ActiveTrainingScreen theme: summary', () => {
  it('AC-4: earned XP is Display Firebox Orange, tasks completed is Steam White, steam glyph is orange', async () => {
    await mount(planOf([task()]));
    await toSummary();
    const xp = statCard('STEAM EARNED').getByText(/^\+\d+$/);
    expect(flat(xp).color).toBe(Colors.primary);
    expect(flat(xp).fontFamily).toBe(FONT_FAMILY.display);
    const done = statCard('Tasks Completed').getByText('1');
    expect(flat(done).color).toBe(Colors.text);
    expect(flat(done).fontFamily).toBe(FONT_FAMILY.display);
    expect(screen.UNSAFE_getByType(Glyph).props).toMatchObject({ name: 'steam', color: Colors.primary });
  });

  it('AC-8/AC-9: stat labels are Label, the title is Display, Done is the orange primary button', async () => {
    await mount(planOf([task()]));
    await toSummary();
    expect(style('Tasks Completed').fontFamily).toBe(FONT_FAMILY.label);
    expect(style('STEAM EARNED').fontFamily).toBe(FONT_FAMILY.label);
    expect(style('Session done.').fontFamily).toBe(FONT_FAMILY.display);
    expect(style('Plan').fontFamily).toBe(FONT_FAMILY.body);
    expect(up(screen.getByText('Done'), 'backgroundColor')).toBe(Colors.primary);
    expect(style('Done').color).toBe(Colors.onPrimary);
    expect(up(statCard('STEAM EARNED').getByText(/^\+\d+$/), 'backgroundColor')).toBe(Colors.card);
  });

  it('AC-1/AC-6: the skipped notice is an Iron card with Steam White text, no light amber', async () => {
    await mount(planOf([task({ coachNotes: undefined }), task({ planTaskId: 'pt2', taskId: 't2', coachNotes: undefined })]));
    fireEvent.press(screen.getByText('icon:play'));
    tick(30);
    fireEvent.press(screen.getByText('Finish'));
    tick(1); // past the double-tap guard (IT P5.4)
    fireEvent.press(screen.getByText('Skip'));
    await act(async () => { jest.advanceTimersByTime(2000); });
    const note = screen.getByText('1 task skipped');
    expect(up(note, 'backgroundColor')).toBe(Colors.card);
    expect(flat(note).color).toBe(Colors.text);
    expect(flat(note).fontFamily).toBe(FONT_FAMILY.body);
  });

  it('AC-10: a 4-digit XP number stays on one line without a truncating ellipsis', async () => {
    await mount(planOf([task()]));
    await toSummary();
    const xp = statCard('STEAM EARNED').getByText(/^\+\d+$/);
    expect(xp.props.numberOfLines).toBe(1);
    expect(xp.props.adjustsFontSizeToFit).toBe(true);
    expect(xp.props.ellipsizeMode).not.toBe('tail');
  });
});

describe('ActiveTrainingScreen 320 pt width', () => {
  // Web ignores adjustsFontSizeToFit and numberOfLines truncates, so the number must fit as laid out.
  // "+9999" in Big Shoulders Display Black measures 91.2 px at 36 px (measured in a browser; "9999" was 71.9 px before the "+").
  it('AC-10: at 320 pt a 4-digit XP number at its font size fits inside its stat card', async () => {
    await mount(planOf([task()]));
    await toSummary();
    const num = statCard('STEAM EARNED').getByText(/^\+\d+$/);
    let cardEl = num;
    while (cardEl && flat(cardEl).padding === undefined && flat(cardEl).paddingHorizontal === undefined) cardEl = cardEl.parent;
    const padX = flat(cardEl).paddingHorizontal ?? flat(cardEl).padding;
    const gap = up(num, 'gap');
    let row = num;
    while (row && flat(row).gap === undefined) row = row.parent;
    const rowPadX = flat(row).paddingHorizontal;
    const cardWidth = (320 - 2 * rowPadX - gap) / 2;
    const content = cardWidth - 2 * padX;
    const needed = 91.2 * (flat(num).fontSize / 36);
    expect(content).toBeGreaterThanOrEqual(needed);
  });
});

describe('ActiveTrainingScreen theme: load error', () => {
  it('AC-5: Redline icon, Steam White text, orange Retry with Coal Black Label text', async () => {
    planApi.getProgramDetails.mockRejectedValue(new Error('boom'));
    await mount(undefined, { planId: 'plan-1' });
    const retry = await screen.findByText('Retry');
    expect(up(retry, 'backgroundColor')).toBe(Colors.primary);
    expect(flat(retry).color).toBe(Colors.onPrimary);
    expect(flat(retry).fontFamily).toBe(FONT_FAMILY.label);
    expect(iconColor('alert-circle')).toBe(Colors.error);
    const msg = screen.root.findAll((n) => n.type === 'Text' && flat(n).textAlign === 'center')[0];
    expect(flat(msg).color).toBe(Colors.text);
    expect(flat(msg).fontFamily).toBe(FONT_FAMILY.body);
  });
});

describe('ActiveTrainingScreen structure (AC-T12)', () => {
  it('AC-T12: the same Text nodes and buttons render as before the reskin', async () => {
    await mount(planOf([task()]));
    const active = { texts: screen.UNSAFE_getAllByType(Text).length, buttons: screen.UNSAFE_getAllByType(TouchableOpacity).length };
    expect(active).toEqual({ texts: BASE.active.texts, buttons: BASE.active.buttons });
  });
  it('AC-T12: the summary keeps its Text nodes and buttons', async () => {
    await mount(planOf([task()]));
    await toSummary();
    expect({ texts: screen.UNSAFE_getAllByType(Text).length, buttons: screen.UNSAFE_getAllByType(TouchableOpacity).length })
      .toEqual(BASE.summary);
  });
});
const BASE = { active: { texts: 15, buttons: 3 }, summary: { texts: 7, buttons: 1 } /* 8 before P4.5: the trophy Ionicon mock rendered as Text, now an SVG glyph */ };
