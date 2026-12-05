/**
 * Typography roles (Full Steam brand).
 *
 * Display: Big Shoulders Display Black, uppercase (titles, big numbers, wordmark)
 * Label:   Barlow Condensed SemiBold, tracked (stat/tab labels, buttons, headers, badges)
 * Body:    Barlow Regular (sentences, descriptions, lists)
 *
 * Tokens set fontFamily and never fontWeight: on Android a custom family
 * combined with a weight can fall back to the system font.
 */

import { Platform } from 'react-native';

// On web a font-load failure would otherwise fall back to the browser default (serif).
const WEB_FALLBACK = ', system-ui, -apple-system, "Segoe UI", Roboto, Helvetica, Arial, sans-serif';
const family = (name) => (Platform.OS === 'web' ? name + WEB_FALLBACK : name);

// Bare names: the keys fonts are registered under (expo-font `useFonts`).
export const FONT_NAME = {
  display: 'BigShouldersDisplay-Black',
  label: 'BarlowCondensed-SemiBold',
  body: 'Barlow-Regular',
};

// Style values: the bare name, plus the fallback list on web.
export const FONT_FAMILY = {
  display: family(FONT_NAME.display),
  label: family(FONT_NAME.label),
  body: family(FONT_NAME.body),
};

const LABEL_TRACKING_EM = 0.06;

/** Label role for a given font size, with ~0.06em letter-spacing. */
export const labelFor = (fontSize) => ({
  fontFamily: FONT_FAMILY.label,
  fontSize,
  letterSpacing: Math.round(fontSize * LABEL_TRACKING_EM * 100) / 100,
});

const Typography = {
  display: {
    fontFamily: FONT_FAMILY.display,
    textTransform: 'uppercase',
  },
  label: {
    fontFamily: FONT_FAMILY.label,
    letterSpacing: LABEL_TRACKING_EM * 14,
  },
  body: {
    fontFamily: FONT_FAMILY.body,
  },
};

export default Typography;
