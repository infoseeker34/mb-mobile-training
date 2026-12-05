import React from 'react';
import { Image, StyleSheet } from 'react-native';
import { render, screen, act } from '@testing-library/react-native';
import HomeScreen from '../HomeScreen';

jest.mock('@react-navigation/native', () => ({ useNavigation: () => ({ navigate: jest.fn() }) }));
jest.mock('../../../services/api/assignmentApi', () => ({
  __esModule: true,
  default: { getUserAssignments: jest.fn().mockResolvedValue([]) },
}));
jest.mock('../../../services/api/teamActivityApi', () => ({
  __esModule: true,
  default: {
    getUserTeamsIncompleteAssignments: jest.fn().mockResolvedValue([]),
    getUserTeamsActivityFeed: jest.fn().mockResolvedValue([]),
    sendNudge: jest.fn(), celebrateActivity: jest.fn(),
  },
}));
jest.mock('../../../services/api/progressApi', () => ({
  __esModule: true,
  default: { getPlayerProgress: jest.fn().mockResolvedValue({}), getStreakData: jest.fn().mockResolvedValue({}) },
}));
jest.mock('../../../services/api/teamApi', () => ({
  __esModule: true,
  default: { getTeams: jest.fn().mockResolvedValue({ teams: [] }) },
}));
jest.mock('../../../contexts/AuthContext', () => ({
  useAuth: () => ({ user: { userId: 'me', role: 'player', activeOrg: { logoUrl: 'https://example.com/org.png' } } }),
}));
jest.mock('../../../contexts/BrandThemeContext', () => ({
  useBrandColors: () => ({ primary: '#123456' }),
}));
jest.mock('../../../components/home/TeamStatusWidget', () => () => null);
jest.mock('expo-linear-gradient', () => ({ LinearGradient: 'LinearGradient' }));

describe('Home header shows the Full Steam mark', () => {
  beforeEach(() => {
    jest.spyOn(console, 'log').mockImplementation(() => {});
    jest.spyOn(console, 'error').mockImplementation(() => {});
  });
  afterEach(() => jest.restoreAllMocks());

  it('AC-10/AC-13/AC-14/AC-15/AC-16: bundled, labelled, 44-56pt, rounded, even for an org with a logo', async () => {
    render(<HomeScreen navigation={{ navigate: jest.fn() }} />);
    await act(async () => {});
    const imgs = screen.UNSAFE_getAllByType(Image);
    const mark = imgs.find((i) => i.props.accessibilityLabel === 'Full Steam');
    expect(mark).toBeTruthy();
    const style = StyleSheet.flatten(mark.props.style);
    expect(style.width).toBeGreaterThanOrEqual(44);
    expect(style.width).toBeLessThanOrEqual(56);
    expect(style.height).toBe(style.width);
    expect(style.borderRadius).toBeGreaterThan(0);
    expect(JSON.stringify(mark.props.source)).not.toMatch(/https?:/);
    imgs.forEach((i) => expect(JSON.stringify(i.props.source)).not.toMatch(/https?:/));
    expect(screen.getByText('Welcome back,')).toBeTruthy();
  });
});
