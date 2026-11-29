// Shared mocks for native modules that cannot run under Jest. Phase 3c tests build on these.
jest.mock('react-native-youtube-iframe', () => 'YoutubePlayer');
jest.mock('expo-audio', () => ({}));
