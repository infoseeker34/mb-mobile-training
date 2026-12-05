import React from 'react';
import { TextInput, TouchableOpacity } from 'react-native';
import { render, screen, act, fireEvent } from '@testing-library/react-native';
import TeamMessagesScreen from '../TeamMessagesScreen';
import { messageApi } from '../../../services/api/messageApi';
import Colors from '../../../constants/Colors';
import { FONT_FAMILY } from '../../../constants/Typography';
import {
  flat, up, countTexts, lowContrastTexts, offPaletteColours, nonButtonUses, withFontWeight,
} from '../../../testUtils/themeCheck';

jest.mock('../../../services/api/messageApi', () => ({
  messageApi: {
    getTeamMessages: jest.fn(), getReplies: jest.fn(), markMessageRead: jest.fn(), pollMessages: jest.fn(),
    sendTeamMessage: jest.fn(), updateMessage: jest.fn(), createReply: jest.fn(),
  },
}));
jest.mock('../../../contexts/AuthContext', () => ({ useAuth: () => ({ user: { userId: 'me' } }) }));
let mockBrand = { primary: '#E46617' };
jest.mock('../../../contexts/BrandThemeContext', () => ({ useBrandColors: () => mockBrand }));
jest.mock('@expo/vector-icons', () => {
  const { Text } = require('react-native');
  return { Ionicons: ({ name, color }) => <Text testID={`icon-${name}`} accessibilityHint={color}>{`icon:${name}`}</Text> };
});

const NOW = new Date().toISOString();
const MESSAGES = [
  { message_id: 'm1', sender_id: 'me', sender_name: 'Pat Player', created_at: NOW, content: 'My own message', read_at: NOW, read_count: 1, total_recipients: 5, reply_count: 1 },
  { message_id: 'm2', sender_id: 'other', sender_name: 'Coach Sam', created_at: NOW, content: 'Unread from coach', read_at: null, read_count: 0, total_recipients: 5, reply_count: 0 },
  { message_id: 'm3', sender_id: 'other', sender_name: 'Alex', created_at: NOW, content: 'Announcement text', is_announcement: true, read_at: NOW, read_count: 2, total_recipients: 5, reply_count: 0 },
];
const BASELINE = { list: 22, expanded: 27, empty: 6, pressables: 6 };

const mount = async ({ messages = MESSAGES, expand = false, edit = false } = {}) => {
  messageApi.getTeamMessages.mockResolvedValue({ status: 'success', data: { messages } });
  messageApi.getReplies.mockResolvedValue({ status: 'success', data: { replies: [{ message_id: 'r1', sender_name: 'Jo', created_at: NOW, content: 'A reply' }] } });
  messageApi.markMessageRead.mockResolvedValue({});
  messageApi.pollMessages.mockResolvedValue({ data: { messages: [] } });
  render(<TeamMessagesScreen route={{ params: { teamId: 't1', teamName: 'U12 Tigers' } }} navigation={{ setOptions: jest.fn(), goBack: jest.fn() }} />);
  await act(async () => {});
  if (expand) { fireEvent.press(screen.getByText('My own message')); await act(async () => {}); }
  if (edit) { fireEvent.press(screen.getByText('Edit'), { stopPropagation: () => {} }); await act(async () => {}); }
};
const style = (text) => flat(screen.getByText(text));

beforeEach(() => {
  mockBrand = { primary: '#E46617' };
  jest.spyOn(console, 'error').mockImplementation(() => {});
  jest.spyOn(console, 'log').mockImplementation(() => {});
});
afterEach(() => jest.restoreAllMocks());

describe('TeamMessagesScreen theme', () => {
  it('AC-1: Coal Black page and header (no blue), Iron cards, only palette colours', async () => {
    await mount({ expand: true, edit: false });
    expect(offPaletteColours()).toEqual([]);
    expect(screen.UNSAFE_queryAllByType('LinearGradient')).toHaveLength(0);
    expect(up(screen.getByText('U12 Tigers'), 'backgroundColor')).toBe(Colors.background);
    expect(style('U12 Tigers').color).toBe(Colors.text);
    expect(up(screen.getByText('Unread from coach'), 'backgroundColor')).toBe(Colors.card);
    expect(style('Unread from coach').color).toBe(Colors.text);
  });

  it('AC-2: inputs are Iron with a Smoke border, Steam White text, Steam Grey placeholder; focus is Firebox Orange', async () => {
    await mount({ expand: true });
    const inputs = screen.UNSAFE_getAllByType(TextInput);
    expect(inputs.length).toBe(2);
    inputs.forEach((i) => {
      expect(i.props.placeholderTextColor).toBe(Colors.textSecondary);
      expect(flat(i).backgroundColor).toBe(Colors.card);
      expect(flat(i).borderColor).toBe(Colors.border);
      expect(flat(i).color).toBe(Colors.text);
    });
    fireEvent(screen.getByPlaceholderText('Type your message...'), 'focus');
    expect(flat(screen.getByPlaceholderText('Type your message...')).borderColor).toBe(Colors.palette.fireboxOrange);
  });

  it('AC-4: the player own message is Firebox Orange with Coal Black text; others are Iron with Steam White', async () => {
    await mount();
    const own = screen.getByText('My own message');
    expect(up(own, 'backgroundColor')).toBe(Colors.palette.fireboxOrange);
    expect(flat(own).color).toBe(Colors.palette.coalBlack);
    expect(style('Pat Player').color).toBe(Colors.palette.coalBlack);
    const other = screen.getByText('Announcement text');
    expect(up(other, 'backgroundColor')).toBe(Colors.card);
    expect(flat(other).color).toBe(Colors.text);
  });

  it('AC-4/org colour: own bubbles stay Firebox Orange when an org colour is set; only buttons take it', async () => {
    mockBrand = { primary: '#ff00aa' };
    await mount({ expand: true });
    expect(up(screen.getByText('My own message'), 'backgroundColor')).toBe(Colors.palette.fireboxOrange);
    expect(up(screen.getByText('Send'), 'backgroundColor')).toBe('#ff00aa');
    expect(up(screen.getByText('Send Reply'), 'backgroundColor')).toBe('#ff00aa');
    expect(nonButtonUses('#ff00aa')).toHaveLength(0);
  });

  it('AC-5: no colour role is misused (no green, brass, blue)', async () => {
    await mount({ expand: true });
    const bad = ['#28a745', '#0066cc', '#ffa500', '#dc3545'];
    bad.forEach((c) => expect(offPaletteColours().join()).not.toContain(c));
  });

  it('AC-6: every text/background pair meets 4.5:1 (list, replies, edit)', async () => {
    await mount({ expand: true });
    expect(lowContrastTexts()).toEqual([]);
  });

  it('AC-6: edit mode meets 4.5:1', async () => {
    await mount({ edit: true });
    expect(lowContrastTexts()).toEqual([]);
    expect(offPaletteColours()).toEqual([]);
  });

  it('AC-8: Display for the title, Label for names and buttons, Body for sentences, no fontWeight', async () => {
    await mount({ expand: true });
    expect(style('U12 Tigers').fontFamily).toBe(FONT_FAMILY.display);
    expect(style('Coach Sam').fontFamily).toBe(FONT_FAMILY.label);
    expect(style('Send').fontFamily).toBe(FONT_FAMILY.label);
    expect(style('Unread from coach').fontFamily).toBe(FONT_FAMILY.body);
    expect(withFontWeight()).toHaveLength(0);
  });

  it('AC-T10: same number of Text nodes and buttons as before', async () => {
    await mount();
    expect(countTexts()).toBe(BASELINE.list);
    expect(screen.UNSAFE_getAllByType(TouchableOpacity)).toHaveLength(BASELINE.pressables);
  });

  it('AC-T10: expanded replies and the empty state have the same number of Text nodes as before', async () => {
    await mount({ expand: true });
    expect(countTexts()).toBe(BASELINE.expanded);
  });

  it('AC-T10: empty', async () => {
    await mount({ messages: [] });
    expect(countTexts()).toBe(BASELINE.empty);
  });
});
