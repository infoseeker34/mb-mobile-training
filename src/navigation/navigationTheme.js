/**
 * React Navigation theme: always dark, Coal Black background, so stack
 * transitions never flash white.
 */

import { DarkTheme } from '@react-navigation/native';
import Colors from '../constants/Colors';

export const navigationTheme = {
  ...DarkTheme,
  dark: true,
  colors: {
    ...DarkTheme.colors,
    primary: Colors.primary,
    background: Colors.background,
    card: Colors.card,
    text: Colors.text,
    border: Colors.border,
    notification: Colors.primary,
  },
};

export default navigationTheme;
