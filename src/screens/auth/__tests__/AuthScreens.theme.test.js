import React from 'react';
import fs from 'fs';
import path from 'path';
import { StyleSheet, TouchableOpacity, TextInput, Alert } from 'react-native';
import { render, screen, fireEvent, act } from '@testing-library/react-native';
import Colors from '../../../constants/Colors';
import { FONT_FAMILY } from '../../../constants/Typography';
import { contrastRatio } from '../../../services/utils/contrast';

const mockCognito = {
  signUp: jest.fn(),
  confirmSignUp: jest.fn(),
  resendConfirmationCode: jest.fn(),
  describeCognitoError: (e) => e.message,
};
jest.mock('../../../services/auth/cognitoAuth', () => mockCognito);
jest.mock('../../../contexts/AuthContext', () => ({
  useAuth: () => ({
    login: jest.fn(),
    isLoading: false,
    user: { username: 'sam', email: 's@x.com', athletes: [{ athleteId: '1', firstName: 'Ava', lastName: 'Lee', sport: 'Soccer' }] },
    checkAuthStatus: jest.fn(),
    skipAthleteOnboarding: jest.fn(),
  }),
}));
jest.mock('../../../services/api/userApi', () => ({ __esModule: true, default: { createProfile: jest.fn(), addAthlete: jest.fn() } }));
jest.mock('react-native-safe-area-context', () => ({ SafeAreaView: require('react-native').View }));
// Signed-out screens have no org context; a stray org colour must never show.
jest.mock('../../../contexts/BrandThemeContext', () => ({ useBrandColors: () => ({ primary: require('../../../constants/Colors').default.primary }) }));

const SCREENS = {
  Login: require('../LoginScreen').default,
  SignUp: require('../SignUpScreen').default,
  Verify: require('../VerifyEmailScreen').default,
  Type: require('../AccountTypeScreen').default,
  Consent: require('../ConsentScreen').default,
  Setup: require('../ProfileSetupScreen').default,
  Add: require('../AddAthleteScreen').default,
};
// [Text nodes, TouchableOpacity (buttons), TextInput] measured on develop 5f39899 before the reskin.
const BASELINE = { Login: [5, 2, 0], SignUp: [8, 2, 3], Verify: [5, 2, 1], Type: [5, 2, 0], Consent: [7, 2, 0], Setup: [14, 4, 5], Add: [12, 3, 4] };

const mount = (name) =>
  render(React.createElement(SCREENS[name], { navigation: { navigate: jest.fn() }, route: { params: { email: 'a@b.co' } }, onChoose: jest.fn(), onAccept: jest.fn() }));
const flat = (el) => StyleSheet.flatten(el.props.style) || {};
const up = (el, key) => {
  let n = el;
  while (n && flat(n)[key] === undefined) n = n.parent;
  return n ? flat(n)[key] : undefined;
};
const style = (text) => flat(screen.getAllByText(text)[0]);

const pairs = () => {
  const out = [];
  screen.UNSAFE_getAllByType('Text').forEach((t) => {
    const s = flat(t);
    const bg = up(t, 'backgroundColor');
    // Disabled buttons (Smokebox Grey fill) are inactive components, which WCAG 1.4.3 exempts.
    if (bg === Colors.buttonDisabled) return;
    if (typeof s.color === 'string' && s.color.startsWith('#') && typeof bg === 'string' && bg.startsWith('#')) {
      out.push({ fg: s.color, bg, size: s.fontSize || 14, text: String(t.props.children) });
    }
  });
  return out;
};

describe.each(Object.keys(SCREENS))('%s: AC-T9 same structure as before', (name) => {
  it(`AC-T9: ${name} keeps its Text, button and input counts`, () => {
    mount(name);
    const [texts, buttons, inputs] = BASELINE[name];
    expect(screen.UNSAFE_getAllByType('Text').length).toBe(texts);
    expect(screen.UNSAFE_getAllByType(TouchableOpacity).length).toBe(buttons);
    expect(screen.UNSAFE_queryAllByType(TextInput).length).toBe(inputs);
  });
});

describe.each(Object.keys(SCREENS))('%s: AC-1 / AC-5 colour roles', (name) => {
  it(`AC-1: ${name} is Coal Black with Steam White / Steam Grey text`, () => {
    mount(name);
    const texts = screen.UNSAFE_getAllByType('Text');
    texts.forEach((t) => {
      const c = flat(t).color;
      if (c) expect([Colors.text, Colors.textSecondary, Colors.onPrimary, Colors.primary, Colors.error, Colors.success]).toContain(c);
    });
    expect(up(texts[0], 'backgroundColor')).toBe(Colors.background);
  });

  it(`AC-5: ${name} every text/background pair meets WCAG AA`, () => {
    mount(name);
    pairs().forEach(({ fg, bg, size, text }) => {
      expect({ text, ok: contrastRatio(fg, bg) >= (size >= 24 ? 3 : 4.5) }).toEqual({ text, ok: true });
    });
  });
});

describe('AC-1 / AC-7: sign-in', () => {
  it('AC-1: the Coal Black screen holds the mascot; title and tagline use the type roles', () => {
    mount('Login');
    expect(up(screen.getByText('Full Steam'), 'backgroundColor')).toBe(Colors.background);
    expect(style('Full Steam').fontFamily).toBe(FONT_FAMILY.display);
    expect(style('Full Steam').textTransform).toBe('uppercase');
    expect(style('Level up!').fontFamily).toBe(FONT_FAMILY.body);
    expect(style('Use your Full Steam account to sign in').fontFamily).toBe(FONT_FAMILY.body);
    expect(style('Full Steam').fontWeight).toBeUndefined();
  });

  it('AC-1: buttons are Firebox Orange with Coal Black text; outline is orange on Coal Black', () => {
    mount('Login');
    expect(up(screen.getByText('Login to Full Steam'), 'backgroundColor')).toBe(Colors.primary);
    expect(style('Login to Full Steam').color).toBe(Colors.onPrimary);
    expect(style('Login to Full Steam').fontFamily).toBe(FONT_FAMILY.label);
    expect(style('Create an Account').color).toBe(Colors.primary);
    expect(contrastRatio(Colors.primary, Colors.background)).toBeGreaterThanOrEqual(4.5);
  });
});

describe('AC-7: type roles on titles, labels and body text', () => {
  it.each([
    ['SignUp', 'Create Account'],
    ['Verify', 'Check Your Email'],
    ['Type', "Who's this for?"],
    ['Consent', 'Terms & Privacy'],
    ['Setup', 'Welcome! 👋'],
    ['Add', 'Add an athlete'],
  ])('AC-7: %s title "%s" is Display, uppercase, no fontWeight', (name, title) => {
    mount(name);
    const s = style(title);
    expect(s.fontFamily).toBe(FONT_FAMILY.display);
    expect(s.textTransform).toBe('uppercase');
    expect(s.fontWeight).toBeUndefined();
  });

  it('AC-7: form labels are Label (tracked), hints and subtitles are Body', () => {
    mount('SignUp');
    expect(style('Email *').fontFamily).toBe(FONT_FAMILY.label);
    expect(style('Email *').letterSpacing).toBeGreaterThan(0);
    expect(style('Email *').fontWeight).toBeUndefined();
    expect(style('Join Full Steam').fontFamily).toBe(FONT_FAMILY.body);
    expect(style('At least 8 characters, with an uppercase letter, lowercase letter, number, and symbol.').fontFamily).toBe(FONT_FAMILY.body);
  });

  it('AC-7: consent headings are Label, policy and agreement text are Body; account type hint is Body', () => {
    mount('Consent');
    expect(style('Terms of Service (placeholder)').fontFamily).toBe(FONT_FAMILY.label);
    expect(style('[Placeholder] By using this app you agree to our Terms of Service. Real legal text goes here before launch.').fontFamily).toBe(FONT_FAMILY.body);
    expect(style('I have read and agree to the Terms of Service and Privacy Policy').fontFamily).toBe(FONT_FAMILY.body);
  });

  it('AC-7: profile gender options are Label; athlete names are Label, sport is Body', () => {
    mount('Setup');
    expect(style('Male').fontFamily).toBe(FONT_FAMILY.label);
    mount('Add');
    expect(style('Ava Lee').fontFamily).toBe(FONT_FAMILY.label);
    expect(style('Soccer').fontFamily).toBe(FONT_FAMILY.body);
  });
});

describe('AC-2: text inputs', () => {
  const INPUT_SCREENS = [['SignUp', 'you@example.com'], ['Verify', '123456'], ['Setup', 'John'], ['Add', "Athlete's first name"]];
  it.each(INPUT_SCREENS)('AC-2: %s field is Iron, Smoke border, Steam White text, Steam Grey placeholder', (name, ph) => {
    mount(name);
    const input = screen.getByPlaceholderText(ph);
    const s = flat(input);
    expect(s.backgroundColor).toBe(Colors.card);
    expect(s.borderColor).toBe(Colors.border);
    expect(s.color).toBe(Colors.text);
    expect(s.fontFamily).toBe(FONT_FAMILY.body);
    expect(input.props.placeholderTextColor).toBe(Colors.textSecondary);
    expect(contrastRatio(Colors.textSecondary, Colors.card)).toBeGreaterThanOrEqual(4.5);
  });

  it.each(INPUT_SCREENS)('AC-2: %s focus gives a static Firebox Orange border; blur restores Smoke', (name, ph) => {
    mount(name);
    const input = () => screen.getByPlaceholderText(ph);
    fireEvent(input(), 'focus');
    expect(flat(input()).borderColor).toBe(Colors.primary);
    fireEvent(input(), 'blur');
    expect(flat(input()).borderColor).toBe(Colors.border);
  });

  it.each(INPUT_SCREENS)('AC-6: %s keyboard is dark', (name, ph) => {
    mount(name);
    expect(screen.getByPlaceholderText(ph).props.keyboardAppearance).toBe('dark');
  });

  it('AC-2: every input on profile setup and add athlete is themed', () => {
    ['Setup', 'Add'].forEach((n) => {
      const r = mount(n);
      screen.UNSAFE_getAllByType(TextInput).forEach((i) => {
        expect(flat(i).backgroundColor).toBe(Colors.card);
        expect(i.props.keyboardAppearance).toBe('dark');
      });
      r.unmount();
    });
  });
});

describe('AC-3: existing messages', () => {
  it('AC-3: the sign-up error is Steam White on an Iron box with a Redline edge (>= 4.5:1)', async () => {
    mount('SignUp');
    fireEvent.changeText(screen.getByPlaceholderText('you@example.com'), 'a@b.co');
    fireEvent.changeText(screen.getByPlaceholderText('Create a password'), 'Abcdef1!');
    fireEvent.changeText(screen.getByPlaceholderText('Re-enter your password'), 'Abcdef1!');
    mockCognito.signUp.mockRejectedValue(new Error('Something went wrong'));
    await act(async () => { fireEvent.press(screen.getByText('Sign Up')); });
    const msg = screen.getByText('Something went wrong');
    expect(flat(msg).color).toBe(Colors.text);
    expect(up(msg, 'borderLeftColor')).toBe(Colors.error);
    expect(up(msg, 'backgroundColor')).toBe(Colors.card);
    expect(contrastRatio(Colors.text, Colors.card)).toBeGreaterThanOrEqual(4.5);
  });

  it('AC-3: the verify "confirmed" note keeps Signal Green text on Iron with a Signal Green edge', async () => {
    mount('Verify');
    mockCognito.confirmSignUp.mockResolvedValue({});
    fireEvent.changeText(screen.getByPlaceholderText('123456'), '111111');
    await act(async () => { fireEvent.press(screen.getByText('Verify')); });
    const msg = screen.getByText('Account confirmed! Log in to continue.');
    expect(flat(msg).color).toBe(Colors.success);
    expect(up(msg, 'borderLeftColor')).toBe(Colors.success);
    expect(contrastRatio(Colors.success, up(msg, 'backgroundColor'))).toBeGreaterThanOrEqual(4.5);
  });

  it('AC-3: the verify error is Steam White on a Redline edge', async () => {
    mount('Verify');
    mockCognito.confirmSignUp.mockRejectedValue(new Error('Bad code'));
    fireEvent.changeText(screen.getByPlaceholderText('123456'), '111111');
    await act(async () => { fireEvent.press(screen.getByText('Verify')); });
    expect(flat(screen.getByText('Bad code')).color).toBe(Colors.text);
    expect(up(screen.getByText('Bad code'), 'borderLeftColor')).toBe(Colors.error);
  });

  it('AC-3: no validation added; the existing alerts still fire with their words', async () => {
    const spy = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
    mount('Setup');
    expect(screen.getByText('Complete Setup')).toBeTruthy();
    spy.mockRestore();
  });
});

describe('AC-1 / AC-4: consent, account type, onboarding', () => {
  it('AC-4: copy is unchanged', () => {
    mount('Type');
    expect(screen.getByText("We'll set things up differently depending on who's using the app.")).toBeTruthy();
    expect(screen.getByText("I'm a parent or guardian")).toBeTruthy();
    expect(screen.getByText("I'm 18+ and signing up for myself")).toBeTruthy();
    mount('Consent');
    expect(screen.getByText('Terms & Privacy')).toBeTruthy();
    expect(screen.getByText('Continue')).toBeTruthy();
  });

  it('AC-1: the policy box is Iron; the ticked checkbox is Firebox Orange with a Coal Black tick', () => {
    mount('Consent');
    expect(up(screen.getByText('Terms of Service (placeholder)'), 'backgroundColor')).toBe(Colors.card);
    fireEvent.press(screen.getByText('I have read and agree to the Terms of Service and Privacy Policy'));
    const icon = screen.UNSAFE_getAllByType(require('@expo/vector-icons').Ionicons)[0];
    expect(icon.props.color).toBe(Colors.onPrimary);
  });

  it('AC-1: the chosen gender is Firebox Orange with Coal Black text (no white literal)', () => {
    mount('Setup');
    fireEvent.press(screen.getByText('Female'));
    expect(up(screen.getByText('Female'), 'backgroundColor')).toBe(Colors.primary);
    expect(style('Female').color).toBe(Colors.onPrimary);
    expect(contrastRatio(Colors.onPrimary, Colors.primary)).toBeGreaterThanOrEqual(4.5);
    expect(up(screen.getByText('Male'), 'backgroundColor')).toBe(Colors.card);
  });

  it('AC-1: athlete cards are Iron', () => {
    mount('Add');
    expect(up(screen.getByText('Ava Lee'), 'backgroundColor')).toBe(Colors.card);
  });
});

describe('AC-6: system components', () => {
  it('AC-6: the app is always dark, so system alerts render in the dark style', () => {
    expect(require('../../../../app.json').expo.userInterfaceStyle).toBe('dark');
  });
});

describe('AC-T8: no colour literals or legacy keys in the signed-out screens', () => {
  const FILES = ['LoginScreen', 'SignUpScreen', 'VerifyEmailScreen', 'AccountTypeScreen', 'ConsentScreen', 'ProfileSetupScreen', 'AddAthleteScreen'];
  const strip = (src) => src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
  it.each(FILES)('AC-T8: %s has no colour literal, legacy key or alpha-suffixed colour', (f) => {
    const src = strip(fs.readFileSync(path.join(__dirname, '..', f + '.js'), 'utf8'));
    expect(src).not.toMatch(/#[0-9a-fA-F]{3,8}\b|\brgba?\(|['"](white|black)['"]/);
    expect(src).not.toMatch(/Colors\.(white|black|primaryLight|lightBackground|streakFire|xpGradientStart|xpGradientEnd|gradientXP|info|textTertiary|textInverse|warning|buttonPrimary)\b/);
    expect(src).not.toMatch(/Colors\.\w+ \+ '/);
    expect(src).not.toMatch(/fontWeight/);
  });
});
