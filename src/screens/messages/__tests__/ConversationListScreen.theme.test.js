import React from 'react';
import { TouchableOpacity } from 'react-native';
import { render, screen, act } from '@testing-library/react-native';
import ConversationListScreen from '../ConversationListScreen';
import { messageApi } from '../../../services/api/messageApi';
import Colors from '../../../constants/Colors';
import { FONT_FAMILY } from '../../../constants/Typography';
import { contrastRatio } from '../../../services/utils/contrast';
import {
  flat, up, countTexts, lowContrastTexts, offPaletteColours, nonButtonUses, withFontWeight,
} from '../../../testUtils/themeCheck';

jest.mock('../../../services/api/messageApi', () => ({
  messageApi: { getConversations: jest.fn(), getAvailableRecipients: jest.fn(), getPendingInvitations: jest.fn() },
}));
jest.mock('../../../services/api/teamApi', () => ({ __esModule: true, default: { getTeams: jest.fn() } }));
jest.mock('../../../services/api/organizationApi', () => ({ organizationApi: { getOrganizations: jest.fn() } }));
jest.mock('@react-navigation/native', () => ({ useFocusEffect: (cb) => require('react').useEffect(cb, []) }));
let mockBrand = { primary: '#E46617' };
jest.mock('../../../contexts/BrandThemeContext', () => ({ useBrandColors: () => mockBrand }));
jest.mock('expo-linear-gradient', () => ({ LinearGradient: 'LinearGradient' }));
jest.mock('@expo/vector-icons', () => {
  const { Text } = require('react-native');
  return { Ionicons: ({ name, color }) => <Text testID={`icon-${name}`} accessibilityHint={color}>{`icon:${name}`}</Text> };
});

const CONVOS = [
  { context_type: 'team', context_id: 't1', name: 'U12 Tigers', latest_sender: 'Coach Sam', latest_message: 'Practice at 5', last_message_at: new Date().toISOString(), unread_count: 3 },
  { context_type: 'direct', context_id: 'd1', name: 'Alex Kim', latest_sender: 'Alex', latest_message: 'See you', last_message_at: '2026-01-01T10:00:00Z', unread_count: 0 },
];
const BASELINE = { withConvos: 15, empty: 9, pressables: 4 };

const mount = async ({ convos = CONVOS, pending = 2 } = {}) => {
  messageApi.getConversations.mockResolvedValue({ status: 'success', data: { conversations: convos } });
  messageApi.getAvailableRecipients.mockResolvedValue({ status: 'success', data: { recipients: [] } });
  messageApi.getPendingInvitations.mockResolvedValue({ status: 'success', data: { invitations: new Array(pending).fill({}) } });
  require('../../../services/api/teamApi').default.getTeams.mockResolvedValue({ teams: [] });
  require('../../../services/api/organizationApi').organizationApi.getOrganizations.mockResolvedValue({ status: 'success', data: { organizations: [] } });
  render(<ConversationListScreen navigation={{ navigate: jest.fn() }} />);
  await act(async () => {});
};
const style = (text) => flat(screen.getByText(text));
const iconColor = (name) => screen.getAllByTestId(`icon-${name}`)[0].props.accessibilityHint;

beforeEach(() => {
  mockBrand = { primary: '#E46617' };
  jest.spyOn(console, 'error').mockImplementation(() => {});
});
afterEach(() => jest.restoreAllMocks());

describe('ConversationListScreen theme', () => {
  it('AC-1: Coal Black page, Coal Black header (no gradient), Iron rows, Steam White / Grey text, Smoke borders', async () => {
    await mount();
    expect(screen.UNSAFE_queryAllByType('LinearGradient')).toHaveLength(0);
    const title = screen.getByText('Messages');
    expect(up(title, 'backgroundColor')).toBe(Colors.background);
    expect(flat(title).color).toBe(Colors.text);
    const row = screen.getByText('U12 Tigers');
    expect(up(row, 'backgroundColor')).toBe(Colors.card);
    expect(up(row, 'borderBottomColor')).toBe(Colors.border);
    expect(style('U12 Tigers').color).toBe(Colors.text);
    expect(style('Practice at 5').color).toBe(Colors.textSecondary);
  });

  it('AC-1: header icon buttons are Iron with a Smoke border and Steam White icons', async () => {
    await mount();
    expect(iconColor('notifications-outline')).toBe(Colors.text);
    expect(iconColor('create-outline')).toBe(Colors.text);
    const bell = screen.getAllByTestId('icon-notifications-outline')[0];
    expect(up(bell, 'backgroundColor')).toBe(Colors.card);
    expect(up(bell, 'borderColor')).toBe(Colors.border);
  });

  it('AC-1: only palette colours are rendered, no hard-coded white or black', async () => {
    await mount();
    expect(offPaletteColours()).toEqual([]);
    await act(async () => {});
  });

  it('AC-1: the empty state is dark too', async () => {
    await mount({ convos: [] });
    expect(offPaletteColours()).toEqual([]);
    expect(up(screen.getByText('No conversations yet'), 'backgroundColor')).toBe(Colors.background);
    expect(style('No conversations yet').color).toBe(Colors.text);
  });

  it('AC-5: the unread count and the invitation badge are Firebox Orange with Coal Black text', async () => {
    await mount();
    const unread = screen.getByText('3');
    expect(up(unread, 'backgroundColor')).toBe(Colors.palette.fireboxOrange);
    expect(flat(unread).color).toBe(Colors.palette.coalBlack);
    const pending = screen.getByText('2');
    expect(up(pending, 'backgroundColor')).toBe(Colors.palette.fireboxOrange);
    expect(flat(pending).color).toBe(Colors.palette.coalBlack);
    expect(contrastRatio(Colors.palette.coalBlack, Colors.palette.fireboxOrange)).toBeGreaterThanOrEqual(4.5);
  });

  it('AC-5: badges stay Firebox Orange when the org colour is set; the New Message button takes the org colour', async () => {
    mockBrand = { primary: '#ff00aa' };
    await mount({ convos: [] });
    expect(up(screen.getByText('2'), 'backgroundColor')).toBe(Colors.palette.fireboxOrange);
    const cta = screen.getByText('New Message');
    expect(up(cta, 'backgroundColor')).toBe('#ff00aa');
    expect(flat(cta).color).toBe(Colors.onPrimary);
    expect(nonButtonUses('#ff00aa')).toHaveLength(0);
  });

  it('AC-5: with an org colour set, unread badge, bubbles, borders and icons stay Firebox Orange (not the org colour)', async () => {
    mockBrand = { primary: '#ff00aa' };
    await mount();
    expect(nonButtonUses('#ff00aa')).toHaveLength(0);
    expect(up(screen.getByText('3'), 'backgroundColor')).toBe(Colors.palette.fireboxOrange);
  });

  it('AC-6: every text/background pair meets 4.5:1', async () => {
    await mount();
    expect(lowContrastTexts()).toEqual([]);
  });

  it('AC-6: the empty state meets 4.5:1', async () => {
    await mount({ convos: [] });
    expect(lowContrastTexts()).toEqual([]);
  });

  it('AC-8: Display for the title, Label for names, badges and buttons, Body for sentences', async () => {
    await mount();
    expect(style('Messages').fontFamily).toBe(FONT_FAMILY.display);
    expect(style('Messages').textTransform).toBe('uppercase');
    expect(style('3').fontFamily).toBe(FONT_FAMILY.label);
    expect(style('2').fontFamily).toBe(FONT_FAMILY.label);
    expect(style('U12 Tigers').fontFamily).toBe(FONT_FAMILY.label);
    expect(style('Practice at 5').fontFamily).toBe(FONT_FAMILY.body);
    expect(withFontWeight()).toHaveLength(0);
  });

  it('AC-8: empty state roles', async () => {
    await mount({ convos: [] });
    expect(style('No conversations yet').fontFamily).toBe(FONT_FAMILY.display);
    expect(style('Start a new conversation to get started!').fontFamily).toBe(FONT_FAMILY.body);
    expect(style('New Message').fontFamily).toBe(FONT_FAMILY.label);
  });

  it('AC-T10: same number of Text nodes and buttons as before', async () => {
    await mount();
    expect(countTexts()).toBe(BASELINE.withConvos);
    expect(screen.UNSAFE_getAllByType(TouchableOpacity)).toHaveLength(BASELINE.pressables);
  });

  it('AC-T10: empty state has the same number of Text nodes as before', async () => {
    await mount({ convos: [] });
    expect(countTexts()).toBe(BASELINE.empty);
  });
});
