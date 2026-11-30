import React from 'react';
import { render, screen, fireEvent, waitFor, within } from '@testing-library/react-native';
import HomeScreen from '../HomeScreen';
import teamActivityApi from '../../../services/api/teamActivityApi';

jest.mock('../../../services/api/teamActivityApi', () => ({
  __esModule: true,
  default: {
    getUserTeamsIncompleteAssignments: jest.fn(),
    sendNudge: jest.fn(),
    getUserTeamsActivityFeed: jest.fn(),
    celebrateActivity: jest.fn(),
  },
}));
jest.mock('../../../services/api/progressApi', () => ({
  __esModule: true,
  default: { getPlayerProgress: jest.fn(), getStreakData: jest.fn() },
}));
jest.mock('../../../services/api/teamApi', () => ({
  __esModule: true,
  default: { getTeams: jest.fn() },
}));
jest.mock('../../../contexts/AuthContext', () => ({
  useAuth: () => ({ user: { userId: 'me', role: 'player' } }),
}));
jest.mock('../../../contexts/BrandThemeContext', () => ({
  useBrandColors: () => ({ primary: '#123456' }),
}));
jest.mock('../../../components/home/NextTrainingWidget', () => () => null);
jest.mock('../../../components/home/TeamStatusWidget', () => () => null);
jest.mock('expo-linear-gradient', () => ({ LinearGradient: 'LinearGradient' }));

const F = [
  { assignmentId: 'A', userId: 'u1', userName: 'Uma', teamName: 'Hawks', programName: 'Speed', daysOverdue: 0 },
  { assignmentId: 'A', userId: 'u2', userName: 'Ben', teamName: 'Hawks', programName: 'Speed', daysOverdue: 0 },
  { assignmentId: 'B', userId: 'u1', userName: 'Uma', teamName: 'Hawks', programName: 'Agility', daysOverdue: 2 },
];

// The card containing the name + program text; walk up from the program label to the card.
const card = (name, program) => {
  const cards = screen.getAllByText('Hasn\'t completed today\'s plan').map(n => {
    let p = n;
    while (p && !within(p).queryByText(/Send Nudge|Nudged/)) p = p.parent;
    return p;
  });
  return cards.find(c => within(c).queryByText(name) && within(c).queryByText(program));
};

describe('HomeScreen incomplete-assignment cards', () => {
  let errorSpy;
  beforeEach(() => {
    errorSpy = jest.spyOn(console, 'error').mockImplementation(() => {});
    jest.spyOn(console, 'log').mockImplementation(() => {});
    global.alert = jest.fn();
    teamActivityApi.getUserTeamsIncompleteAssignments.mockResolvedValue(F);
    teamActivityApi.getUserTeamsActivityFeed.mockResolvedValue([]);
    teamActivityApi.sendNudge.mockReset().mockResolvedValue({});
    require('../../../services/api/progressApi').default.getPlayerProgress.mockResolvedValue({});
    require('../../../services/api/progressApi').default.getStreakData.mockResolvedValue({});
    require('../../../services/api/teamApi').default.getTeams.mockResolvedValue({ teams: [] });
  });
  afterEach(() => jest.restoreAllMocks());

  const open = async () => {
    render(<HomeScreen navigation={{ navigate: jest.fn() }} />);
    await screen.findByText('💪 Motivate Your Team');
  };

  it('AC-1: shows one card per teammate per assignment, with no duplicate-key warning', async () => {
    await open();
    const names = screen.getAllByText(/^(Uma|Ben)$/).map(n => n.props.children);
    expect(names).toEqual(['Uma', 'Ben', 'Uma']);
    expect(screen.getAllByText('👋 Send Nudge')).toHaveLength(3);
    expect(card('Uma', 'Agility')).toBeTruthy();
    expect(within(card('Uma', 'Agility')).getByText('2 days overdue')).toBeTruthy();
    expect(errorSpy.mock.calls.some(c => String(c[0]).includes('same key'))).toBe(false);
  });

  it('AC-2: nudging Ben nudges u2 for A and marks only his card', async () => {
    await open();
    fireEvent.press(within(card('Ben', 'Speed')).getByText('👋 Send Nudge'));
    await waitFor(() => expect(within(card('Ben', 'Speed')).getByText('✓ Nudged!')).toBeTruthy());
    expect(teamActivityApi.sendNudge).toHaveBeenCalledTimes(1);
    expect(teamActivityApi.sendNudge).toHaveBeenCalledWith('u2', 'A');
    expect(within(card('Uma', 'Speed')).getByText('👋 Send Nudge')).toBeTruthy();
    expect(within(card('Uma', 'Agility')).getByText('👋 Send Nudge')).toBeTruthy();
  });

  it('AC-3: a second nudge on Uma Speed sends u1/A and leaves Uma Agility', async () => {
    await open();
    fireEvent.press(within(card('Ben', 'Speed')).getByText('👋 Send Nudge'));
    await waitFor(() => expect(within(card('Ben', 'Speed')).getByText('✓ Nudged!')).toBeTruthy());
    fireEvent.press(within(card('Uma', 'Speed')).getByText('👋 Send Nudge'));
    await waitFor(() => expect(teamActivityApi.sendNudge).toHaveBeenCalledWith('u1', 'A'));
    await waitFor(() => expect(within(card('Uma', 'Speed')).getByText('✓ Nudged!')).toBeTruthy());
    expect(within(card('Uma', 'Agility')).getByText('👋 Send Nudge')).toBeTruthy();
  });

  it('AC-4: a rejected nudge alerts the server message and marks nothing', async () => {
    teamActivityApi.sendNudge.mockRejectedValue({ response: { data: { message: 'Already nudged today' } } });
    await open();
    fireEvent.press(within(card('Ben', 'Speed')).getByText('👋 Send Nudge'));
    await waitFor(() => expect(global.alert).toHaveBeenCalledWith('Already nudged today'));
    expect(screen.queryByText('✓ Nudged!')).toBeNull();
  });

  it('AC-5: an empty feed hides the Motivate Your Team heading', async () => {
    teamActivityApi.getUserTeamsIncompleteAssignments.mockResolvedValue([]);
    render(<HomeScreen navigation={{ navigate: jest.fn() }} />);
    await waitFor(() => expect(teamActivityApi.getUserTeamsIncompleteAssignments).toHaveBeenCalled());
    await waitFor(() => expect(teamActivityApi.getUserTeamsActivityFeed).toHaveBeenCalled());
    expect(screen.queryByText('💪 Motivate Your Team')).toBeNull();
  });
});
