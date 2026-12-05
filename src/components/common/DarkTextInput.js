/**
 * The app's text input in the Full Steam dark theme: Iron field, Smoke border, Steam White
 * text, Steam Grey placeholder, and a Firebox Orange border while focused (the org colour is
 * for buttons and the active tab only). Callers pass layout and shape through `style`.
 *
 * `variant="form"` adds the sizing the signed-out and onboarding forms use (button-height field,
 * medium radius, padding and font size). It is not passed on to the native input.
 */
import React, { useState } from 'react';
import { TextInput, StyleSheet } from 'react-native';
import Colors from '../../constants/Colors';
import Layout from '../../constants/Layout';
import Typography from '../../constants/Typography';

const DarkTextInput = ({ variant, style, onFocus, onBlur, ...rest }) => {
  const [focused, setFocused] = useState(false);
  return (
    <TextInput
      placeholderTextColor={Colors.textSecondary}
      keyboardAppearance="dark"
      {...rest}
      style={[styles.base, variant === 'form' && styles.form, style, focused && styles.focused]}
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
  base: {
    backgroundColor: Colors.card,
    borderWidth: 1,
    borderColor: Colors.border,
    color: Colors.text,
    ...Typography.body,
  },
  form: {
    height: Layout.buttonHeight.md,
    borderRadius: Layout.borderRadius.md,
    paddingHorizontal: Layout.spacing.md,
    fontSize: Layout.fontSize.md,
  },
  focused: {
    borderColor: Colors.palette.fireboxOrange,
  },
});

export default DarkTextInput;
