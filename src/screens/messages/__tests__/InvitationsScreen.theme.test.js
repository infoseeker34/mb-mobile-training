import React from 'react';
import { TouchableOpacity } from 'react-native';
import { render, screen, act } from '@testing-library/react-native';
import InvitationsScreen from '../InvitationsScreen';
import invitationApi from '../../../services/api/invitationApi';
import Colors from '../../../constants/Colors';
import { FONT_FAMILY } from '../../../constants/Typography';
import {
  flat, up, coloursUsed, countTexts, lowContrastTexts, offPaletteColours, nonButtonUses, withFontWeight,
} from '../../../testUtils/themeCheck';

jest.mock('../../../services/api/invitationApi', () => ({
  __esModule: true,
  default: { getPendingInvitations: jest.fn(), getInvitations: jest.fn(), acceptInvitation: jest.fn(), declineInvitation: jest.fn() },
}));
jest.mock('../../../contexts/AuthContext', () => ({ useAuth: () => ({ user: { email: 'me@example.com' } }) }));
jest.mock('@react-navigation/native', () => ({ useFocusEffect: (cb) => require('react').useEffect(cb, []) }));
let mockBrand = { primary: '#E46617' };
jest.mock('../../../contexts/BrandThemeContext', () => ({ useBrandColors: () => mockBrand }));
jest.mock('@expo/vector-icons', () => {
  const { Text } = require('react-native');
  return { Ionicons: ({ name, color }) => <Text testID={`icon-${name}`} accessibilityHint={color}>{`icon:${name}`}</Text> };
});

const PENDING = [
  { token: 'a', invitation_id: 1, status: 'pending', org_name: 'Downtown Hoops', team_name: 'U12 Tigers', inviter_name: 'Coach Sam' },
  { token: 'b', invitation_id: 2, status: 'pending', team_name: 'U14 Lions' },
];
const BY_EMAIL = [
  { token: 'c', id: 3, status: 'accepted', context_type: 'organization', context_name: 'Uptown FC', role: 'Player' },
  { token: 'd', id: 4, status: 'declined', context_type: 'team', context_name: 'U10 Bears' },
  { token: 'e', id: 5, status: 'expired', context_type: 'team', context_name: 'U8 Cubs' },
];
const BASELINE = { list: 48, empty: 3, pressables: 6 };

const mount = async ({ pending = PENDING, byEmail = BY_EMAIL } = {}) => {
  invitationApi.getPendingInvitations.mockResolvedValue(pending);
  invitationApi.getInvitations.mockResolvedValue(byEmail);
  render(<InvitationsScreen />);
  await act(async () => {});
};
const style = (text) => flat(screen.getAllByText(text)[0]);

beforeEach(() => {
  mockBrand = { primary: '#E46617' };
  jest.spyOn(console, 'error').mockImplementation(() => {});
});
afterEach(() => jest.restoreAllMocks());

describe('InvitationsScreen theme', () => {
  it('AC-1: Coal Black page, Iron cards, Steam White / Grey text, no hard-coded light colour', async () => {
    await mount();
    expect(offPaletteColours()).toEqual([]);
    const name = screen.getAllByText('Downtown Hoops')[0];
    expect(up(name, 'backgroundColor')).toBe(Colors.card);
    expect(flat(name).color).toBe(Colors.text);
    expect(style('Invited by Coach Sam').color).toBe(Colors.textSecondary);
  });

  it('AC-1: loading and empty states are dark', async () => {
    await mount({ pending: [], byEmail: [] });
    expect(offPaletteColours()).toEqual([]);
    expect(up(screen.getByText('No invitations'), 'backgroundColor')).toBe(Colors.background);
    expect(style('No invitations').color).toBe(Colors.text);
    expect(lowContrastTexts()).toEqual([]);
  });

  it('AC-1/AC-3: Accept is the (org coloured) button; Decline is Iron with a Smoke outline, not Redline', async () => {
    mockBrand = { primary: '#ff00aa' };
    await mount();
    const accept = screen.getAllByText('Accept')[0];
    expect(up(accept, 'backgroundColor')).toBe('#ff00aa');
    expect(flat(accept).color).toBe(Colors.onPrimary);
    const decline = screen.getAllByText('Decline')[0];
    expect(up(decline, 'backgroundColor')).toBe(Colors.card);
    expect(up(decline, 'borderColor')).toBe(Colors.border);
    expect(flat(decline).color).toBe(Colors.text);
    expect(nonButtonUses('#ff00aa')).toHaveLength(0);
  });

  it('AC-5: status badges use neutral roles (no green, red or brass); the org colour is not used', async () => {
    mockBrand = { primary: '#ff00aa' };
    await mount();
    ['Pending', 'Accepted', 'Declined', 'Expired'].forEach((label) => {
      const t = screen.getAllByText(label)[0];
      expect(up(t, 'backgroundColor')).toBe(Colors.border);
      expect(flat(t).color).toBe(Colors.text);
    });
    const used = coloursUsed();
    [Colors.success, Colors.error, Colors.station].forEach((c) => expect(used.has(c.toLowerCase())).toBe(false));
  });

  it('AC-6: every text/background pair meets 4.5:1 in every status', async () => {
    await mount();
    expect(lowContrastTexts()).toEqual([]);
  });

  it('AC-8: Display for names, Label for badges and buttons, Body for sentences, no fontWeight', async () => {
    await mount();
    expect(style('Downtown Hoops').fontFamily).toBe(FONT_FAMILY.display);
    expect(style('Pending').fontFamily).toBe(FONT_FAMILY.label);
    expect(screen.getAllByText('Accept')[0].props.style).toBeDefined();
    expect(flat(screen.getAllByText('Accept')[0]).fontFamily).toBe(FONT_FAMILY.label);
    expect(style('Invited by Coach Sam').fontFamily).toBe(FONT_FAMILY.body);
    expect(withFontWeight()).toHaveLength(0);
  });

  it('AC-T10: same number of Text nodes and buttons as before', async () => {
    await mount();
    expect(countTexts()).toBe(BASELINE.list);
    expect(screen.UNSAFE_getAllByType(TouchableOpacity)).toHaveLength(BASELINE.pressables);
  });

  it('AC-T10: empty state has the same number of Text nodes as before', async () => {
    await mount({ pending: [], byEmail: [] });
    expect(countTexts()).toBe(BASELINE.empty);
  });
});
