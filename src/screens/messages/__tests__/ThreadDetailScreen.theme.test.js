import React from 'react';
import { TextInput, TouchableOpacity } from 'react-native';
import { render, screen, act, fireEvent } from '@testing-library/react-native';
import ThreadDetailScreen from '../ThreadDetailScreen';
import { messageApi } from '../../../services/api/messageApi';
import Colors from '../../../constants/Colors';
import { FONT_FAMILY } from '../../../constants/Typography';
import {
  flat, up, hostNodes, countTexts, lowContrastTexts, offPaletteColours, nonButtonUses, withFontWeight,
} from '../../../testUtils/themeCheck';

jest.mock('../../../services/api/messageApi', () => ({
  messageApi: { getConversationMessages: jest.fn(), getReplies: jest.fn() },
}));
let mockBrand = { primary: '#E46617' };
jest.mock('../../../contexts/BrandThemeContext', () => ({ useBrandColors: () => mockBrand }));
jest.mock('@expo/vector-icons', () => {
  const { Text } = require('react-native');
  return { Ionicons: ({ name, color }) => <Text testID={`icon-${name}`} accessibilityHint={color}>{`icon:${name}`}</Text> };
});

const MESSAGES = [
  { message_id: 'm1', sender_name: 'Coach Sam', created_at: '2026-12-01T10:00:00Z', content: 'Practice moved to 6pm', reply_count: 2 },
  { message_id: 'm2', sender_name: 'Alex', created_at: '2026-12-01T11:00:00Z', content: 'Got it', reply_count: 0 },
];
const REPLIES = [{ message_id: 'r1', sender_name: 'Jo', created_at: '2026-12-01T12:00:00Z', content: 'Thanks coach' }];
const BASELINE = { collapsed: 10, expanded: 15, pressables: 2 };

const mount = async ({ expand = false } = {}) => {
  messageApi.getConversationMessages.mockResolvedValue({ status: 'success', data: { messages: MESSAGES } });
  messageApi.getReplies.mockResolvedValue({ status: 'success', data: { replies: REPLIES } });
  render(<ThreadDetailScreen
    route={{ params: { conversation: { name: 'U12 Tigers', context_type: 'team', context_id: 't1' } } }}
    navigation={{ setOptions: jest.fn() }} />);
  await act(async () => {});
  if (expand) {
    fireEvent.press(screen.getByText('View 2 replies'));
    await act(async () => {});
  }
};
const style = (text) => flat(screen.getByText(text));

beforeEach(() => {
  mockBrand = { primary: '#E46617' };
  jest.spyOn(console, 'error').mockImplementation(() => {});
});
afterEach(() => jest.restoreAllMocks());

describe('ThreadDetailScreen theme', () => {
  it('AC-1: Coal Black page, Iron bubbles with Steam White text, Smoke borders, no hard-coded light colour', async () => {
    await mount({ expand: true });
    const body = screen.getByText('Practice moved to 6pm');
    expect(up(body, 'backgroundColor')).toBe(Colors.card);
    expect(flat(body).color).toBe(Colors.text);
    expect(style('Coach Sam').color).toBe(Colors.text);
    expect(style('Thanks coach').color).toBe(Colors.textSecondary);
    expect(offPaletteColours()).toEqual([]);
    const footer = hostNodes().filter((n) => flat(n).borderTopColor === Colors.border && flat(n).backgroundColor === Colors.card);
    expect(footer).toHaveLength(1);
  });

  it('AC-2: inputs are Iron with a Smoke border, Steam White text and Steam Grey placeholder; focus turns the border Firebox Orange', async () => {
    await mount({ expand: true });
    const inputs = screen.UNSAFE_getAllByType(TextInput);
    expect(inputs.length).toBe(2);
    inputs.forEach((i) => {
      expect(i.props.placeholderTextColor).toBe(Colors.textSecondary);
      expect(flat(i).backgroundColor).toBe(Colors.card);
      expect(flat(i).borderColor).toBe(Colors.border);
      expect(flat(i).color).toBe(Colors.text);
    });
    const field = screen.getByPlaceholderText('Type a message...');
    fireEvent(field, 'focus');
    expect(flat(screen.getByPlaceholderText('Type a message...')).borderColor).toBe(Colors.palette.fireboxOrange);
    fireEvent(field, 'blur');
    expect(flat(screen.getByPlaceholderText('Type a message...')).borderColor).toBe(Colors.border);
  });

  it('AC-2: focus stays Firebox Orange when an org colour is set', async () => {
    mockBrand = { primary: '#ff00aa' };
    await mount();
    fireEvent(screen.getByPlaceholderText('Type a message...'), 'focus');
    expect(flat(screen.getByPlaceholderText('Type a message...')).borderColor).toBe(Colors.palette.fireboxOrange);
  });

  it('AC-4: others bubbles are Iron with Steam White text (this screen has no own/other split to restyle)', async () => {
    await mount();
    ['Practice moved to 6pm', 'Got it'].forEach((t) => {
      expect(up(screen.getByText(t), 'backgroundColor')).toBe(Colors.card);
      expect(flat(screen.getByText(t)).color).toBe(Colors.text);
    });
  });

  it('AC-4/AC-5: the send button takes the org colour with Coal Black icon; nothing else does', async () => {
    mockBrand = { primary: '#ff00aa' };
    await mount({ expand: true });
    const send = screen.getAllByTestId('icon-send');
    expect(send).toHaveLength(2);
    send.forEach((s) => {
      expect(up(s, 'backgroundColor')).toBe('#ff00aa');
      expect(s.props.accessibilityHint).toBe(Colors.onPrimary);
    });
    expect(nonButtonUses('#ff00aa')).toHaveLength(0);
  });

  it('AC-5: the reply link and avatars use neutral roles, not the org colour', async () => {
    mockBrand = { primary: '#ff00aa' };
    await mount();
    expect(style('View 2 replies').color).not.toBe('#ff00aa');
    expect(nonButtonUses('#ff00aa')).toHaveLength(0);
  });

  it('AC-6: every text/background pair meets 4.5:1', async () => {
    await mount({ expand: true });
    expect(lowContrastTexts()).toEqual([]);
  });

  it('AC-8: Label for senders and the reply link, Body for sentences, no fontWeight', async () => {
    await mount({ expand: true });
    expect(style('Coach Sam').fontFamily).toBe(FONT_FAMILY.label);
    expect(style('Hide 2 replies').fontFamily).toBe(FONT_FAMILY.label);
    expect(style('Practice moved to 6pm').fontFamily).toBe(FONT_FAMILY.body);
    expect(style('Thanks coach').fontFamily).toBe(FONT_FAMILY.body);
    expect(withFontWeight()).toHaveLength(0);
  });

  it('AC-T10: same number of Text nodes and buttons as before', async () => {
    await mount();
    expect(countTexts()).toBe(BASELINE.collapsed);
    expect(screen.UNSAFE_getAllByType(TouchableOpacity)).toHaveLength(BASELINE.pressables);
  });

  it('AC-T10: expanded replies have the same number of Text nodes as before', async () => {
    await mount({ expand: true });
    expect(countTexts()).toBe(BASELINE.expanded);
  });
});
