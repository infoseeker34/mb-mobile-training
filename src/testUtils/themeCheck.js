// Test-only helpers for the Full Steam theme checks (not shipped code paths).
import { StyleSheet } from 'react-native';
import { screen } from '@testing-library/react-native';
import Colors from '../constants/Colors';
import { contrastRatio } from '../services/utils/contrast';

export const flat = (el) => StyleSheet.flatten(el.props.style) || {};

/** Nearest ancestor-or-self value of a style key. */
export const up = (el, key) => {
  let n = el;
  while (n && flat(n)[key] === undefined) n = n.parent;
  return n ? flat(n)[key] : undefined;
};

const HEX6 = /^#[0-9a-f]{6}$/i;
const COLOUR_KEYS = ['color', 'backgroundColor', 'borderColor', 'borderTopColor', 'borderBottomColor',
  'borderLeftColor', 'borderRightColor', 'shadowColor', 'tintColor'];

/** Every host node with its flattened style. */
export const hostNodes = () => screen.root.findAll((n) => typeof n.type === 'string');

/** Host `Text` nodes (what the user reads). */
export const textNodes = () => screen.root.findAll((n) => n.type === 'Text');

export const countTexts = () => textNodes().length;

/** Background a text node sits on: nearest opaque hex background, else Coal Black. */
export const backgroundBehind = (el) => {
  let n = el.parent;
  while (n) {
    const bg = flat(n).backgroundColor;
    if (typeof bg === 'string' && HEX6.test(bg)) return bg;
    n = n.parent;
  }
  return Colors.background;
};

const textColour = (el) => {
  let n = el;
  while (n) {
    const c = flat(n).color;
    if (typeof c === 'string') return c;
    n = n.parent;
  }
  return Colors.text;
};

/** Text nodes below WCAG AA 4.5:1 against the background behind them (disabled controls are exempt). */
export const lowContrastTexts = () =>
  textNodes()
    .filter((t) => !String([].concat(t.props.children).join('')).startsWith('icon:')) // icon stand-ins (icons need 3:1)
    .filter((t) => {
      let n = t;
      while (n) { if (flat(n).opacity !== undefined && flat(n).opacity < 1) return false; n = n.parent; }
      return true;
    })
    .map((t) => {
      const fg = textColour(t);
      const bg = backgroundBehind(t);
      if (!HEX6.test(fg)) return null;
      const ratio = contrastRatio(fg, bg);
      return ratio < 4.5 ? { text: [].concat(t.props.children).join(''), fg, bg, ratio } : null;
    })
    .filter(Boolean);

/** Colour-valued style props in the tree that are not part of the Full Steam palette. */
export const offPaletteColours = (allowed = []) => {
  const known = new Set([...Object.values(Colors.palette), ...allowed].map((c) => c.toLowerCase()));
  known.add(Colors.overlay.toLowerCase());
  known.add(Colors.overlayLight.toLowerCase());
  known.add('transparent');
  const out = [];
  hostNodes().forEach((n) => {
    const s = flat(n);
    COLOUR_KEYS.forEach((k) => {
      if (typeof s[k] === 'string' && !known.has(s[k].toLowerCase())) out.push(`${k}=${s[k]}`);
    });
  });
  return out;
};

const isPressable = (n) => {
  let cur = n;
  while (cur) { if (typeof cur.props.onClick === 'function' || typeof cur.props.onPress === 'function') return true; cur = cur.parent; }
  return false;
};

/** Host nodes carrying `colour` in any colour style prop that are not inside a pressable (button). */
export const nonButtonUses = (colour) =>
  hostNodes().filter((n) => {
    const s = flat(n);
    const hit = COLOUR_KEYS.some((k) => typeof s[k] === 'string' && s[k].toLowerCase() === colour.toLowerCase());
    return hit && !isPressable(n);
  });

export const withFontWeight = () => hostNodes().filter((n) => flat(n).fontWeight !== undefined);

/** Lower-cased set of every colour-valued style prop in the tree. */
export const coloursUsed = () => {
  const out = new Set();
  hostNodes().forEach((n) => {
    const s = flat(n);
    COLOUR_KEYS.forEach((k) => { if (typeof s[k] === 'string') out.add(s[k].toLowerCase()); });
  });
  return out;
};
