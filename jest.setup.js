// Shared mocks for native modules that cannot run under Jest. Phase 3c tests build on these.
jest.mock('react-native-youtube-iframe', () => 'YoutubePlayer');
jest.mock('expo-audio', () => ({}));

// Slow CI runners can exceed the 1s default for findBy*/waitFor on first render.
const { configure } = require('@testing-library/react-native');
configure({ asyncUtilTimeout: 5000 });
