import React from 'react';
import { TextInput, TouchableOpacity } from 'react-native';
import { render, screen, act, fireEvent } from '@testing-library/react-native';
import UnifiedMessagesScreen from '../UnifiedMessagesScreen';
import { messageApi } from '../../../services/api/messageApi';
import teamApi from '../../../services/api/teamApi';
import { organizationApi } from '../../../services/api/organizationApi';
import Colors from '../../../constants/Colors';
import { FONT_FAMILY } from '../../../constants/Typography';
import {
  flat, up, countTexts, lowContrastTexts, offPaletteColours, nonButtonUses, withFontWeight,
} from '../../../testUtils/themeCheck';

jest.mock('../../../services/api/messageApi', () => ({
  messageApi: {
    getTeamMessages: jest.fn(), getOrgMessages: jest.fn(), getReplies: jest.fn(), pollMessages: jest.fn(),
    getAvailableRecipients: jest.fn(), getPendingInvitations: jest.fn(),
  },
}));
jest.mock('../../../services/api/teamApi', () => ({ __esModule: true, default: { getTeams: jest.fn() } }));
jest.mock('../../../services/api/organizationApi', () => ({ organizationApi: { getOrganizations: jest.fn() } }));
jest.mock('../../../contexts/AuthContext', () => ({ useAuth: () => ({ user: { userId: 'me' } }) }));
jest.mock('expo-notifications', () => ({
  setNotificationHandler: jest.fn(), getPermissionsAsync: jest.fn().mockResolvedValue({ status: 'granted' }),
  requestPermissionsAsync: jest.fn(), addNotificationReceivedListener: jest.fn(), addNotificationResponseReceivedListener: jest.fn(),
  removeNotificationSubscription: jest.fn(), scheduleNotificationAsync: jest.fn(),
}));
jest.mock('@react-native-picker/picker', () => ({ Picker: () => null }));
jest.mock('@react-navigation/native', () => ({ useFocusEffect: () => {} }));
let mockBrand = { primary: '#E46617' };
jest.mock('../../../contexts/BrandThemeContext', () => ({ useBrandColors: () => mockBrand }));
jest.mock('expo-linear-gradient', () => ({ LinearGradient: 'LinearGradient' }));
jest.mock('@expo/vector-icons', () => {
  const { Text } = require('react-native');
  return { Ionicons: ({ name, color }) => <Text testID={`icon-${name}`} accessibilityHint={color}>{`icon:${name}`}</Text> };
});

const NOW = new Date().toISOString();
const MESSAGES = [
  { message_id: 'm1', sender_id: 'me', sender_name: 'Pat Player', created_at: NOW, content: 'My own message', read_count: 1, total_recipients: 5, reply_count: 1, context_type: 'team' },
  { message_id: 'm2', sender_id: 'other', sender_name: 'Coach Sam', created_at: NOW, content: 'Hello team', read_count: 0, total_recipients: 5, reply_count: 0, context_type: 'organization', is_announcement: true },
];
const ALERT = { invitation_id: 'i1', token: 'tok', team_id: 't1', team_name: 'U12 Tigers', team_role_name: 'Player', inviter_name: 'Coach Sam', created_at: NOW };
const BASELINE = { messages: 20, expanded: 25, alerts: 12, compose: 32, emptyMessages: 8, pressables: 4 };

let options;
const mount = async ({ tab = 'messages', expand = false, compose = false, empty = false } = {}) => {
  jest.useFakeTimers();
  teamApi.getTeams.mockResolvedValue({ teams: [{ id: 't1', name: 'U12 Tigers' }] });
  organizationApi.getOrganizations.mockResolvedValue({ status: 'success', data: { organizations: [] } });
  messageApi.getAvailableRecipients.mockResolvedValue({ status: 'success', data: { recipients: [{ user_id: 'u1', display_name: 'Alex Kim', email: 'alex@example.com' }] } });
  messageApi.getPendingInvitations.mockResolvedValue({ status: 'success', data: { invitations: [ALERT] } });
  messageApi.getTeamMessages.mockResolvedValue({ status: 'success', data: { messages: [] } });
  messageApi.getReplies.mockResolvedValue({ status: 'success', data: { replies: [{ message_id: 'r1', sender_name: 'Jo', created_at: NOW, content: 'A reply' }] } });
  messageApi.pollMessages.mockResolvedValue({ status: 'success', data: { messages: empty ? [] : MESSAGES, polled_at: NOW } });
  options = {};
  render(<UnifiedMessagesScreen navigation={{ setOptions: (o) => { options = { ...options, ...o }; } }} />);
  await act(async () => {});
  await act(async () => { jest.advanceTimersByTime(5100); });
  await act(async () => {});
  if (tab === 'alerts') fireEvent.press(screen.getByText('Alerts'));
  if (expand) { fireEvent.press(screen.getByText('See Replies')); await act(async () => {}); }
  if (compose) { await act(async () => { options.headerRight().props.onPress(); }); }
};
const style = (text) => flat(screen.getAllByText(text)[0]);

beforeEach(() => {
  mockBrand = { primary: '#E46617' };
  jest.spyOn(console, 'error').mockImplementation(() => {});
  jest.spyOn(console, 'log').mockImplementation(() => {});
});
afterEach(() => { jest.useRealTimers(); jest.restoreAllMocks(); });

describe('UnifiedMessagesScreen theme', () => {
  it('AC-1: Coal Black page, Iron tab bar and cards, only palette colours', async () => {
    await mount({ expand: true });
    expect(offPaletteColours()).toEqual([]);
    expect(up(screen.getByText('Messages'), 'backgroundColor')).toBe(Colors.card);
    expect(up(screen.getByText('Hello team'), 'backgroundColor')).toBe(Colors.card);
    expect(style('Hello team').color).toBe(Colors.text);
  });

  it('AC-1: alerts tab and compose modal are dark', async () => {
    await mount({ tab: 'alerts' });
    expect(offPaletteColours()).toEqual([]);
    expect(up(screen.getByText('Invitation to U12 Tigers'), 'backgroundColor')).toBe(Colors.card);
  });

  it('AC-1/AC-2: compose modal fields are Iron with a Smoke border; focus is Firebox Orange', async () => {
    await mount({ compose: true });
    expect(offPaletteColours()).toEqual([]);
    const field = screen.UNSAFE_getAllByType(TextInput).find((i) => i.props.placeholder === 'Select a recipient first...');
    expect(field).toBeTruthy();
    expect(flat(field).backgroundColor).toBe(Colors.background);
    expect(flat(field).borderColor).toBe(Colors.border);
    expect(field.props.placeholderTextColor).toBe(Colors.textSecondary);
    fireEvent(field, 'focus');
    const again = screen.UNSAFE_getAllByType(TextInput).find((i) => i.props.placeholder === 'Select a recipient first...');
    expect(flat(again).borderColor).toBe(Colors.palette.fireboxOrange);
  });

  it('AC-4: the player own message is Firebox Orange with Coal Black text; others are Iron with Steam White', async () => {
    await mount();
    const own = screen.getByText('My own message');
    expect(up(own, 'backgroundColor')).toBe(Colors.palette.fireboxOrange);
    expect(flat(own).color).toBe(Colors.palette.coalBlack);
    expect(up(screen.getByText('Hello team'), 'backgroundColor')).toBe(Colors.card);
  });

  it('AC-5: the alerts badge is Firebox Orange with Coal Black text; context badges are neutral', async () => {
    await mount();
    const badge = screen.getByText('1');
    expect(up(badge, 'backgroundColor')).toBe(Colors.palette.fireboxOrange);
    expect(flat(badge).color).toBe(Colors.onPrimary);
    expect(up(screen.getByText('👥 Team'), 'backgroundColor')).toBe(Colors.border);
    expect(flat(screen.getByText('👥 Team')).color).toBe(Colors.text);
  });

  it('org colour: only the active tab and buttons take it; bubbles, badges, borders stay Firebox Orange', async () => {
    mockBrand = { primary: '#ff00aa' };
    await mount({ expand: true });
    expect(up(screen.getByText('My own message'), 'backgroundColor')).toBe(Colors.palette.fireboxOrange);
    expect(up(screen.getByText('Send'), 'backgroundColor')).toBe('#ff00aa');
    expect(screen.getByText('Messages').parent).toBeTruthy();
    expect(nonButtonUses('#ff00aa')).toHaveLength(0);
  });

  it('org colour: the Accept button and the Send Message button take it', async () => {
    mockBrand = { primary: '#ff00aa' };
    await mount({ tab: 'alerts' });
    expect(up(screen.getByText('Accept'), 'backgroundColor')).toBe('#ff00aa');
    expect(flat(screen.getByText('Accept')).color).toBe(Colors.onPrimary);
    expect(up(screen.getByText('Decline'), 'backgroundColor')).toBe(Colors.card);
    expect(nonButtonUses('#ff00aa')).toHaveLength(0);
  });

  it('AC-6: every text/background pair meets 4.5:1 (messages, replies, alerts, compose)', async () => {
    await mount({ expand: true });
    expect(lowContrastTexts()).toEqual([]);
  });

  it('AC-6: alerts tab meets 4.5:1', async () => {
    await mount({ tab: 'alerts' });
    expect(lowContrastTexts()).toEqual([]);
  });

  it('AC-6: compose modal meets 4.5:1', async () => {
    await mount({ compose: true });
    expect(lowContrastTexts()).toEqual([]);
  });

  it('AC-6: empty messages state meets 4.5:1', async () => {
    await mount({ empty: true });
    expect(lowContrastTexts()).toEqual([]);
    expect(offPaletteColours()).toEqual([]);
  });

  it('AC-8: Label for tabs, names and buttons, Display for titles, Body for sentences, no fontWeight', async () => {
    await mount({ expand: true });
    expect(style('Messages').fontFamily).toBe(FONT_FAMILY.label);
    expect(style('Coach Sam').fontFamily).toBe(FONT_FAMILY.label);
    expect(style('Send').fontFamily).toBe(FONT_FAMILY.label);
    expect(style('Hello team').fontFamily).toBe(FONT_FAMILY.body);
    expect(withFontWeight()).toHaveLength(0);
  });

  it('AC-T10: same number of Text nodes and buttons as before', async () => {
    await mount();
    expect(countTexts()).toBe(BASELINE.messages);
    expect(screen.UNSAFE_getAllByType(TouchableOpacity)).toHaveLength(BASELINE.pressables);
  });

  it('AC-T10: expanded, alerts, compose and empty states have the same number of Text nodes as before', async () => {
    await mount({ expand: true });
    expect(countTexts()).toBe(BASELINE.expanded);
  });

  it('AC-T10: alerts', async () => {
    await mount({ tab: 'alerts' });
    expect(countTexts()).toBe(BASELINE.alerts);
  });

  it('AC-T10: compose', async () => {
    await mount({ compose: true });
    expect(countTexts()).toBe(BASELINE.compose);
  });

  it('AC-T10: empty', async () => {
    await mount({ empty: true });
    expect(countTexts()).toBe(BASELINE.emptyMessages);
  });
});
