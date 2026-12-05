import React from 'react';
import { TextInput, TouchableOpacity } from 'react-native';
import { render, screen, fireEvent } from '@testing-library/react-native';
import ComposeMessageScreen from '../ComposeMessageScreen';
import Colors from '../../../constants/Colors';
import { FONT_FAMILY } from '../../../constants/Typography';
import {
  flat, up, countTexts, lowContrastTexts, offPaletteColours, nonButtonUses, withFontWeight,
} from '../../../testUtils/themeCheck';

jest.mock('../../../services/api/messageApi', () => ({ messageApi: {} }));
let mockBrand = { primary: '#E46617' };
jest.mock('../../../contexts/BrandThemeContext', () => ({ useBrandColors: () => mockBrand }));
jest.mock('@expo/vector-icons', () => {
  const { Text } = require('react-native');
  return { Ionicons: ({ name, color }) => <Text testID={`icon-${name}`} accessibilityHint={color}>{`icon:${name}`}</Text> };
});

const PARAMS = {
  teams: [{ id: 't1', name: 'U12 Tigers' }, { id: 't2', name: 'U14 Lions' }],
  organizations: [{ id: 'o1', name: 'Downtown Hoops' }],
  recipients: [{ user_id: 'u1', display_name: 'Alex Kim', email: 'alex@example.com' }],
};
const BASELINE = { team: 13, org: 12, direct: 13, empty: 12, pressables: 6 };

const mount = (params = PARAMS) =>
  render(<ComposeMessageScreen route={{ params }} navigation={{ goBack: jest.fn() }} />);
const style = (text) => flat(screen.getByText(text));
const iconColor = (name) => screen.getAllByTestId(`icon-${name}`)[0].props.accessibilityHint;

beforeEach(() => {
  mockBrand = { primary: '#E46617' };
  jest.spyOn(console, 'error').mockImplementation(() => {});
});
afterEach(() => jest.restoreAllMocks());

describe('ComposeMessageScreen theme', () => {
  it('AC-1: Coal Black page, Iron lists and footer, Steam White labels, Smoke borders, no hard-coded light colour', () => {
    mount();
    fireEvent.press(screen.getByText('U12 Tigers'));
    expect(offPaletteColours()).toEqual([]);
    expect(up(screen.getByText('Message Type'), 'backgroundColor')).toBe(Colors.background);
    expect(style('Message Type').color).toBe(Colors.text);
    expect(up(screen.getByText('U14 Lions'), 'backgroundColor')).toBe(Colors.card);
    expect(up(screen.getByText('U12 Tigers'), 'backgroundColor')).toBe(Colors.background);
    expect(up(screen.getByText('Send Message'), 'borderTopColor')).toBe(Colors.border);
  });

  it('AC-1: direct and organisation modes are dark too', () => {
    mount();
    fireEvent.press(screen.getByText('Direct'));
    expect(offPaletteColours()).toEqual([]);
    fireEvent.press(screen.getByText('Organization'));
    expect(offPaletteColours()).toEqual([]);
  });

  it('AC-1: the empty states are dark', () => {
    mount({ teams: [], organizations: [], recipients: [] });
    expect(offPaletteColours()).toEqual([]);
    expect(up(screen.getByText('No teams available'), 'backgroundColor')).toBe(Colors.card);
    expect(lowContrastTexts()).toEqual([]);
  });

  it('AC-2: every field is Iron with a Smoke border, Steam White text, Steam Grey placeholder; focus is Firebox Orange', () => {
    mount();
    fireEvent.press(screen.getByText('Direct'));
    const inputs = screen.UNSAFE_getAllByType(TextInput);
    expect(inputs).toHaveLength(2);
    inputs.forEach((i) => {
      expect(i.props.placeholderTextColor).toBe(Colors.textSecondary);
      expect(flat(i).backgroundColor).toBe(Colors.card);
      expect(flat(i).borderColor).toBe(Colors.border);
      expect(flat(i).color).toBe(Colors.text);
    });
    fireEvent(screen.getByPlaceholderText('Write your message...'), 'focus');
    expect(flat(screen.getByPlaceholderText('Write your message...')).borderColor).toBe(Colors.palette.fireboxOrange);
    expect(flat(screen.getByPlaceholderText('Search by name or email...')).borderColor).toBe(Colors.border);
    fireEvent(screen.getByPlaceholderText('Write your message...'), 'blur');
    expect(flat(screen.getByPlaceholderText('Write your message...')).borderColor).toBe(Colors.border);
  });

  it('AC-2: focus is Firebox Orange, not the org colour', () => {
    mockBrand = { primary: '#ff00aa' };
    mount();
    fireEvent(screen.getByPlaceholderText('Write your message...'), 'focus');
    expect(flat(screen.getByPlaceholderText('Write your message...')).borderColor).toBe(Colors.palette.fireboxOrange);
  });

  it('AC-3: no validation text is added on screen (existing checks are system alerts)', () => {
    mount();
    expect(screen.queryByText(/Please (enter|select)/)).toBeNull();
  });

  it('AC-5/org colour: only the active segment and the Send button take the org colour', () => {
    mockBrand = { primary: '#ff00aa' };
    mount();
    const team = screen.getByText('Team');
    expect(up(team, 'backgroundColor')).toBe('#ff00aa');
    expect(flat(team).color).toBe(Colors.onPrimary);
    expect(iconColor('people')).toBe(Colors.onPrimary);
    const org = screen.getByText('Organization');
    expect(up(org, 'backgroundColor')).toBe(Colors.card);
    expect(up(org, 'borderColor')).toBe(Colors.border);
    expect(flat(org).color).toBe(Colors.text);
    expect(up(screen.getByText('Send Message'), 'backgroundColor')).toBe('#ff00aa');
    expect(nonButtonUses('#ff00aa')).toHaveLength(0);
    fireEvent.press(screen.getByText('U12 Tigers'));
    expect(nonButtonUses('#ff00aa')).toHaveLength(0);
  });

  it('AC-6: every text/background pair meets 4.5:1 in every mode', () => {
    mount();
    expect(lowContrastTexts()).toEqual([]);
    fireEvent.press(screen.getByText('U12 Tigers'));
    expect(lowContrastTexts()).toEqual([]);
    fireEvent.press(screen.getByText('Direct'));
    expect(lowContrastTexts()).toEqual([]);
    fireEvent.press(screen.getByText('Alex Kim'));
    expect(lowContrastTexts()).toEqual([]);
    fireEvent.press(screen.getByText('Organization'));
    expect(lowContrastTexts()).toEqual([]);
  });

  it('AC-8: Label for field labels, segments and the button; Body for list text; no fontWeight', () => {
    mount();
    expect(style('Message Type').fontFamily).toBe(FONT_FAMILY.label);
    expect(style('Team').fontFamily).toBe(FONT_FAMILY.label);
    expect(style('Send Message').fontFamily).toBe(FONT_FAMILY.label);
    expect(style('U12 Tigers').fontFamily).toBe(FONT_FAMILY.body);
    fireEvent.press(screen.getByText('Direct'));
    expect(style('Alex Kim').fontFamily).toBe(FONT_FAMILY.label);
    expect(style('alex@example.com').fontFamily).toBe(FONT_FAMILY.body);
    expect(withFontWeight()).toHaveLength(0);
  });

  it('AC-T10: same number of Text nodes and buttons as before', () => {
    mount();
    expect(countTexts()).toBe(BASELINE.team);
    expect(screen.UNSAFE_getAllByType(TouchableOpacity)).toHaveLength(BASELINE.pressables);
    fireEvent.press(screen.getByText('Organization'));
    expect(countTexts()).toBe(BASELINE.org);
    fireEvent.press(screen.getByText('Direct'));
    expect(countTexts()).toBe(BASELINE.direct);
  });

  it('AC-T10: empty state has the same number of Text nodes as before', () => {
    mount({ teams: [], organizations: [], recipients: [] });
    expect(countTexts()).toBe(BASELINE.empty);
  });
});
