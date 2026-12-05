import React from 'react';
import { TouchableOpacity } from 'react-native';
import { render, screen, act } from '@testing-library/react-native';
import InviteDetailModal from '../InviteDetailModal';
import invitationApi from '../../services/api/invitationApi';
import Colors from '../../constants/Colors';
import { FONT_FAMILY } from '../../constants/Typography';
import {
  flat, up, countTexts, lowContrastTexts, offPaletteColours, nonButtonUses, coloursUsed, withFontWeight,
} from '../../testUtils/themeCheck';

jest.mock('../../services/api/invitationApi', () => ({
  __esModule: true,
  default: { getInvitationByToken: jest.fn(), acceptInvitation: jest.fn(), declineInvitation: jest.fn() },
}));
let mockBrand = { primary: '#E46617' };
jest.mock('../../contexts/BrandThemeContext', () => ({ useBrandColors: () => mockBrand }));
jest.mock('@expo/vector-icons', () => {
  const { Text } = require('react-native');
  return { Ionicons: ({ name, color }) => <Text testID={`icon-${name}`} accessibilityHint={color}>{`icon:${name}`}</Text> };
});

const INVITE = { invitation_type: 'combo', team_name: 'U12 Tigers', org_name: 'Downtown Hoops', team_role_name: 'Player',
  invited_by_name: 'Coach Sam', expires_at: '2027-01-01T00:00:00Z', status: 'pending' };
const BASELINE = { pending: 14, accepted: 11, error: 5, pressables: 3 };

const mount = async (invite, { fail = false } = {}) => {
  if (fail) invitationApi.getInvitationByToken.mockRejectedValue(new Error('Invite not found'));
  else invitationApi.getInvitationByToken.mockResolvedValue(invite);
  render(<InviteDetailModal visible onClose={jest.fn()} invitationToken="tok" onAccepted={jest.fn()} />);
  await act(async () => {});
};
const style = (text) => flat(screen.getByText(text));

beforeEach(() => {
  mockBrand = { primary: '#E46617' };
  jest.spyOn(console, 'error').mockImplementation(() => {});
  jest.spyOn(console, 'log').mockImplementation(() => {});
});
afterEach(() => jest.restoreAllMocks());

describe('InviteDetailModal theme', () => {
  it('AC-1: Iron panel with Smoke dividers, Steam White / Grey text, only palette colours', async () => {
    await mount(INVITE);
    expect(offPaletteColours()).toEqual([]);
    const name = screen.getByText('U12 Tigers (Downtown Hoops)');
    expect(up(name, 'backgroundColor')).toBe(Colors.card);
    expect(flat(name).color).toBe(Colors.text);
    expect(up(screen.getByText('Invitation Details'), 'borderBottomColor')).toBe(Colors.border);
    expect(style('as Player').color).toBe(Colors.textSecondary);
  });

  it('AC-1/AC-3: Accept is the org coloured button; Decline is Iron with a Smoke outline, not Redline; the org colour is nowhere else', async () => {
    mockBrand = { primary: '#ff00aa' };
    await mount(INVITE);
    const accept = screen.getByText('Accept');
    expect(up(accept, 'backgroundColor')).toBe('#ff00aa');
    expect(flat(accept).color).toBe(Colors.onPrimary);
    const decline = screen.getByText('Decline');
    expect(up(decline, 'backgroundColor')).toBe(Colors.surface);
    expect(up(decline, 'borderColor')).toBe(Colors.border);
    expect(flat(decline).color).toBe(Colors.text);
    expect(nonButtonUses('#ff00aa')).toHaveLength(0);
  });

  it('AC-3: the existing load error shows Steam White text with a Redline icon on the Iron panel (Redline text on Iron is 3.5:1)', async () => {
    mockBrand = { primary: '#ff00aa' };
    await mount(null, { fail: true });
    expect(style('Invite not found').color).toBe(Colors.text);
    expect(screen.getByTestId('icon-alert-circle').props.accessibilityHint).toBe(Colors.error);
    expect(up(screen.getByText('Invite not found'), 'backgroundColor')).toBe(Colors.card);
    expect(up(screen.getByText('Retry'), 'backgroundColor')).toBe('#ff00aa');
    expect(lowContrastTexts()).toEqual([]);
    expect(nonButtonUses('#ff00aa')).toHaveLength(0);
  });

  it('AC-5: a non-pending status badge is neutral (no green, red or brass)', async () => {
    await mount({ ...INVITE, status: 'accepted' });
    const t = screen.getByText('accepted');
    expect(up(t, 'backgroundColor')).toBe(Colors.border);
    expect(flat(t).color).toBe(Colors.text);
    const used = coloursUsed();
    [Colors.success, Colors.error, Colors.station].forEach((c) => expect(used.has(c.toLowerCase())).toBe(false));
  });

  it('AC-6: every text/background pair meets 4.5:1 (pending, accepted)', async () => {
    await mount(INVITE);
    expect(lowContrastTexts()).toEqual([]);
  });

  it('AC-6: accepted state meets 4.5:1', async () => {
    await mount({ ...INVITE, status: 'accepted' });
    expect(lowContrastTexts()).toEqual([]);
  });

  it('AC-8: Display for the title and name, Label for the kicker, badges and buttons, Body for sentences, no fontWeight', async () => {
    await mount(INVITE);
    expect(style('Invitation Details').fontFamily).toBe(FONT_FAMILY.display);
    expect(style('U12 Tigers (Downtown Hoops)').fontFamily).toBe(FONT_FAMILY.display);
    expect(style('Team & Organization').fontFamily).toBe(FONT_FAMILY.label);
    expect(style('Accept').fontFamily).toBe(FONT_FAMILY.label);
    expect(style('as Player').fontFamily).toBe(FONT_FAMILY.body);
    expect(withFontWeight()).toHaveLength(0);
  });

  it('AC-T10: same number of Text nodes and buttons as before', async () => {
    await mount(INVITE);
    expect(countTexts()).toBe(BASELINE.pending);
    expect(screen.UNSAFE_getAllByType(TouchableOpacity)).toHaveLength(BASELINE.pressables);
  });

  it('AC-T10: accepted and error states have the same number of Text nodes as before', async () => {
    await mount({ ...INVITE, status: 'accepted' });
    expect(countTexts()).toBe(BASELINE.accepted);
  });

  it('AC-T10: error state', async () => {
    await mount(null, { fail: true });
    expect(countTexts()).toBe(BASELINE.error);
  });
});
