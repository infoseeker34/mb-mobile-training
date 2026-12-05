describe('Typography web fallback', () => {
  const load = (os) => {
    jest.resetModules();
    jest.doMock('react-native/Libraries/Utilities/Platform', () => ({ __esModule: true, default: { OS: os, select: (o) => o[os] } }));
    return require('../Typography');
  };
  it('AC-12: on web each role has a system-font fallback list, so a failed font load is not serif', () => {
    const { FONT_FAMILY } = load('web');
    Object.values(FONT_FAMILY).forEach((f) => expect(f).toMatch(/, .*sans-serif$/));
    expect(FONT_FAMILY.display.startsWith('BigShouldersDisplay-Black')).toBe(true);
  });
  it('AC-12: on native the family names are exact', () => {
    expect(load('ios').FONT_FAMILY.body).toBe('Barlow-Regular');
  });
});
