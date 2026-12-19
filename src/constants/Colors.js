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
};

// Export organized color groups
export default {
  // Brand
  primary: palette.fireboxOrange,
  primaryDark: palette.burntOrange,
  onPrimary: palette.coalBlack,     // text on orange
  secondary: palette.signalGreen,   // legacy key
  accent: palette.fireboxOrange,    // legacy key
  station: palette.brass,
  badge: palette.brass,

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

  lightGray: palette.smoke,

  // Interactive States
  buttonPrimary: palette.fireboxOrange,
  buttonPrimaryPressed: palette.burntOrange,
  buttonSecondary: palette.iron,
  buttonSecondaryPressed: palette.smoke,
  buttonDisabled: palette.smokeboxGrey,

  // Interval phases (existing palette values only, decided Q1 (a))
  work: palette.fireboxOrange,
  onWork: palette.coalBlack,
  rest: palette.iron,
  onRest: palette.steamWhite,
  getReady: palette.iron,
  getReadyBorder: palette.fireboxOrange,
  onGetReady: palette.steamWhite,

  // Special Features
  achievementGold: palette.brass,

  // Gradients (arrays for LinearGradient)
  gradientPrimary: [palette.fireboxOrange, palette.burntOrange],
  gradientStation: [palette.fireboxOrange, palette.brass],

  // Overlays
  overlay: 'rgba(0, 0, 0, 0.5)',
  overlayLight: 'rgba(0, 0, 0, 0.3)',

  // Shadows
  shadow: palette.coalBlack,

  // Raw palette for custom use
  palette,
};
