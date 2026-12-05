describe('font registration names stay bare on web', () => {
  it('AC-12: useFonts keys are the bare family names and the style value starts with the same bare name', () => {
    jest.resetModules();
    jest.doMock('react-native/Libraries/Utilities/Platform', () => ({ __esModule: true, default: { OS: 'web', select: (o) => o.web } }));
    const fontFiles = require('../fontFiles').default;
    const { FONT_FAMILY } = require('../Typography');
    const keys = Object.keys(fontFiles).sort();
    expect(keys).toEqual(['Barlow-Regular', 'BarlowCondensed-SemiBold', 'BigShouldersDisplay-Black']);
    Object.values(FONT_FAMILY).forEach((style) => {
      expect(keys).toContain(style.split(',')[0]);
      expect(style).toMatch(/, .*sans-serif$/);
    });
  });
});
