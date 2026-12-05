import React from 'react';
import { render } from '@testing-library/react-native';
import Svg, { Path, Line, Rect, Circle, Polygon } from 'react-native-svg';
import Glyph, { GLYPH_NAMES } from '../Glyph';
import Colors from '../../../constants/Colors';
import { contrastRatio } from '../../../services/utils/contrast';

// Brand book (Vocabulary table) drawing, as [element, attributes] in document order.
const BOOK = {
  steam: [
    ['Path', { d: 'M12 36 a7 7 0 0 1 2 -13.5 a9 9 0 0 1 17 -3 a7 7 0 0 1 5 13.5 a6 6 0 0 1 -6 3 Z' }],
    ['Path', { d: 'M8 43 H22' }], ['Path', { d: 'M28 43 H40' }],
  ],
  'on-track': [
    ['Path', { d: 'M17 4 L8 44' }], ['Path', { d: 'M31 4 L40 44' }], ['Path', { d: 'M15 12 H33' }],
    ['Path', { d: 'M13 22 H35' }], ['Path', { d: 'M11 32 H37' }], ['Path', { d: 'M9.5 41 H38.5' }],
  ],
  'next-stop': [
    ['Line', { x1: '4', y1: '38', x2: '44', y2: '38' }], ['Line', { x1: '9', y1: '35', x2: '9', y2: '42' }],
    ['Line', { x1: '19', y1: '35', x2: '19', y2: '42' }], ['Line', { x1: '29', y1: '35', x2: '29', y2: '42' }],
    ['Line', { x1: '39', y1: '35', x2: '39', y2: '42' }],
    ['Path', { d: 'M34 30 C28 23 26 19 26 15 a8 8 0 0 1 16 0 C42 19 40 23 34 30 Z' }],
    ['Circle', { cx: '34', cy: '15', r: '2.6', filled: true }],
  ],
  homework: [
    ['Rect', { x: '9', y: '9', width: '30', height: '34', rx: '4' }],
    ['Rect', { x: '17', y: '5', width: '14', height: '7', rx: '2' }],
    ['Line', { x1: '17', y1: '20', x2: '17', y2: '37' }], ['Line', { x1: '31', y1: '20', x2: '31', y2: '37' }],
    ['Line', { x1: '14', y1: '23', x2: '34', y2: '23' }], ['Line', { x1: '14', y1: '29', x2: '34', y2: '29' }],
    ['Line', { x1: '14', y1: '35', x2: '34', y2: '35' }],
  ],
  'brass-plate': [
    ['Path', { d: 'M17 32 L13 45 L19 42 L22 46 L24 35' }], ['Path', { d: 'M31 32 L35 45 L29 42 L26 46 L24 35' }],
    ['Circle', { cx: '24', cy: '20', r: '15' }],
    ['Polygon', { points: '24.0,13.0 25.9,17.8 31.1,18.2 27.1,21.5 28.4,26.6 24.0,23.8 19.6,26.6 20.9,21.5 16.9,18.2 22.1,17.8', strokeWidth: 2.6 }],
    ['Circle', { cx: '24', cy: '8.5', r: '1.6', filled: true }], ['Circle', { cx: '35.5', cy: '20', r: '1.6', filled: true }],
    ['Circle', { cx: '12.5', cy: '20', r: '1.6', filled: true }],
  ],
  whistle: [
    ['Path', { d: 'M19 34 V22 a5 5 0 0 1 10 0 V34' }], ['Line', { x1: '19', y1: '28', x2: '29', y2: '28' }],
    ['Rect', { x: '15', y: '34', width: '18', height: '5', rx: '1.5' }], ['Line', { x1: '24', y1: '39', x2: '24', y2: '45' }],
    ['Line', { x1: '33', y1: '36', x2: '41', y2: '31' }],
    ['Path', { d: 'M14 13 a4 4 0 1 1 6 -4' }], ['Path', { d: 'M24 10 a4 4 0 1 1 7 -2' }], ['Path', { d: 'M33 14 a3.5 3.5 0 1 1 6 -2' }],
  ],
  'team-train': [
    ['Rect', { x: '3', y: '20', width: '11', height: '13', rx: '2' }], ['Rect', { x: '17', y: '20', width: '11', height: '13', rx: '2' }],
    ['Rect', { x: '31', y: '14', width: '7', height: '19', rx: '1.5' }],
    ['Path', { d: 'M38 21 H43 a2.5 2.5 0 0 1 2.5 2.5 V33 H38' }], ['Line', { x1: '42', y1: '21', x2: '42', y2: '15' }],
    ['Line', { x1: '14', y1: '29', x2: '17', y2: '29' }], ['Line', { x1: '28', y1: '29', x2: '31', y2: '29' }],
    ['Circle', { cx: '8.5', cy: '26.5', r: '2.3', filled: true }], ['Circle', { cx: '22.5', cy: '26.5', r: '2.3', filled: true }],
    ['Circle', { cx: '8.5', cy: '38', r: '2.4', filled: true }], ['Circle', { cx: '22.5', cy: '38', r: '2.4', filled: true }],
    ['Circle', { cx: '34', cy: '38', r: '2.4', filled: true }], ['Circle', { cx: '42', cy: '38', r: '2.4', filled: true }],
  ],
  'full-ahead': [
    ['Path', { d: 'M6 24 H38' }], ['Path', { d: 'M28 13 L39 24 L28 35' }], ['Path', { d: 'M6 14 H16' }], ['Path', { d: 'M6 34 H16' }],
  ],
};
const TYPES = { Path, Line, Rect, Circle, Polygon };
const NAMES = Object.keys(BOOK);

// Shapes in render order, via the element tree (not host props, which vary by platform).
const shapes = (root) => {
  const out = [];
  const walk = (n) => {
    if (!n) return;
    const hit = Object.entries(TYPES).find(([, T]) => n.type === T);
    if (hit) { out.push([hit[0], n]); return; } // Polygon renders a Path inside; don't count it twice
    (n.children || []).forEach((c) => typeof c === 'object' && walk(c));
  };
  walk(root);
  return out;
};
const renderGlyph = (props) => render(<Glyph name="steam" {...props} />);

describe('Glyph', () => {
  it('AC-2: exposes exactly the 8 in-scope names', () => {
    expect([...GLYPH_NAMES].sort()).toEqual([...NAMES].sort());
    ['lost-steam', 'rest-stop', 'weekly'].forEach((n) => expect(GLYPH_NAMES).not.toContain(n));
  });

  it.each(NAMES)('AC-2: %s matches the brand-book drawing', (name) => {
    const { UNSAFE_root } = render(<Glyph name={name} />);
    const found = shapes(UNSAFE_root);
    expect(found.map(([t]) => t)).toEqual(BOOK[name].map(([t]) => t));
    found.forEach(([, node], i) => {
      const { filled, strokeWidth, ...attrs } = BOOK[name][i][1];
      Object.entries(attrs).forEach(([k, v]) => expect(String(node.props[k])).toBe(String(v)));
      if (strokeWidth) expect(node.props.strokeWidth).toBe(strokeWidth);
      if (filled) expect(node.props.stroke).toBe('none');
    });
  });

  it('AC-2: strokes are 3.5 wide with round caps and joins on a 48 grid, no fill', () => {
    const { UNSAFE_root } = renderGlyph({ name: 'on-track' });
    const svg = UNSAFE_root.findByType(Svg);
    expect(svg.props.viewBox).toBe('0 0 48 48');
    expect(svg.props.fill).toBe('none');
    expect(svg.props.strokeWidth).toBe(3.5);
    expect(svg.props.strokeLinecap).toBe('round');
    expect(svg.props.strokeLinejoin).toBe('round');
  });

  it.each([20, 28, 40])('AC-2: renders crisp at %i pt', (size) => {
    const { UNSAFE_root } = renderGlyph({ size });
    const svg = UNSAFE_root.findByType(Svg);
    expect(svg.props.width).toBe(size);
    expect(svg.props.height).toBe(size);
  });

  it('AC-2: defaults to 28 pt', () => {
    const { UNSAFE_root } = renderGlyph();
    expect(UNSAFE_root.findByType(Svg).props.width).toBe(28);
  });

  it('colour comes from the colour prop, defaulting to the primary role', () => {
    let r = renderGlyph();
    expect(r.UNSAFE_root.findByType(Svg).props.stroke).toBe(Colors.primary);
    r = renderGlyph({ color: Colors.station });
    expect(r.UNSAFE_root.findByType(Svg).props.stroke).toBe(Colors.station);
  });

  it('AC-4: draws from bundled code only, no remote or asset requests', () => {
    const { UNSAFE_root } = renderGlyph({ name: 'whistle' });
    expect(UNSAFE_root.findAllByProps({ uri: expect.anything() })).toHaveLength(0);
    expect(require('fs').readFileSync(require.resolve('../Glyph'), 'utf8')).not.toMatch(/https?:\/\//);
  });

  it('AC-5: is decorative by default (hidden from screen readers)', () => {
    const { toJSON } = renderGlyph();
    const json = JSON.stringify(toJSON());
    expect(json).toMatch(/"accessibilityElementsHidden":true/);
    expect(json).toMatch(/"importantForAccessibility":"no-hide-descendants"/);
  });

  it('AC-5: an explicit accessibilityLabel makes it a labelled image', () => {
    const { getByLabelText } = renderGlyph({ accessibilityLabel: 'Streak' });
    expect(getByLabelText('Streak')).toBeTruthy();
  });

  describe('unknown names', () => {
    let warn;
    const dev = global.__DEV__;
    beforeEach(() => { warn = jest.spyOn(console, 'warn').mockImplementation(() => {}); });
    afterEach(() => { warn.mockRestore(); global.__DEV__ = dev; });

    it.each(['lost-steam', 'rest-stop', 'weekly', 'nope', undefined])('renders nothing for %s', (name) => {
      const { toJSON } = render(<Glyph name={name} />);
      expect(toJSON()).toBeNull();
    });
    it('warns once per render in dev', () => {
      global.__DEV__ = true;
      render(<Glyph name="nope" />);
      expect(warn).toHaveBeenCalledTimes(1);
      expect(warn.mock.calls[0][0]).toMatch(/nope/);
    });
    it('does not warn outside dev', () => {
      global.__DEV__ = false;
      render(<Glyph name="nope" />);
      expect(warn).not.toHaveBeenCalled();
    });
  });
});

describe('Glyph colour contrast', () => {
  it.each([
    ['primary', Colors.primary, Colors.background],
    ['primary on card', Colors.primary, Colors.card],
    ['station (Brass)', Colors.station, Colors.background],
    ['station on card', Colors.station, Colors.card],
    ['onPrimary on orange', Colors.onPrimary, Colors.primary],
    ['textSecondary (Steam Grey) on orange-free card', Colors.textSecondary, Colors.card],
  ])('AC-7: %s reaches 3:1', (_l, fg, bg) => {
    expect(contrastRatio(fg, bg)).toBeGreaterThanOrEqual(3);
  });
});
