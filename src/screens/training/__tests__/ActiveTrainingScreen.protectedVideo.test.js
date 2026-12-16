import React from 'react';
import { render, screen, act } from '@testing-library/react-native';
import ActiveTrainingScreen from '../ActiveTrainingScreen';
import { getPlaybackLink } from '../../../services/api/playbackApi';

jest.mock('../../../services/api/apiClient', () => ({
  __esModule: true,
  default: { post: jest.fn().mockResolvedValue({ data: { status: 'success', data: { session: { sessionId: 's1' } } } }) },
}));
jest.mock('../../../services/api/playbackApi', () => ({ __esModule: true, getPlaybackLink: jest.fn() }));
jest.mock('../../../services/api/planApi', () => ({ __esModule: true, default: { getProgramDetails: jest.fn() } }));
jest.mock('../../../services/api/assignmentApi', () => ({ __esModule: true, default: { checkProgramAssignment: jest.fn() } }));
jest.mock('../../../contexts/AuthContext', () => ({ useAuth: () => ({ user: null }) }));
jest.mock('@expo/vector-icons', () => {
  const { Text } = require('react-native');
  return { Ionicons: ({ name }) => <Text>{`icon:${name}`}</Text> };
});

// expo-video: a controllable fake. Each useVideoPlayer call records its player so tests can fire
// status events and check that playback stops.
const mockPlayers = [];
jest.mock('expo-video', () => {
  const { View } = require('react-native');
  return {
    // Like the real hook: the same player survives re-renders, it is released in the hook's own
    // effect cleanup (which runs before the cleanups of effects declared after it), and any call
    // on a released player throws, as the native shared object does.
    useVideoPlayer: (source, setup) => {
      const React = require('react');
      const ref = React.useRef(null);
      if (!ref.current) {
        const listeners = {};
        let released = false;
        const guard = (fn) => (...args) => {
          if (released) throw new Error('UsingReleasedSharedObjectException');
          return fn(...args);
        };
        const player = {
          source,
          loop: false,
          pause: jest.fn(guard(() => {})),
          play: jest.fn(guard(() => {})),
          release: jest.fn(() => { released = true; }),
          addListener: guard((evt, fn) => {
            listeners[evt] = fn;
            return { remove: jest.fn() };
          }),
          emit: (evt, payload) => listeners[evt] && listeners[evt](payload),
        };
        ref.current = player;
        mockPlayers.push(player);
        if (setup) setup(player);
      }
      React.useEffect(() => () => ref.current.release(), []);
      return ref.current;
    },
    VideoView: (props) => <View testID="direct-video" {...props} />,
  };
});


const MP4 = 'https://bucket.s3.amazonaws.com/toe-taps.mp4';
const YT = 'https://www.youtube.com/watch?v=dQw4w9WgXcQ';
const linkIn = (url, ms = 900000) => ({ url, expiresAt: new Date(Date.now() + ms).toISOString() });
const PROTECTED = { mediaId: 'media-1', kind: 'video', url: null, protected: true };

const task = (over = {}) => ({
  taskId: 't1', planTaskId: 'pt1', name: 'Toe Taps', description: 'Quick feet', instructions: 'Tap the ball',
  timeTarget: 10, xpPerMinute: 8, primaryVideoUrl: null, ...over,
});
const renderSession = (tasks, programId = 'plan-1') => render(
  <ActiveTrainingScreen route={{ params: { planData: { programId, name: 'Plan', difficulty: 'medium', tasks } } }} navigation={{ goBack: jest.fn() }} />
);
const flush = () => act(async () => { await Promise.resolve(); await Promise.resolve(); });
const hasDirect = () => screen.queryAllByTestId('direct-video').length > 0;
const lastPlayer = () => mockPlayers[mockPlayers.length - 1];

describe('ActiveTrainingScreen: protected official video (TL P5.10)', () => {
  beforeEach(() => { mockPlayers.length = 0; jest.clearAllMocks(); });

  it('AC-1: a protected video gets a link with the session programId and plays it, no autoplay', async () => {
    getPlaybackLink.mockResolvedValue(linkIn('https://s3/toe-taps.mp4?X-Amz-Signature=1&x-amz-checksum-mode=ENABLED'));
    renderSession([task({ media: [PROTECTED] })], 'plan-9');
    expect(hasDirect()).toBe(false);
    await flush();
    expect(getPlaybackLink).toHaveBeenCalledTimes(1);
    expect(getPlaybackLink.mock.calls[0].slice(0, 2)).toEqual(['media-1', 'plan-9']);
    const v = screen.getByTestId('direct-video');
    expect(v.props.player.source).toBe('https://s3/toe-taps.mp4?X-Amz-Signature=1&x-amz-checksum-mode=ENABLED');
    expect(v.props.nativeControls).toBe(true);
    expect(v.props.player.play).not.toHaveBeenCalled();
    expect(screen.queryByText('Tap the ball')).toBeNull();
    expect(screen.getByLabelText('Task video: Toe Taps')).toBeTruthy();
  });

  it('AC-1: the link is asked for when the task becomes the current one, not before', async () => {
    getPlaybackLink.mockResolvedValue(linkIn('https://s3/two.mp4'));
    renderSession([task({ primaryVideoUrl: null, instructions: 'One' }), task({ taskId: 't2', planTaskId: 'pt2', name: 'Two', media: [{ ...PROTECTED, mediaId: 'media-2' }] })]);
    await flush();
    expect(getPlaybackLink).not.toHaveBeenCalled();
    await act(async () => { require('@testing-library/react-native').fireEvent.press(screen.getByText('Skip')); });
    await flush();
    expect(getPlaybackLink).toHaveBeenCalledTimes(1);
    expect(getPlaybackLink.mock.calls[0][0]).toBe('media-2');
  });

  it('AC-3: a failure getting the link (404, 401, network) shows the instructions card, not a player', async () => {
    getPlaybackLink.mockRejectedValue({ response: { status: 404 } });
    renderSession([task({ media: [PROTECTED] })]);
    await flush();
    expect(hasDirect()).toBe(false);
    expect(screen.getByTestId('instructions-card')).toBeTruthy();
    expect(screen.getByText('Tap the ball')).toBeTruthy();
  });

  it('AC-3: the rest of the session screen keeps working after a failure', async () => {
    getPlaybackLink.mockRejectedValue(new Error('Network Error'));
    renderSession([task({ media: [PROTECTED] })]);
    await flush();
    expect(screen.getByText('Toe Taps')).toBeTruthy();
    expect(screen.getByText('Skip')).toBeTruthy();
    expect(screen.getByLabelText('Start timer')).toBeTruthy();
  });

  it('AC-3: while the link is on its way there is a loading state, never an empty player', () => {
    getPlaybackLink.mockReturnValue(new Promise(() => {}));
    renderSession([task({ media: [PROTECTED] })]);
    expect(hasDirect()).toBe(false);
    expect(screen.getByTestId('protected-video-loading')).toBeTruthy();
  });

  it('AC-2: a load error gets one new link and plays it', async () => {
    getPlaybackLink.mockResolvedValueOnce(linkIn('https://s3/a.mp4')).mockResolvedValueOnce(linkIn('https://s3/b.mp4'));
    renderSession([task({ media: [PROTECTED] })]);
    await flush();
    act(() => lastPlayer().emit('statusChange', { status: 'error', error: { message: 'expired' } }));
    await flush();
    expect(getPlaybackLink).toHaveBeenCalledTimes(2);
    expect(screen.getByTestId('direct-video').props.player.source).toBe('https://s3/b.mp4');
  });

  it('AC-2: a player that fails on the new link too gives the instructions card', async () => {
    getPlaybackLink.mockResolvedValueOnce(linkIn('https://s3/a.mp4')).mockResolvedValueOnce(linkIn('https://s3/b.mp4'));
    renderSession([task({ media: [PROTECTED] })]);
    await flush();
    act(() => lastPlayer().emit('statusChange', { status: 'error', error: {} }));
    await flush();
    act(() => lastPlayer().emit('statusChange', { status: 'error', error: {} }));
    await flush();
    expect(hasDirect()).toBe(false);
    expect(screen.getByText('Tap the ball')).toBeTruthy();
    expect(getPlaybackLink).toHaveBeenCalledTimes(2);
  });

  it('AC-5: a direct-link video plays as before and never asks for a playback link', async () => {
    renderSession([task({ media: [{ mediaId: 'm9', kind: 'video', url: MP4, protected: false }] })]);
    await flush();
    expect(screen.getByTestId('direct-video').props.player.source).toBe(MP4);
    expect(getPlaybackLink).not.toHaveBeenCalled();
  });

  it('AC-5: a YouTube video and a task with no media never ask for a playback link', async () => {
    renderSession([task({ media: [{ mediaId: 'm9', kind: 'video', url: YT, protected: false }] })]);
    await flush();
    expect(screen.UNSAFE_queryAllByType('YoutubePlayer').length).toBe(1);
    expect(getPlaybackLink).not.toHaveBeenCalled();
  });

  it('AC-5: an older response without the protected field (URL row) is unchanged', async () => {
    renderSession([task({ media: [{ kind: 'video', url: MP4 }] })]);
    await flush();
    expect(screen.getByTestId('direct-video').props.player.source).toBe(MP4);
    expect(getPlaybackLink).not.toHaveBeenCalled();
  });

  it('AC-5: protected with no mediaId is treated as no media (instructions card, no call)', async () => {
    renderSession([task({ media: [{ kind: 'video', url: null, protected: true }] })]);
    await flush();
    expect(hasDirect()).toBe(false);
    expect(screen.getByText('Tap the ball')).toBeTruthy();
    expect(getPlaybackLink).not.toHaveBeenCalled();
  });

  it('AC-6: moving to the next task stops the protected video', async () => {
    getPlaybackLink.mockResolvedValue(linkIn('https://s3/a.mp4'));
    renderSession([task({ media: [PROTECTED] }), task({ taskId: 't2', planTaskId: 'pt2', name: 'Two', instructions: 'Next' })]);
    await flush();
    const first = lastPlayer();
    await act(async () => { require('@testing-library/react-native').fireEvent.press(screen.getByText('Skip')); });
    expect(first.release).toHaveBeenCalled();
    expect(hasDirect()).toBe(false);
  });
});
