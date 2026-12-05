import React from 'react';
import { StyleSheet } from 'react-native';
import { render, screen, fireEvent } from '@testing-library/react-native';
import Button from '../Button';
import Colors from '../../../constants/Colors';

let mockBrand = { primary: '#E46617' };
jest.mock('../../../contexts/BrandThemeContext', () => ({ useBrandColors: () => mockBrand }));

const bg = (el) => StyleSheet.flatten(el.props.style).backgroundColor;
const textColor = () => StyleSheet.flatten(screen.getByText('Go').props.style).color;
const btn = () => screen.getByText('Go').parent.parent;

describe('Button theme', () => {
  beforeEach(() => { mockBrand = { primary: '#E46617' }; });

  it('AC-4: primary is Firebox Orange with Coal Black text', () => {
    render(<Button title="Go" onPress={() => {}} />);
    expect(bg(btn())).toBe('#E46617');
    expect(textColor()).toBe('#050505');
  });
  it('AC-4: pressed shows Burnt Orange, and returns to orange on release', () => {
    render(<Button title="Go" onPress={() => {}} />);
    fireEvent(btn(), 'pressIn');
    expect(bg(btn())).toBe('#C14B12');
    fireEvent(btn(), 'pressOut');
    expect(bg(btn())).toBe('#E46617');
  });
  it('AC-4: disabled is Smokebox Grey with Coal Black text', () => {
    render(<Button title="Go" onPress={() => {}} disabled />);
    expect(bg(btn())).toBe('#76746F');
    expect(textColor()).toBe('#050505');
  });
  it('AC-4: a guarded org colour is used for the primary button, with Coal Black text', () => {
    mockBrand = { primary: '#ffcc00' };
    render(<Button title="Go" onPress={() => {}} />);
    expect(bg(btn())).toBe('#ffcc00');
    expect(textColor()).toBe(Colors.onPrimary);
  });
});
