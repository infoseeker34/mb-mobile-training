module.exports = {
  preset: 'jest-expo',
  setupFilesAfterEnv: ['<rootDir>/jest.setup.js'],
  // Must stay above asyncUtilTimeout (jest.setup.js), so a findBy*/waitFor that never matches
  // reports Testing Library's own "Unable to find" error, not a Jest timeout. Also gives a slow
  // first render on CI headroom.
  testTimeout: 10000,
};
