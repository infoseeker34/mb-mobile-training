import React from 'react';
import { StyleSheet } from 'react-native';
import { render, screen } from '@testing-library/react-native';
import LoginScreen from '../LoginScreen';
import SignUpScreen from '../SignUpScreen';

jest.mock('../../../contexts/AuthContext', () => ({
  useAuth: () => ({ login: jest.fn(), isLoading: false, register: jest.fn(), signUp: jest.fn() }),
}));

const isBundled = (source) => !(source && typeof source === 'object' && 'uri' in source && /^https?:/.test(source.uri));

describe('Full Steam branding on auth screens', () => {
  it('AC-2: sign-in title, button and help text say Full Steam', () => {
    render(<LoginScreen navigation={{ navigate: jest.fn() }} />);
    expect(screen.getByText('Full Steam')).toBeTruthy();
    expect(screen.getByText('Login to Full Steam')).toBeTruthy();
    expect(screen.getByText('Use your Full Steam account to sign in')).toBeTruthy();
    expect(screen.getByText('Level up!')).toBeTruthy();
    expect(screen.getByText('Create an Account')).toBeTruthy();
  });

  it('AC-3: sign-up subtitle reads Join Full Steam', () => {
    render(<SignUpScreen navigation={{ navigate: jest.fn() }} />);
    expect(screen.getByText('Join Full Steam')).toBeTruthy();
  });

  it('AC-7: the sign-in title is exposed to screen readers as Full Steam', () => {
    render(<LoginScreen navigation={{ navigate: jest.fn() }} />);
    expect(screen.getByText('Full Steam').props.accessibilityLabel ?? 'Full Steam').toBe('Full Steam');
  });

  it('AC-11/AC-13/AC-15: sign-in shows the bundled mascot (>=120pt tall) described as Full Steam', () => {
    render(<LoginScreen navigation={{ navigate: jest.fn() }} />);
    const mascot = screen.getByLabelText('Full Steam', { exact: true, hidden: true });
    const img = screen.UNSAFE_getAllByType(require('react-native').Image)[0];
    expect(isBundled(img.props.source)).toBe(true);
    expect(img.props.accessibilityLabel).toBe('Full Steam');
    expect(StyleSheet.flatten(img.props.style).height).toBeGreaterThanOrEqual(120);
    expect(mascot).toBeTruthy();
  });
});
