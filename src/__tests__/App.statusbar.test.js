import React from 'react';
import { render, act } from '@testing-library/react-native';

const mockStatusBar = jest.fn(() => null);
jest.mock('expo-font', () => ({ useFonts: () => [true, null] }));
jest.mock('expo-splash-screen', () => ({
  preventAutoHideAsync: jest.fn().mockResolvedValue(true),
  hideAsync: jest.fn().mockResolvedValue(true),
}));
jest.mock('expo-status-bar', () => ({ StatusBar: (p) => mockStatusBar(p) }));
jest.mock('../contexts/AuthContext', () => ({ AuthProvider: ({ children }) => children }));
jest.mock('../contexts/BrandThemeContext', () => ({ BrandThemeProvider: ({ children }) => children }));
jest.mock('../navigation/AppNavigator', () => () => null);

describe('App status bar', () => {
  it('AC-2: the status bar is always light content, whatever the system setting', async () => {
    const App = require('../../App').default;
    render(<App />);
    await act(async () => {});
    expect(mockStatusBar).toHaveBeenCalled();
    mockStatusBar.mock.calls.forEach(([p]) => expect(p.style).toBe('light'));
  });
});
