import React from 'react';
import { Platform } from 'react-native';
import Svg, { Path, Line, Rect, Circle, Polygon } from 'react-native-svg';
import Colors from '../../constants/Colors';

/**
 * Full Steam glyph set. Line drawings on a 48x48 grid from the brand book's
 * Vocabulary table, drawn in one colour with round caps and joins.
 *
 * Decorative by default (it sits next to a label). Pass `accessibilityLabel`
 * only where a glyph stands alone.
 */
const STROKE_WIDTH = 3.5;

// A dot: filled with the glyph colour, no outline.
const Dot = ({ cx, cy, r, color }) => <Circle cx={cx} cy={cy} r={r} fill={color} stroke="none" />;

const GLYPHS = {
  steam: () => (
    <>
      <Path d="M12 36 a7 7 0 0 1 2 -13.5 a9 9 0 0 1 17 -3 a7 7 0 0 1 5 13.5 a6 6 0 0 1 -6 3 Z" />
      <Path d="M8 43 H22" />
      <Path d="M28 43 H40" />
    </>
  ),
  'on-track': () => (
    <>
      <Path d="M17 4 L8 44" />
      <Path d="M31 4 L40 44" />
      <Path d="M15 12 H33" />
      <Path d="M13 22 H35" />
      <Path d="M11 32 H37" />
      <Path d="M9.5 41 H38.5" />
    </>
  ),
  'next-stop': (c) => (
    <>
      <Line x1="4" y1="38" x2="44" y2="38" />
      <Line x1="9" y1="35" x2="9" y2="42" />
      <Line x1="19" y1="35" x2="19" y2="42" />
      <Line x1="29" y1="35" x2="29" y2="42" />
      <Line x1="39" y1="35" x2="39" y2="42" />
      <Path d="M34 30 C28 23 26 19 26 15 a8 8 0 0 1 16 0 C42 19 40 23 34 30 Z" />
      <Dot cx="34" cy="15" r="2.6" color={c} />
    </>
  ),
  homework: () => (
    <>
      <Rect x="9" y="9" width="30" height="34" rx="4" />
      <Rect x="17" y="5" width="14" height="7" rx="2" />
      <Line x1="17" y1="20" x2="17" y2="37" />
      <Line x1="31" y1="20" x2="31" y2="37" />
      <Line x1="14" y1="23" x2="34" y2="23" />
      <Line x1="14" y1="29" x2="34" y2="29" />
      <Line x1="14" y1="35" x2="34" y2="35" />
    </>
  ),
  'brass-plate': (c) => (
    <>
      <Path d="M17 32 L13 45 L19 42 L22 46 L24 35" />
      <Path d="M31 32 L35 45 L29 42 L26 46 L24 35" />
      <Circle cx="24" cy="20" r="15" />
      <Polygon
        points="24.0,13.0 25.9,17.8 31.1,18.2 27.1,21.5 28.4,26.6 24.0,23.8 19.6,26.6 20.9,21.5 16.9,18.2 22.1,17.8"
        strokeWidth={2.6}
      />
      <Dot cx="24" cy="8.5" r="1.6" color={c} />
      <Dot cx="35.5" cy="20" r="1.6" color={c} />
      <Dot cx="12.5" cy="20" r="1.6" color={c} />
    </>
  ),
  whistle: () => (
    <>
      <Path d="M19 34 V22 a5 5 0 0 1 10 0 V34" />
      <Line x1="19" y1="28" x2="29" y2="28" />
      <Rect x="15" y="34" width="18" height="5" rx="1.5" />
      <Line x1="24" y1="39" x2="24" y2="45" />
      <Line x1="33" y1="36" x2="41" y2="31" />
      <Path d="M14 13 a4 4 0 1 1 6 -4" />
      <Path d="M24 10 a4 4 0 1 1 7 -2" />
      <Path d="M33 14 a3.5 3.5 0 1 1 6 -2" />
    </>
  ),
  'team-train': (c) => (
    <>
      <Rect x="3" y="20" width="11" height="13" rx="2" />
      <Rect x="17" y="20" width="11" height="13" rx="2" />
      <Rect x="31" y="14" width="7" height="19" rx="1.5" />
      <Path d="M38 21 H43 a2.5 2.5 0 0 1 2.5 2.5 V33 H38" />
      <Line x1="42" y1="21" x2="42" y2="15" />
      <Line x1="14" y1="29" x2="17" y2="29" />
      <Line x1="28" y1="29" x2="31" y2="29" />
      <Dot cx="8.5" cy="26.5" r="2.3" color={c} />
      <Dot cx="22.5" cy="26.5" r="2.3" color={c} />
      <Dot cx="8.5" cy="38" r="2.4" color={c} />
      <Dot cx="22.5" cy="38" r="2.4" color={c} />
      <Dot cx="34" cy="38" r="2.4" color={c} />
      <Dot cx="42" cy="38" r="2.4" color={c} />
    </>
  ),
  'full-ahead': () => (
    <>
      <Path d="M6 24 H38" />
      <Path d="M28 13 L39 24 L28 35" />
      <Path d="M6 14 H16" />
      <Path d="M6 34 H16" />
    </>
  ),
};

export const GLYPH_NAMES = Object.keys(GLYPHS);

export default function Glyph({ name, size = 28, color = Colors.primary, accessibilityLabel }) {
  const draw = Object.prototype.hasOwnProperty.call(GLYPHS, name) ? GLYPHS[name] : null;
  if (!draw) {
    if (__DEV__) console.warn(`Glyph: unknown name "${name}"`);
    return null;
  }
  const a11y = accessibilityLabel
    ? { accessible: true, accessibilityRole: 'image', accessibilityLabel }
    : Platform.OS === 'web'
      // react-native-web ignores the native props; aria-hidden is what hides it from the a11y tree.
      ? { 'aria-hidden': true, focusable: false }
      : { accessibilityElementsHidden: true, importantForAccessibility: 'no-hide-descendants' };
  return (
    <Svg
      width={size}
      height={size}
      viewBox="0 0 48 48"
      fill="none"
      stroke={color}
      strokeWidth={STROKE_WIDTH}
      strokeLinecap="round"
      strokeLinejoin="round"
      {...a11y}
    >
      {draw(color)}
    </Svg>
  );
}
