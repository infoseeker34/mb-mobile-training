/**
 * Colour roles for the Full Steam athlete app (always dark).
 * 
 * Update the values in the palette object; screens reference the role keys below.
 * All components reference these constants for consistency.
 */

const palette = {
  // Full Steam brand roles
  coalBlack: '#050505',     // background; text on orange
  iron: '#272826',          // cards, panels, tab bar
  smoke: '#53514D',         // borders, dividers
  smokeboxGrey: '#76746F',  // disabled
  steamGrey: '#9F968E',     // secondary text
  steamWhite: '#E4DCD5',    // primary text
  fireboxOrange: '#E46617', // the accent
  burntOrange: '#C14B12',   // pressed accent
  brass: '#D9A441',         // stations, badges only
  signalGreen: '#2FB36E',   // done / saved only
  redline: '#E63B2E',       // errors / warnings only

  // Neutral Colors (legacy screens still reference these until Phase 3)
  white: '#ffffff',
  black: '#000000',
  gray50: '#f9fafb',
  gray100: '#f3f4f6',
  gray200: '#e5e7eb',
  gray300: '#d1d5db',
  gray400: '#9ca3af',
  gray500: '#6b7280',
  gray600: '#4b5563',
  gray700: '#374151',
  gray800: '#1f2937',
  gray900: '#111827',

  // Coach note banner background (light amber; dark text on it is well above 4.5:1)
  amberLight: '#fef3c7',
  // Dark amber text on amberLight (about 6.4:1)
  amberDark: '#92400e',
};

// Export organized color groups
export default {
  // Brand
  primary: palette.fireboxOrange,
  primaryDark: palette.burntOrange,
  primaryLight: palette.coalBlack,  // transitional (legacy key); orange on it stays >= 4.5:1
  onPrimary: palette.coalBlack,     // text on orange
  secondary: palette.signalGreen,   // legacy key
  accent: palette.fireboxOrange,    // legacy key
  station: palette.brass,
  badge: palette.brass,

  white: palette.white,
  black: palette.black,

  // UI Elements
  background: palette.coalBlack,
  surface: palette.iron,
  card: palette.iron,
  border: palette.smoke,
  divider: palette.smoke,
  disabled: palette.smokeboxGrey,

  // Text
  text: palette.steamWhite,
  textSecondary: palette.steamGrey,
  textTertiary: palette.steamGrey,
  textInverse: palette.coalBlack,   // legacy key: text on orange

  // Status
  success: palette.signalGreen,
  warning: palette.redline,
  error: palette.redline,
  info: palette.steamGrey,

  coachNoteBackground: palette.amberLight,
  warningLight: palette.amberLight,
  warningText: palette.amberDark,
  lightBackground: palette.iron,
  lightGray: palette.smoke,

  // Interactive States
  buttonPrimary: palette.fireboxOrange,
  buttonPrimaryPressed: palette.burntOrange,
  buttonSecondary: palette.iron,
  buttonSecondaryPressed: palette.smoke,
  buttonDisabled: palette.smokeboxGrey,

  // Special Features
  xpGradientStart: palette.fireboxOrange,
  xpGradientEnd: palette.brass,
  streakFire: palette.fireboxOrange,
  achievementGold: palette.brass,

  // Gradients (arrays for LinearGradient)
  gradientPrimary: [palette.fireboxOrange, palette.burntOrange],
  gradientXP: [palette.fireboxOrange, palette.brass],
  gradientStation: [palette.fireboxOrange, palette.brass],

  // Overlays
  overlay: 'rgba(0, 0, 0, 0.5)',
  overlayLight: 'rgba(0, 0, 0, 0.3)',

  // Shadows
  shadow: palette.coalBlack,

  // Raw palette for custom use
  palette,
};
