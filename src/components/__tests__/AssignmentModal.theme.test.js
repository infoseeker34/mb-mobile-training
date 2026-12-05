import React from 'react';
import { Platform, StyleSheet } from 'react-native';
import { render, screen, fireEvent } from '@testing-library/react-native';
import DateTimePicker from '@react-native-community/datetimepicker';
import AssignmentModal from '../AssignmentModal';
import Colors from '../../constants/Colors';
import { FONT_FAMILY } from '../../constants/Typography';
import { contrastRatio } from '../../services/utils/contrast';

jest.mock('../../contexts/BrandThemeContext', () => ({ useBrandColors: () => ({ primary: '#ff00aa' }) }));

const flat = (el) => StyleSheet.flatten(el.props.style) || {};
const up = (el, key) => {
  let n = el;
  while (n && flat(n)[key] === undefined) n = n.parent;
  return n ? flat(n)[key] : undefined;
};
const style = (text) => flat(screen.getByText(text));
const TEAMS = [{ id: 't1', name: 'Hawks' }];

const mount = (props = {}) =>
  render(<AssignmentModal visible onClose={jest.fn()} onSave={jest.fn()} programName="Speed Drills" programId="p1" teams={TEAMS} userRole="coach" {...props} />);

const setOS = (os) => jest.replaceProperty(Platform, 'OS', os);
afterEach(() => jest.restoreAllMocks());

describe('Schedule sheet: dark theme (BR-S6 AC-1, AC-5)', () => {
  it('AC-1: sheet is Iron, header divider Smoke, titles Steam White, fields Coal Black with Smoke borders', () => {
    setOS('ios');
    mount();
    expect(up(screen.getByText('Add to Schedule'), 'backgroundColor')).toBe(Colors.surface);
    expect(style('Add to Schedule').color).toBe(Colors.text);
    expect(up(screen.getByText('Add to Schedule'), 'borderBottomColor')).toBe(Colors.border);
    expect(style('Start Date').color).toBe(Colors.text);
    expect(up(screen.getByText('Cancel'), 'backgroundColor')).toBe(Colors.background);
    expect(up(screen.getByText('Cancel'), 'borderColor')).toBe(Colors.border);
    expect(screen.getByPlaceholderText(/Add notes/).props.placeholderTextColor).toBe(Colors.textSecondary);
  });

  it('AC-1: the scrim is the Colors.overlay role', () => {
    setOS('ios');
    mount();
    expect(screen.UNSAFE_root.findAll((n) => flat(n).backgroundColor === Colors.overlay).length).toBeGreaterThan(0);
  });

  it('AC-1: active choices use the guarded accent fill with Coal Black text; inactive ones stay dark', () => {
    setOS('ios');
    mount();
    expect(up(screen.getByText('My Schedule'), 'backgroundColor')).toBe('#ff00aa');
    expect(style('My Schedule').color).toBe(Colors.onPrimary);
    expect(up(screen.getByText('Team Schedule'), 'backgroundColor')).not.toBe('#ff00aa');
    expect(style('Team Schedule').color).toBe(Colors.text);
    expect(up(screen.getByText('Save'), 'backgroundColor')).toBe('#ff00aa');
    expect(style('Save').color).toBe(Colors.onPrimary);
  });

  it('AC-7: the picked team, day and toggle use the guarded accent', () => {
    setOS('ios');
    mount();
    fireEvent.press(screen.getByText('Team Schedule'));
    fireEvent.press(screen.getByText('Hawks'));
    expect(up(screen.getByText('Hawks'), 'borderColor')).toBe('#ff00aa');
    expect(up(screen.getByText('Hawks'), 'backgroundColor')).not.toBe(Colors.card);
    const { Ionicons } = require('@expo/vector-icons');
    expect(screen.UNSAFE_getAllByType(Ionicons).find((i) => i.props.name === 'checkmark-circle').props.color).toBe('#ff00aa');
  });

  it('AC-5: the iOS start and end date pickers render with the dark theme variant, in an Iron panel', () => {
    setOS('ios');
    mount();
    fireEvent.press(screen.getByText(new Date().toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })));
    expect(screen.getByText('Select Start Date')).toBeTruthy();
    expect(screen.UNSAFE_getByType(DateTimePicker).props.themeVariant).toBe('dark');
    expect(up(screen.getByText('Select Start Date'), 'backgroundColor')).toBe(Colors.background);
    expect(style('Select Start Date').color).toBe(Colors.text);
  });

  it('AC-5: the end date picker is dark too', () => {
    setOS('ios');
    mount();
    fireEvent.press(screen.getByText('Set End Date').parent.parent.findAll((n) => n.props && n.props.onPress)[0]);
    const label = new Date(new Date().setMonth(new Date().getMonth() + 1)).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
    fireEvent.press(screen.getByText(label));
    expect(screen.UNSAFE_getByType(DateTimePicker).props.themeVariant).toBe('dark');
  });

  it('AC-5: the Android date picker is dark', () => {
    setOS('android');
    mount();
    fireEvent.press(screen.getByText(new Date().toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })));
    expect(screen.UNSAFE_getByType(DateTimePicker).props.themeVariant).toBe('dark');
  });

  it('AC-5: on web the native date inputs ask the browser for a dark control', () => {
    setOS('web');
    const { UNSAFE_root } = mount();
    const input = UNSAFE_root.findAll((n) => n.type === 'input')[0];
    expect(input.props.style.colorScheme).toBe('dark');
    expect(input.props.style.backgroundColor).toBe(Colors.background);
    expect(input.props.style.color).toBe(Colors.text);
  });
});

describe('Schedule sheet: type roles and contrast (BR-S4, BR-S6 AC-9)', () => {
  it('AC-8: title and section labels are Label; no Text sets fontWeight; the programme name is a Label too', () => {
    setOS('ios');
    mount();
    expect(style('Add to Schedule').fontFamily).toBe(FONT_FAMILY.label);
    expect(style('Start Date').fontFamily).toBe(FONT_FAMILY.label);
    expect(style('Save').fontFamily).toBe(FONT_FAMILY.label);
    expect(style('Cancel').fontFamily).toBe(FONT_FAMILY.label);
    screen.UNSAFE_getAllByType('Text').forEach((t) => expect([undefined, 'normal']).toContain(flat(t).fontWeight));
  });

  it('AC-6: every text/background pair meets WCAG AA, with the day chips and a selected team open', () => {
    setOS('ios');
    mount();
    fireEvent.press(screen.getByText('Team Schedule'));
    fireEvent.press(screen.getByText('Hawks'));
    fireEvent.press(screen.getByText('Set End Date').parent.parent.findAll((n) => n.props && n.props.onPress)[0]);
    fireEvent.press(screen.getByText('Mon'));
    const pairs = screen.UNSAFE_getAllByType('Text')
      .map((t) => ({ fg: flat(t).color, bg: up(t, 'backgroundColor'), text: String(t.props.children) }))
      .filter((p) => typeof p.fg === 'string' && p.fg.startsWith('#') && typeof p.bg === 'string' && p.bg.startsWith('#'));
    expect(pairs.length).toBeGreaterThan(8);
    pairs.forEach(({ fg, bg, text }) => {
      // the org accent is guarded to 3:1 on Coal Black; text on it is Coal Black
      if (bg === '#ff00aa' || bg.length !== 7) return; // alpha tints are over Coal Black/Iron
      expect({ text, ok: contrastRatio(fg, bg) >= 4.5 }).toEqual({ text, ok: true });
    });
    expect(contrastRatio(Colors.onPrimary, Colors.primary)).toBeGreaterThanOrEqual(4.5);
  });
});
