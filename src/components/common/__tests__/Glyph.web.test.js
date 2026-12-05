/**
 * @jest-environment jsdom
 */
// Renders Glyph with react-native-web and the web build of react-native-svg, and checks the DOM
// that results (what Chrome's accessibility tree is built from), not just the props passed.
describe('Glyph on web (react-native-web DOM)', () => {
  let React, renderToStaticMarkup, Glyph;
  beforeAll(() => {
    // react-native-svg's web build leaks its own props (e.g. bbWidth) to React DOM warnings; not ours.
    jest.spyOn(console, 'error').mockImplementation(() => {});
    jest.resetModules();
    jest.doMock('react-native', () => require('react-native-web'));
    // Jest resolves the native build of ./elements; force the web one, as Metro does for the web export.
    jest.doMock('react-native-svg/lib/commonjs/elements', () => require('react-native-svg/lib/commonjs/elements.web'));
    jest.doMock('react-native-svg', () => require('react-native-svg/lib/commonjs/ReactNativeSVG.web'));
    React = require('react');
    ({ renderToStaticMarkup } = require('react-dom/server.node'));
    Glyph = require('../Glyph').default;
  });
  const dom = (props) => {
    const host = document.createElement('div');
    host.innerHTML = renderToStaticMarkup(React.createElement(Glyph, { name: 'steam', ...props }));
    return host.querySelector('svg');
  };

  it('AC-5: an unlabelled glyph is aria-hidden and not focusable, so it is not an unnamed image', () => {
    const svg = dom();
    expect(svg).not.toBeNull();
    expect(svg.getAttribute('aria-hidden')).toBe('true');
    expect(svg.getAttribute('tabindex')).toBe('-1'); // focusable={false}
    expect(svg.getAttribute('role')).toBeNull();
  });

  it('AC-5: a labelled glyph is a named image and is not hidden', () => {
    const svg = dom({ accessibilityLabel: 'Streak' });
    expect(svg.getAttribute('aria-label')).toBe('Streak');
    expect(svg.getAttribute('role')).toBe('img');
    expect(svg.getAttribute('aria-hidden')).toBeNull();
  });
});
