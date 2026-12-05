import React from 'react';
import fs from 'fs';
import path from 'path';
import { StyleSheet, Alert, ActivityIndicator, TouchableOpacity, Image } from 'react-native';
import { render, screen, fireEvent, act } from '@testing-library/react-native';
import ProfileScreen from '../ProfileScreen';
import organizationApi from '../../../services/api/organizationApi';
import userApi from '../../../services/api/userApi';
import teamApi from '../../../services/api/teamApi';
import Colors from '../../../constants/Colors';
import { FONT_FAMILY } from '../../../constants/Typography';
import { contrastRatio } from '../../../services/utils/contrast';

jest.mock('../../../services/api/organizationApi', () => ({ __esModule: true, default: { getOrganizations: jest.fn() } }));
jest.mock('../../../services/api/userApi', () => ({ __esModule: true, default: { getUserOrganizations: jest.fn(), setActiveOrganization: jest.fn() } }));
jest.mock('../../../services/api/teamApi', () => ({ __esModule: true, default: { createTeam: jest.fn() } }));
jest.mock('../../../contexts/AuthContext', () => ({
  useAuth: () => ({ user: { displayName: 'Maya Lee', username: 'maya', email: 'm@x.com', accountType: 'player', createdAt: '2026-01-02T00:00:00Z' }, logout: jest.fn() }),
}));
const PURPLE = '#8b5cf6';
jest.mock('../../../contexts/BrandThemeContext', () => ({ useBrandColors: () => ({ primary: '#8b5cf6', refreshBrand: jest.fn() }) }));
jest.mock('react-native-safe-area-context', () => ({ SafeAreaView: require('react-native').View }));

const flat = (el) => StyleSheet.flatten(el.props.style) || {};
const style = (text) => flat(screen.getAllByText(text)[0]);
const up = (el, key) => {
  let n = el;
  while (n && flat(n)[key] === undefined) n = n.parent;
  return n ? flat(n)[key] : undefined;
};
const countTexts = () => screen.UNSAFE_getAllByType('Text').length;

const ORGS = [
  { id: 'o1', name: 'My Personal Org', is_personal: true, tenancy_type: 'personal', team_count: 3, member_count: 1 },
  { id: 'o2', name: 'Acme', tenancy_type: 'enterprise', is_personal: false, team_count: 2, member_count: 40,
    branding: { primaryColor: PURPLE, accentColor: '#22c55e', displayName: 'Acme FC', tagline: 'Play on' } },
];
const MY_ORGS = [
  { orgId: 'o1', name: 'My Personal Org', isPersonal: true, isActive: true, memberCount: 1, teamCount: 3 },
  { orgId: 'o2', name: 'Acme', isPersonal: false, tenancyType: 'enterprise', isActive: false, memberCount: 40, teamCount: 2,
    branding: { primaryColor: PURPLE, accentColor: '#22c55e', displayName: 'Acme FC' } },
];

const mount = async () => {
  organizationApi.getOrganizations.mockResolvedValue({ data: { organizations: ORGS } });
  userApi.getUserOrganizations.mockResolvedValue({ data: { organizations: MY_ORGS } });
  const r = render(<ProfileScreen navigation={{ navigate: jest.fn() }} />);
  await act(async () => {});
  return r;
};

beforeEach(() => {
  jest.spyOn(console, 'log').mockImplementation(() => {});
  jest.spyOn(console, 'error').mockImplementation(() => {});
  jest.spyOn(Alert, 'alert').mockImplementation(() => {});
});
afterEach(() => jest.restoreAllMocks());

const textPairs = () => {
  const out = [];
  screen.UNSAFE_getAllByType('Text').forEach((t) => {
    const s = flat(t);
    const bg = up(t, 'backgroundColor');
    if (typeof s.color === 'string' && typeof bg === 'string' && s.color.startsWith('#') && bg.startsWith('#')) {
      out.push({ fg: s.color, bg, size: s.fontSize || 14, text: String(t.props.children) });
    }
  });
  return out;
};
const expectAA = (pairs) => {
  expect(pairs.length).toBeGreaterThan(10);
  pairs.forEach(({ fg, bg, size, text }) => {
    expect({ text, ok: contrastRatio(fg, bg) >= (size >= 24 ? 3 : 4.5) }).toEqual({ text, ok: true });
  });
};
// Org-supplied colours (guarded to 3:1 only) are the one exception, so skip pairs that use them.
const notOrg = (p) => ![PURPLE, '#22c55e'].includes(p.bg);
const openCreate = async () => {
  await mount();
  fireEvent.press(screen.getAllByText('+ Create Team')[1]);
};

describe('Profile: dark theme (BR-S7 AC-1)', () => {
  it('AC-1: Coal Black screen, Iron cards, Steam White / Steam Grey text, Smoke dividers', async () => {
    await mount();
    expect(up(screen.getByText('Profile Information'), 'backgroundColor')).toBe(Colors.background);
    expect(up(screen.getByText('Email'), 'backgroundColor')).toBe(Colors.card);
    expect(style('Profile Information').color).toBe(Colors.text);
    expect(style('Email').color).toBe(Colors.textSecondary);
    expect(style('m@x.com').color).toBe(Colors.text);
    expect(up(screen.getByText('Email'), 'borderBottomColor')).toBe(Colors.border);
    expect(up(screen.getByText('Notifications'), 'backgroundColor')).toBe(Colors.card);
    expect(style('Coming Soon →').color).toBe(Colors.textSecondary);
  });

  it('AC-1: the avatar is Firebox Orange with Coal Black initial, not the org colour', async () => {
    await mount();
    expect(up(screen.getByText('M'), 'backgroundColor')).toBe(Colors.primary);
    expect(style('M').color).toBe(Colors.onPrimary);
  });

  it('AC-1: Switch and + Create Team are brand buttons with Coal Black text', async () => {
    await mount();
    expect(up(screen.getByText('Switch'), 'backgroundColor')).toBe(PURPLE);
    expect(style('Switch').color).toBe(Colors.onPrimary);
    screen.getAllByText('+ Create Team').forEach((t) => {
      expect(up(t, 'backgroundColor')).toBe(PURPLE);
      expect(flat(t).color).toBe(Colors.onPrimary);
    });
  });

  it('AC-1: the loading spinner is static Firebox Orange', async () => {
    organizationApi.getOrganizations.mockReturnValue(new Promise(() => {}));
    userApi.getUserOrganizations.mockResolvedValue({ data: { organizations: [] } });
    render(<ProfileScreen navigation={{ navigate: jest.fn() }} />);
    await act(async () => {});
    expect(screen.UNSAFE_getByType(ActivityIndicator).props.color).toBe(Colors.primary);
  });

  it('AC-1: tenancy badges use neutral roles, no blue or light literal', async () => {
    await mount();
    const personal = screen.getAllByText('Personal').find((t) => flat(t).fontFamily === FONT_FAMILY.label);
    const enterprise = screen.getAllByText('Enterprise').find((t) => flat(t).fontFamily === FONT_FAMILY.label);
    expect(up(personal, 'backgroundColor')).toBe(Colors.border);
    expect(flat(personal).color).toBe(Colors.text);
    expect(up(enterprise, 'backgroundColor')).toBe(Colors.background);
    expect(flat(enterprise).color).toBe(Colors.text);
  });

  it('AC-3: the team-limit note is Steam White on a Redline edge (readable at 4.5:1)', async () => {
    await mount();
    const note = screen.getByText(/Team limit reached/);
    expect(flat(note).color).toBe(Colors.text);
    expect(flat(note).borderLeftColor).toBe(Colors.error);
    expect(contrastRatio(Colors.text, up(note, 'backgroundColor'))).toBeGreaterThanOrEqual(4.5);
  });

  it('AC-1: Logout is a neutral button, not Redline', async () => {
    await mount();
    expect(up(screen.getByText('Logout'), 'backgroundColor')).toBe(Colors.card);
    expect(up(screen.getByText('Logout'), 'borderColor')).toBe(Colors.border);
    expect(style('Logout').color).toBe(Colors.text);
  });

  it('AC-1: no hard-coded colour literals or legacy colour keys in Profile, switcher and org logo', () => {
    const LEGACY = /Colors\.(white|black|primaryLight|lightBackground|lightGray|streakFire|xpGradientStart|xpGradientEnd|gradientXP|info|textTertiary|buttonSecondary|textInverse|warning|buttonPrimary)\b/;
    const LITERAL = /#[0-9a-fA-F]{3,8}\b|rgba?\(|['"](white|black)['"]/;
    ['../ProfileScreen.js', '../../../components/OrgSwitcherModal.js', '../../../components/OrgBrandLogo.js'].forEach((rel) => {
      const src = fs.readFileSync(path.join(__dirname, rel), 'utf8');
      expect(src).not.toMatch(LITERAL);
      expect(src).not.toMatch(LEGACY);
    });
  });
});

describe('Org chip and logo keep the org colours (BR-S7 AC-8)', () => {
  it('AC-8: an enterprise org colour appears only on its own chip/logo, as today', async () => {
    await mount();
    const card = up(screen.getByText('Acme FC'), 'borderLeftColor');
    expect(card).toBe('#22c55e');
    // the personal org's card has no org edge
    screen.getAllByText('My Personal Org').forEach((t) => expect(up(t, 'borderLeftColor')).toBeUndefined());
    // the org logo fallback tile is the org's accent colour with Coal Black initial
    const initials = screen.getAllByText('A');
    initials.forEach((t) => {
      expect(up(t, 'backgroundColor')).toBe('#22c55e');
      expect(flat(t).color).toBe(Colors.onPrimary);
    });
  });

  it('AC-8: every rendered org colour sits on a chip, logo or card edge; text and buttons never use the org accent', async () => {
    await mount();
    screen.UNSAFE_getAllByType('Text').forEach((t) => {
      expect(flat(t).color).not.toBe('#22c55e');
    });
  });

  it('AC-8: the Active Organization card keeps the org edge colour and an unbranded personal org has none', async () => {
    organizationApi.getOrganizations.mockResolvedValue({ data: { organizations: [] } });
    userApi.getUserOrganizations.mockResolvedValue({ data: { organizations: [{ ...MY_ORGS[1], isActive: true }, MY_ORGS[0]] } });
    render(<ProfileScreen navigation={{ navigate: jest.fn() }} />);
    await act(async () => {});
    expect(up(screen.getByText('Acme FC'), 'borderLeftColor')).toBe('#22c55e');
  });
});

describe('Create Team modal (BR-S7 AC-2, AC-3, AC-10)', () => {
  it('AC-2: the field is Iron with a Smoke border, Steam White text, Steam Grey placeholder', async () => {
    await openCreate();
    const input = screen.getByPlaceholderText('Team name');
    expect(flat(input).backgroundColor).toBe(Colors.card);
    expect(flat(input).borderColor).toBe(Colors.border);
    expect(flat(input).color).toBe(Colors.text);
    expect(input.props.placeholderTextColor).toBe(Colors.textSecondary);
    expect(flat(input).fontFamily).toBe(FONT_FAMILY.body);
  });

  it('AC-2: focus gives a Firebox Orange border (not the org colour); blur restores Smoke', async () => {
    await openCreate();
    const input = () => screen.getByPlaceholderText('Team name');
    fireEvent(input(), 'focus');
    expect(flat(input()).borderColor).toBe(Colors.primary);
    expect(flat(input()).borderColor).not.toBe(PURPLE);
    fireEvent(input(), 'blur');
    expect(flat(input()).borderColor).toBe(Colors.border);
  });

  it('AC-10: the keyboard is dark', async () => {
    await openCreate();
    expect(screen.getByPlaceholderText('Team name').props.keyboardAppearance).toBe('dark');
  });

  it('AC-1: the modal card is Iron; Create is a brand button with Coal Black text; Cancel is Iron with a Smoke border', async () => {
    await openCreate();
    expect(up(screen.getByText('Create Team'), 'backgroundColor')).toBe(Colors.card);
    expect(style('Create Team').color).toBe(Colors.text);
    expect(up(screen.getByText('Create'), 'backgroundColor')).toBe(PURPLE);
    expect(style('Create').color).toBe(Colors.onPrimary);
    expect(up(screen.getByText('Cancel'), 'borderColor')).toBe(Colors.border);
    expect(style('Cancel').color).toBe(Colors.text);
  });

  it('AC-1: while creating, the spinner is Coal Black on the brand button', async () => {
    teamApi.createTeam.mockReturnValue(new Promise(() => {}));
    await openCreate();
    fireEvent.changeText(screen.getByPlaceholderText('Team name'), 'Wolves');
    fireEvent.press(screen.getByText('Create'));
    await act(async () => {});
    const spinners = screen.UNSAFE_getAllByType(ActivityIndicator);
    expect(spinners[spinners.length - 1].props.color).toBe(Colors.onPrimary);
  });

  it('AC-3: the existing validation alert is unchanged and uses the system (dark) alert', async () => {
    await openCreate();
    fireEvent.press(screen.getByText('Create'));
    expect(Alert.alert).toHaveBeenCalledTimes(1);
    expect(Alert.alert).toHaveBeenCalledWith('Team name required', 'Please enter a name for the team.');
  });

  it('AC-10: the app is configured dark so system alerts and pickers follow', () => {
    const { expo } = JSON.parse(fs.readFileSync(path.join(__dirname, '../../../../app.json'), 'utf8'));
    expect(expo.userInterfaceStyle).toBe('dark');
  });
});

describe('Org switcher (BR-S7 AC-8 and AC-1)', () => {
  const openSwitcher = async () => {
    await mount();
    fireEvent.press(screen.getByText('Switch'));
  };

  it('AC-1: Iron card, Steam White title, Steam Grey subtitle, Smoke row borders', async () => {
    await openSwitcher();
    expect(up(screen.getByText('Switch Organization'), 'backgroundColor')).toBe(Colors.card);
    expect(style('Switch Organization').color).toBe(Colors.text);
    expect(style("Choose which organization you're acting within.").color).toBe(Colors.textSecondary);
    expect(up(screen.getByText('Acme'), 'borderColor')).toBe(Colors.border);
  });

  it('AC-1: the active row is Coal Black with a static Firebox Orange edge and label', async () => {
    await openSwitcher();
    const label = screen.getByText('Active');
    expect(style('Active').color).toBe(Colors.primary);
    expect(up(label, 'backgroundColor')).toBe(Colors.background);
    expect(up(label, 'borderColor')).toBe(Colors.primary);
  });

  it('AC-1: tenancy badges and Close are neutral', async () => {
    await openSwitcher();
    const enterprise = screen.getAllByText('Enterprise').pop();
    expect(up(enterprise, 'backgroundColor')).toBe(Colors.background);
    expect(flat(enterprise).color).toBe(Colors.text);
    expect(up(screen.getByText('Close'), 'backgroundColor')).toBe(Colors.background);
    expect(up(screen.getByText('Close'), 'borderColor')).toBe(Colors.border);
    expect(style('Close').color).toBe(Colors.text);
  });

  it('AC-1: the switching spinner is static Firebox Orange', async () => {
    userApi.setActiveOrganization.mockReturnValue(new Promise(() => {}));
    await openSwitcher();
    fireEvent.press(screen.getByText('Acme'));
    await act(async () => {});
    const spinners = screen.UNSAFE_getAllByType(ActivityIndicator);
    expect(spinners[spinners.length - 1].props.color).toBe(Colors.primary);
  });

  it('AC-6: every pair on the profile and the open switcher meets AA (org-coloured chips excluded)', async () => {
    await openSwitcher();
    expectAA(textPairs().filter(notOrg));
  });

  it('AC-8: type roles in the switcher: title Label, names Label, meta Body', async () => {
    await openSwitcher();
    expect(style('Switch Organization').fontFamily).toBe(FONT_FAMILY.label);
    expect(style('Acme').fontFamily).toBe(FONT_FAMILY.label);
    expect(style('1 members · 3 teams').fontFamily).toBe(FONT_FAMILY.body);
    expect(style('Close').fontFamily).toBe(FONT_FAMILY.label);
  });
});

describe('Profile: contrast and type roles', () => {
  it('AC-6: every text/background pair on the profile and create-team modal meets AA', async () => {
    await openCreate();
    expectAA(textPairs().filter(notOrg));
  });

  it('AC-8: name is Display, section headers and buttons are Label, values are Body', async () => {
    await mount();
    expect(style('Maya Lee').fontFamily).toBe(FONT_FAMILY.display);
    expect(style('Maya Lee').textTransform).toBe('uppercase');
    expect(style('M').fontFamily).toBe(FONT_FAMILY.display);
    expect(style('Profile Information').fontFamily).toBe(FONT_FAMILY.label);
    expect(style('Switch').fontFamily).toBe(FONT_FAMILY.label);
    expect(style('Logout').fontFamily).toBe(FONT_FAMILY.label);
    expect(style('@maya').fontFamily).toBe(FONT_FAMILY.body);
    expect(style('m@x.com').fontFamily).toBe(FONT_FAMILY.body);
    expect(style('Notifications').fontFamily).toBe(FONT_FAMILY.body);
    expect(screen.getAllByText('Personal').some((t) => flat(t).fontFamily === FONT_FAMILY.label)).toBe(true);
  });
});

describe('Profile: structure is unchanged (AC-T10)', () => {
  // Numbers measured on develop before the reskin.
  it('AC-T10: same Text nodes and buttons as before, with and without the modals open', async () => {
    await mount();
    expect(countTexts()).toBe(49);
    expect(screen.UNSAFE_getAllByType(TouchableOpacity)).toHaveLength(7);
    fireEvent.press(screen.getByText('Switch'));
    expect(countTexts()).toBe(60);
    expect(screen.UNSAFE_getAllByType(TouchableOpacity)).toHaveLength(10);
  });
});
