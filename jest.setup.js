// Shared mocks for native modules that cannot run under Jest. Phase 3c tests build on these.
jest.mock('react-native-youtube-iframe', () => 'YoutubePlayer');
jest.mock('expo-video', () => ({
  useVideoPlayer: jest.fn(() => ({
    pause: jest.fn(),
    play: jest.fn(),
    release: jest.fn(),
    addListener: jest.fn(() => ({ remove: jest.fn() })),
  })),
  VideoView: 'VideoView',
}));
jest.mock('expo-audio', () => ({
  useAudioPlayer: jest.fn(() => ({
    play: jest.fn(),
    pause: jest.fn(),
    seekTo: jest.fn(),
    replace: jest.fn(),
    release: jest.fn(),
  })),
  setAudioModeAsync: jest.fn().mockResolvedValue(undefined),
}));

// Slow CI runners can exceed the 1s default for findBy*/waitFor on first render.
const { configure } = require('@testing-library/react-native');
configure({ asyncUtilTimeout: 5000 });
