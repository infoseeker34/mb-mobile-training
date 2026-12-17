/**
 * @jest-timezone America/Chicago
 */

import React from 'react';
import { StyleSheet } from 'react-native';
import { render, screen, fireEvent, act } from '@testing-library/react-native';
import { Ionicons } from '@expo/vector-icons';
import Glyph from '../../../components/common/Glyph';
import CalendarScreen, { getEventStyle } from '../CalendarScreen';
import assignmentApi from '../../../services/api/assignmentApi';
import Colors from '../../../constants/Colors';
import { FONT_FAMILY } from '../../../constants/Typography';
import { contrastRatio } from '../../../services/utils/contrast';

jest.mock('../../../services/api/assignmentApi', () => ({ __esModule: true, default: { getUserAssignments: jest.fn() } }));
jest.mock('../../../contexts/AuthContext', () => ({ useAuth: () => ({ user: { userId: 'me', role: 'player' } }) }));
jest.mock('@react-navigation/native', () => ({ useFocusEffect: () => {} }));
jest.mock('expo-linear-gradient', () => ({ LinearGradient: 'LinearGradient' }));
const PURPLE = '#8b5cf6';
jest.mock('../../../contexts/BrandThemeContext', () => ({ useBrandColors: () => ({ primary: '#8b5cf6' }) }));

const flat = (el) => StyleSheet.flatten(el.props.style) || {};
const style = (text) => flat(screen.getAllByText(text)[0]);
// the nearest ancestor (or self) that sets `key`
const up = (el, key) => {
  let n = el;
  while (n && flat(n)[key] === undefined) n = n.parent;
  return n ? flat(n)[key] : undefined;
};
const countTexts = () => screen.UNSAFE_getAllByType('Text').length;
const icons = () => screen.UNSAFE_getAllByType(Ionicons);
const iconNamed = (name) => icons().find((i) => i.props.name === name);

// Tuesday 15 Dec 2026, 20:00 in Chicago: already Wednesday in UTC, so the local and UTC dates differ.
const NOW = '2026-12-16T02:00:00.000Z';

// An assignment `days` from the device's local today at NOW (the pinned clock, so the data and the screen
// agree on "today" whatever the real date). Its day is the UTC date of `startDate` (TD P2.30), so build
// that date from the local calendar date, never from `toISOString()` of a local time.
const at = (days) => {
  const d = new Date(NOW);
  d.setDate(d.getDate() + days);
  const pad = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T15:00:00.000Z`;
};
const TEAM = { assignmentId: 't1', programName: 'Team passing', isRecurring: false, assignmentType: 'team', status: 'active', teamId: 'tm1', teamName: 'U12 Blue', assignedByName: 'Coach Dana', isAllDay: true, startDate: at(1), duration: 30 };
const PERSONAL = { assignmentId: 'p1', programName: 'Solo dribbling', isRecurring: false, assignmentType: 'personal', status: 'active', isAllDay: true, startDate: at(2), duration: 20 };
const DONE = { assignmentId: 'd1', programName: 'Wrist shots', isRecurring: true, recurrenceFrequency: 'daily', endDate: at(3), assignmentType: 'team', status: 'active', teamId: 'tm1', teamName: 'U12 Blue', isAllDay: true, startDate: at(0), completedDates: [at(1).split('T')[0]], duration: 15 };

const mount = async (assignments = [TEAM, PERSONAL, DONE]) => {
  assignmentApi.getUserAssignments.mockResolvedValue(assignments);
  const r = render(<CalendarScreen navigation={{ navigate: jest.fn() }} />);
  await act(async () => {});
  return r;
};

beforeEach(() => {
  expect(new Date(NOW).getDate()).not.toBe(new Date(NOW).getUTCDate());
  jest.useFakeTimers({
    now: new Date(NOW),
    doNotFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval', 'setImmediate', 'clearImmediate', 'nextTick', 'queueMicrotask'],
  });
  jest.spyOn(console, 'log').mockImplementation(() => {});
  jest.spyOn(console, 'error').mockImplementation(() => {});
});
afterEach(() => {
  jest.useRealTimers();
  jest.restoreAllMocks();
});

const textPairs = () => {
  const out = [];
  screen.UNSAFE_getAllByType('Text').forEach((t) => {
    const s = flat(t);
    const bg = up(t, 'backgroundColor');
    if (/ionicons/i.test(String(s.fontFamily))) return; // icon glyphs are not text
    if (typeof s.color === 'string' && typeof bg === 'string' && s.color.startsWith('#') && bg.startsWith('#')) {
      out.push({ fg: s.color, bg, size: s.fontSize || 14, text: [].concat(t.props.children).join('') });
    }
  });
  return out;
};

describe('Calendar: dark theme (BR-S7 AC-1)', () => {
  it('AC-1: Coal Black screen, flat Coal Black header, Steam White title', async () => {
    await mount();
    expect(screen.UNSAFE_queryAllByType('LinearGradient')).toHaveLength(0);
    expect(up(screen.getByText('Calendar'), 'backgroundColor')).toBe(Colors.background);
    expect(style('Calendar').color).toBe(Colors.text);
  });

  it('AC-1: event cards are Iron with Steam White titles and Steam Grey details', async () => {
    await mount();
    expect(up(screen.getByText('Team passing'), 'backgroundColor')).toBe(Colors.card);
    expect(style('Team passing').color).toBe(Colors.text);
    expect(style(' 30 min').color).toBe(Colors.textSecondary);
    expect(style(' U12 Blue').color).toBe(Colors.textSecondary);
    expect(style(' by Coach Dana').color).toBe(Colors.textSecondary);
  });

  it('AC-1: header buttons are Iron with a Smoke border and Steam White icons (no translucent white)', async () => {
    await mount();
    const refresh = iconNamed('refresh');
    expect(refresh.props.color).toBe(Colors.text);
    expect(up(refresh, 'backgroundColor')).toBe(Colors.card);
    expect(up(refresh, 'borderColor')).toBe(Colors.border);
    expect(iconNamed('filter').props.color).toBe(Colors.text);
    expect(style('Filter').color).toBe(Colors.text);
  });

  it('AC-1: the Today badge is Firebox Orange with Coal Black text, whatever the org colour', async () => {
    await mount([{ ...TEAM, startDate: at(0) }]);
    expect(up(screen.getByText('Today'), 'backgroundColor')).toBe(Colors.primary);
    expect(style('Today').color).toBe(Colors.onPrimary);
    expect(up(screen.getByText('Today'), 'backgroundColor')).not.toBe(PURPLE);
  });

  it('AC-1: the filter panel is Iron with a Smoke border; chips are Coal Black with Smoke borders', async () => {
    await mount();
    fireEvent.press(screen.getByText('Filter'));
    expect(up(screen.getByText('Event Type'), 'backgroundColor')).toBe(Colors.card);
    expect(up(screen.getByText('Event Type'), 'borderColor')).toBe(Colors.border);
    expect(style('Event Type').color).toBe(Colors.textSecondary);
    expect(up(screen.getByText('Next Week'), 'backgroundColor')).toBe(Colors.background);
    expect(up(screen.getByText('Next Week'), 'borderColor')).toBe(Colors.border);
    expect(style('Next Week').color).toBe(Colors.text);
  });

  it('AC-1: an active filter chip takes the org colour with Coal Black text; Clear All Filters is a brand button', async () => {
    await mount();
    fireEvent.press(screen.getByText('Filter'));
    fireEvent.press(screen.getByText('Next Week'));
    expect(up(screen.getByText('Next Week'), 'backgroundColor')).toBe(PURPLE);
    expect(style('Next Week').color).toBe(Colors.onPrimary);
    expect(up(screen.getByText('Clear All Filters'), 'backgroundColor')).toBe(PURPLE);
    expect(style('Clear All Filters').color).toBe(Colors.onPrimary);
  });

  it('AC-1: the filter count badge is static Firebox Orange, not Redline or the org colour', async () => {
    await mount();
    fireEvent.press(screen.getByText('Filter'));
    fireEvent.press(screen.getByText('Next Week'));
    expect(up(screen.getByText('1'), 'backgroundColor')).toBe(Colors.primary);
    expect(style('1').color).toBe(Colors.onPrimary);
  });

  it('AC-1: the refresh spinner stays Firebox Orange (not the org colour)', async () => {
    await mount();
    const rc = screen.UNSAFE_getByType(require('react-native').RefreshControl);
    expect(rc.props.tintColor).toBe(Colors.primary);
    expect(rc.props.colors).toEqual([Colors.primary]);
  });

  it('AC-1: error state: Redline text on Coal Black and a brand Retry button', async () => {
    assignmentApi.getUserAssignments.mockRejectedValue(new Error('down'));
    render(<CalendarScreen navigation={{ navigate: jest.fn() }} />);
    await act(async () => {});
    expect(style('down').color).toBe(Colors.error);
    expect(up(screen.getByText('down'), 'backgroundColor')).toBe(Colors.background);
    expect(up(screen.getByText('Retry'), 'backgroundColor')).toBe(PURPLE);
    expect(style('Retry').color).toBe(Colors.onPrimary);
    expect(iconNamed('alert-circle').props.color).toBe(Colors.error);
  });

  it('AC-1: empty state uses Steam Grey on Coal Black', async () => {
    await mount([]);
    expect(style('No HomeWork yet').color).toBe(Colors.textSecondary);
    expect(style('Your coach will add some soon').color).toBe(Colors.textSecondary);
  });

  it('AC-1: a done item keeps a Signal Green check', async () => {
    await mount();
    expect(iconNamed('checkmark-circle').props.color).toBe(Colors.success);
  });
});

describe('Calendar: item type colours (BR-S7 AC-4)', () => {
  it('AC-4: team items Firebox Orange, personal Steam Grey, events Smoke, none blue', () => {
    expect(getEventStyle('team').color).toBe(Colors.primary);
    expect(getEventStyle('training').color).toBe(Colors.textSecondary);
    expect(getEventStyle('event').color).toBe(Colors.border);
    ['team', 'training', 'event', 'other'].forEach((t) => {
      expect(getEventStyle(t).color).not.toMatch(/^#(3b82f6|1e40af|dbeafe|0b3d91)$/i);
    });
  });

  it('AC-4: listed items show those colours on icon and type badge; the org colour never recolours them', async () => {
    await mount();
    const team = screen.UNSAFE_getAllByType(Glyph).find((g) => g.props.name === 'homework');
    const personal = icons().find((i) => i.props.name === 'barbell');
    expect(team.props.color).toBe(Colors.primary);
    expect(personal.props.color).toBe(Colors.textSecondary);
    // Small orange text sits on Coal Black, never Iron
    const teamBadge = screen.getAllByText('HomeWork').find((t) => flat(t).color === Colors.primary);
    expect(up(teamBadge, 'backgroundColor')).toBe(Colors.background);
    const personalBadge = screen.getAllByText('My plan').find((t) => flat(t).color === Colors.textSecondary);
    expect(up(personalBadge, 'backgroundColor')).toBe(Colors.background);
    icons().forEach((i) => expect(i.props.color).not.toBe(PURPLE));
  });
});

describe('Calendar: contrast (BR-S7 AC-9)', () => {
  it('AC-6: every text/background pair on the list, filter panel and error state meets AA', async () => {
    await mount();
    fireEvent.press(screen.getByText('Filter'));
    fireEvent.press(screen.getByText('Next Week'));
    const pairs = textPairs();
    expect(pairs.length).toBeGreaterThan(15);
    pairs.forEach(({ fg, bg, size, text }) => {
      expect({ text, ratio: contrastRatio(fg, bg) >= (size >= 24 ? 3 : 4.5) }).toEqual({ text, ratio: true });
    });
  });
});

describe('Calendar: type roles (BR-S4 AC-1)', () => {
  it('AC-8: the title is Display; day headers, badges and chips are Label; sentences are Body', async () => {
    await mount();
    expect(style('Calendar').fontFamily).toBe(FONT_FAMILY.display);
    expect(style('Calendar').textTransform).toBe('uppercase');
    expect(style('Team passing').fontFamily).toBe(FONT_FAMILY.label);
    expect(style('Tomorrow').fontFamily).toBe(FONT_FAMILY.label);
    expect(style('Filter').fontFamily).toBe(FONT_FAMILY.label);
    expect(style(' 30 min').fontFamily).toBe(FONT_FAMILY.body);
    expect(screen.getAllByText('HomeWork').some((t) => flat(t).fontFamily === FONT_FAMILY.label)).toBe(true);
    fireEvent.press(screen.getByText('Filter'));
    expect(style('Event Type').fontFamily).toBe(FONT_FAMILY.label);
    expect(style('Next Week').fontFamily).toBe(FONT_FAMILY.label);
  });

  it('AC-8: the month under the title is Body', async () => {
    await mount();
    const month = new Date().toLocaleDateString('en-US', { month: 'long', year: 'numeric' });
    expect(style(month).fontFamily).toBe(FONT_FAMILY.body);
  });
});

describe('Calendar: structure is unchanged (AC-T10)', () => {
  // Numbers measured on develop before the reskin (icon glyphs render as Text too).
  it('AC-T10: same Text nodes, buttons and sections as before the reskin', async () => {
    await mount();
    // 5 team items each swapped an Ionicons glyph (a Text node) for an SVG Glyph: 72 -> 67, 84 -> 79.
    expect(screen.getAllByText('HomeWork')).toHaveLength(5);
    expect(countTexts()).toBe(67);
    expect(screen.UNSAFE_getAllByType(require('react-native').TouchableOpacity)).toHaveLength(8);
    fireEvent.press(screen.getByText('Filter'));
    expect(countTexts()).toBe(79);
    expect(screen.UNSAFE_getAllByType(require('react-native').TouchableOpacity)).toHaveLength(15);
  });
});
