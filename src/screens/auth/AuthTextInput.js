/**
 * Themed text input for the signed-out and onboarding forms.
 *
 * Iron field, Smoke border, Steam White text, Steam Grey placeholder, a static
 * Firebox Orange border while focused (never the org colour), dark keyboard.
 */

import React, { useState } from 'react';
import { TextInput, StyleSheet } from 'react-native';
import Colors from '../../constants/Colors';
import Layout from '../../constants/Layout';
import Typography from '../../constants/Typography';

const AuthTextInput = ({ style, onFocus, onBlur, ...rest }) => {
  const [focused, setFocused] = useState(false);
  return (
    <TextInput
      placeholderTextColor={Colors.textSecondary}
      keyboardAppearance="dark"
      {...rest}
      style={[styles.input, style, focused && styles.focused]}
      onFocus={(e) => {
        setFocused(true);
        if (onFocus) onFocus(e);
      }}
      onBlur={(e) => {
        setFocused(false);
        if (onBlur) onBlur(e);
      }}
    />
  );
};

const styles = StyleSheet.create({
  input: {
    ...Typography.body,
    height: Layout.buttonHeight.md,
    borderWidth: 1,
    borderColor: Colors.border,
    borderRadius: Layout.borderRadius.md,
    paddingHorizontal: Layout.spacing.md,
    fontSize: Layout.fontSize.md,
    color: Colors.text,
    backgroundColor: Colors.card,
  },
  focused: {
    borderColor: Colors.primary,
  },
});

export default AuthTextInput;
