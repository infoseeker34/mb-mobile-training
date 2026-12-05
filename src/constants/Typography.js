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

export const FONT_FAMILY = {
  display: 'BigShouldersDisplay-Black',
  label: 'BarlowCondensed-SemiBold',
  body: 'Barlow-Regular',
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
