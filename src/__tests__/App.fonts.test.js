/**
 * BR-S4 / P2.1: fonts load while the native splash is held.
 */
import React from 'react';
import { render, act } from '@testing-library/react-native';
import { Text } from 'react-native';

const mockUseFonts = jest.fn();
jest.mock('expo-font', () => ({ useFonts: (...a) => mockUseFonts(...a) }));
jest.mock('expo-splash-screen', () => ({
  preventAutoHideAsync: jest.fn().mockResolvedValue(true),
  hideAsync: jest.fn().mockResolvedValue(true),
}));
jest.mock('expo-status-bar', () => ({ StatusBar: () => null }));
jest.mock('../contexts/AuthContext', () => ({ AuthProvider: ({ children }) => children }));
jest.mock('../contexts/BrandThemeContext', () => ({ BrandThemeProvider: ({ children }) => children }));
jest.mock('../navigation/AppNavigator', () => {
  const { Text } = require('react-native');
  return () => <Text>NAV</Text>;
});

const SplashScreen = require('expo-splash-screen');
const App = require('../../App').default;

beforeEach(() => {
  jest.clearAllMocks();
});

describe('App font loading', () => {
  it('AC-4: holds the native splash at module load and renders no new loading screen', () => {
    jest.isolateModules(() => {
      require('../../App');
    });
    expect(SplashScreen.preventAutoHideAsync).toHaveBeenCalled();
    mockUseFonts.mockReturnValue([false, null]);
    const { queryByText, toJSON } = render(<App />);
    expect(queryByText('NAV')).toBeNull();
    expect(toJSON()).toBeNull();
    expect(SplashScreen.hideAsync).not.toHaveBeenCalled();
  });

  it('AC-4: hides the splash and renders the app once the fonts have loaded', async () => {
    mockUseFonts.mockReturnValue([true, null]);
    const { getByText } = render(<App />);
    await act(async () => {});
    expect(getByText('NAV')).toBeTruthy();
    expect(SplashScreen.hideAsync).toHaveBeenCalledTimes(1);
  });

  it('AC-3: a font error still hides the splash and shows the app (system-font fallback, no new state)', async () => {
    mockUseFonts.mockReturnValue([false, new Error('boom')]);
    const { getByText } = render(<App />);
    await act(async () => {});
    expect(getByText('NAV')).toBeTruthy();
    expect(SplashScreen.hideAsync).toHaveBeenCalledTimes(1);
  });

  it('AC-2: loads exactly the three bundled font files under the role family names', () => {
    mockUseFonts.mockReturnValue([true, null]);
    render(<App />);
    const map = mockUseFonts.mock.calls[0][0];
    expect(Object.keys(map).sort()).toEqual([
      'Barlow-Regular',
      'BarlowCondensed-SemiBold',
      'BigShouldersDisplay-Black',
    ]);
    // bundled via require(), never a URL
    Object.values(map).forEach((v) => expect(typeof v).not.toBe('string'));
  });
});
