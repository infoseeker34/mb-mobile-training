import fs from 'fs';
import path from 'path';
import React from 'react';
import { StyleSheet } from 'react-native';
import { render, screen, fireEvent } from '@testing-library/react-native';
import DarkTextInput from '../DarkTextInput';
import Colors from '../../../constants/Colors';
import Layout from '../../../constants/Layout';
import { FONT_FAMILY } from '../../../constants/Typography';

const input = () => screen.getByTestId('field');
const flat = () => StyleSheet.flatten(input().props.style);

// The two inputs were merged (P3.6). These pin what each used to render.
const OLD_PLAIN = {
  backgroundColor: Colors.card, borderWidth: 1, borderColor: Colors.border, color: Colors.text, fontFamily: FONT_FAMILY.body,
};
const OLD_AUTH = {
  fontFamily: FONT_FAMILY.body, height: Layout.buttonHeight.md, borderWidth: 1, borderColor: Colors.border,
  borderRadius: Layout.borderRadius.md, paddingHorizontal: Layout.spacing.md, fontSize: Layout.fontSize.md,
  color: Colors.text, backgroundColor: Colors.card,
};

describe('DarkTextInput (merged with the sign-in form input)', () => {
  it('AC-P3-1: the sign-in form input module is gone; one shared input remains', () => {
    expect(fs.existsSync(path.join(__dirname, '../../../screens/auth/AuthTextInput.js'))).toBe(false);
  });

  it('plain: renders exactly the styles it rendered before the merge', () => {
    render(<DarkTextInput testID="field" />);
    expect(flat()).toEqual(OLD_PLAIN);
  });

  it('form variant: renders exactly the styles the sign-in input rendered before the merge', () => {
    render(<DarkTextInput testID="field" variant="form" />);
    expect(flat()).toEqual(OLD_AUTH);
  });

  it('caller style overrides the base and the form sizing', () => {
    render(<DarkTextInput testID="field" variant="form" style={{ height: 120, borderRadius: 4 }} />);
    expect(flat()).toEqual({ ...OLD_AUTH, height: 120, borderRadius: 4 });
  });

  it.each([undefined, 'form'])('variant %s: dark keyboard and Steam Grey placeholder by default; the caller can override both', (variant) => {
    const { rerender } = render(<DarkTextInput testID="field" variant={variant} />);
    expect(input().props.keyboardAppearance).toBe('dark');
    expect(input().props.placeholderTextColor).toBe(Colors.textSecondary);
    rerender(<DarkTextInput testID="field" variant={variant} keyboardAppearance="light" placeholderTextColor="#123456" />);
    expect(input().props.keyboardAppearance).toBe('light');
    expect(input().props.placeholderTextColor).toBe('#123456');
  });

  it.each([undefined, 'form'])('variant %s: focus turns the border Firebox Orange and blur restores Smoke; handlers still fire', (variant) => {
    const onFocus = jest.fn();
    const onBlur = jest.fn();
    render(<DarkTextInput testID="field" variant={variant} onFocus={onFocus} onBlur={onBlur} />);
    expect(flat().borderColor).toBe(Colors.border);
    fireEvent(input(), 'focus', { nativeEvent: {} });
    expect(flat().borderColor).toBe(Colors.palette.fireboxOrange);
    expect(onFocus).toHaveBeenCalledTimes(1);
    fireEvent(input(), 'blur', { nativeEvent: {} });
    expect(flat().borderColor).toBe(Colors.border);
    expect(onBlur).toHaveBeenCalledTimes(1);
  });

  it('works without focus and blur handlers', () => {
    render(<DarkTextInput testID="field" />);
    fireEvent(input(), 'focus', { nativeEvent: {} });
    fireEvent(input(), 'blur', { nativeEvent: {} });
    expect(flat().borderColor).toBe(Colors.border);
  });

  it('passes other props through and does not leak `variant` to the native input', () => {
    const onChangeText = jest.fn();
    render(<DarkTextInput testID="field" variant="form" value="abc" maxLength={6} keyboardType="number-pad" multiline onChangeText={onChangeText} />);
    expect(input().props.value).toBe('abc');
    expect(input().props.maxLength).toBe(6);
    expect(input().props.keyboardType).toBe('number-pad');
    expect(input().props.multiline).toBe(true);
    expect(input().props.variant).toBeUndefined();
    fireEvent.changeText(input(), 'abcd');
    expect(onChangeText).toHaveBeenCalledWith('abcd');
  });
});
