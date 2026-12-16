import { renderHook, act } from '@testing-library/react-native';
import useProtectedVideo from '../useProtectedVideo';
import { getPlaybackLink } from '../../../services/api/playbackApi';

jest.mock('../../../services/api/playbackApi', () => ({ __esModule: true, getPlaybackLink: jest.fn() }));

const MEDIA = 'm1';
const PLAN = 'p1';
const linkIn = (url, ms) => ({ url, expiresAt: new Date(Date.now() + ms).toISOString() });
const flush = () => act(async () => { await Promise.resolve(); await Promise.resolve(); });

describe('useProtectedVideo (TL P5.10)', () => {
  beforeEach(() => { jest.useFakeTimers(); jest.clearAllMocks(); });
  afterEach(() => { jest.useRealTimers(); });

  it('AC-1: gets a link for the media and the session programId when it mounts', async () => {
    getPlaybackLink.mockResolvedValue(linkIn('https://s3/a', 900000));
    const { result } = renderHook(() => useProtectedVideo(MEDIA, PLAN));
    expect(result.current.status).toBe('loading');
    await flush();
    expect(getPlaybackLink).toHaveBeenCalledTimes(1);
    expect(getPlaybackLink.mock.calls[0].slice(0, 2)).toEqual([MEDIA, PLAN]);
    expect(result.current.status).toBe('ready');
    expect(result.current.url).toBe('https://s3/a');
  });

  it('AC-1: re-rendering does not fetch again', async () => {
    getPlaybackLink.mockResolvedValue(linkIn('https://s3/a', 900000));
    const { rerender } = renderHook(() => useProtectedVideo(MEDIA, PLAN));
    await flush();
    rerender({});
    rerender({});
    expect(getPlaybackLink).toHaveBeenCalledTimes(1);
  });

  it('AC-3: any failure getting the link is "failed" straight away', async () => {
    getPlaybackLink.mockRejectedValue({ response: { status: 404 } });
    const { result } = renderHook(() => useProtectedVideo(MEDIA, PLAN));
    await flush();
    expect(result.current.status).toBe('failed');
    expect(result.current.url).toBeNull();
    expect(getPlaybackLink).toHaveBeenCalledTimes(1);
  });

  it('AC-2: with 60 s left, a new link is fetched before the next play (paused player)', async () => {
    getPlaybackLink.mockResolvedValueOnce(linkIn('https://s3/a', 900000)).mockResolvedValueOnce(linkIn('https://s3/b', 900000));
    const { result } = renderHook(() => useProtectedVideo(MEDIA, PLAN));
    await flush();
    act(() => { jest.advanceTimersByTime(839000); });
    expect(getPlaybackLink).toHaveBeenCalledTimes(1);
    act(() => { jest.advanceTimersByTime(2000); });
    await flush();
    expect(getPlaybackLink).toHaveBeenCalledTimes(2);
    expect(getPlaybackLink.mock.calls[1][2]).toEqual({ force: true });
    expect(result.current.url).toBe('https://s3/b');
  });

  it('AC-2: while the video is playing the swap waits until it stops', async () => {
    getPlaybackLink.mockResolvedValueOnce(linkIn('https://s3/a', 900000)).mockResolvedValueOnce(linkIn('https://s3/b', 900000));
    const { result } = renderHook(() => useProtectedVideo(MEDIA, PLAN));
    await flush();
    act(() => result.current.onPlayingChange(true));
    act(() => { jest.advanceTimersByTime(850000); });
    await flush();
    expect(getPlaybackLink).toHaveBeenCalledTimes(1);
    expect(result.current.url).toBe('https://s3/a');
    act(() => result.current.onPlayingChange(false));
    await flush();
    expect(getPlaybackLink).toHaveBeenCalledTimes(2);
    expect(result.current.url).toBe('https://s3/b');
  });

  it('AC-2: a failed early refresh keeps the current video (it still works for a minute)', async () => {
    getPlaybackLink.mockResolvedValueOnce(linkIn('https://s3/a', 900000)).mockRejectedValueOnce(new Error('net'));
    const { result } = renderHook(() => useProtectedVideo(MEDIA, PLAN));
    await flush();
    act(() => { jest.advanceTimersByTime(850000); });
    await flush();
    expect(result.current.status).toBe('ready');
    expect(result.current.url).toBe('https://s3/a');
  });

  it('AC-2: a load error gets a new link once and plays it', async () => {
    getPlaybackLink.mockResolvedValueOnce(linkIn('https://s3/a', 900000)).mockResolvedValueOnce(linkIn('https://s3/b', 900000));
    const { result } = renderHook(() => useProtectedVideo(MEDIA, PLAN));
    await flush();
    act(() => result.current.onPlayerError({ message: 'expired' }));
    await flush();
    expect(getPlaybackLink).toHaveBeenCalledTimes(2);
    expect(getPlaybackLink.mock.calls[1][2]).toEqual({ force: true });
    expect(result.current.status).toBe('ready');
    expect(result.current.url).toBe('https://s3/b');
  });

  it('AC-2: if the new link fails to load as well, it is "failed" and asks no more', async () => {
    getPlaybackLink.mockResolvedValueOnce(linkIn('https://s3/a', 900000)).mockResolvedValueOnce(linkIn('https://s3/b', 900000));
    const { result } = renderHook(() => useProtectedVideo(MEDIA, PLAN));
    await flush();
    act(() => result.current.onPlayerError({}));
    await flush();
    act(() => result.current.onPlayerError({}));
    await flush();
    expect(result.current.status).toBe('failed');
    expect(getPlaybackLink).toHaveBeenCalledTimes(2);
  });

  it('AC-2: a load error whose retry cannot get a link is "failed"', async () => {
    getPlaybackLink.mockResolvedValueOnce(linkIn('https://s3/a', 900000)).mockRejectedValueOnce({ response: { status: 401 } });
    const { result } = renderHook(() => useProtectedVideo(MEDIA, PLAN));
    await flush();
    act(() => result.current.onPlayerError({}));
    await flush();
    expect(result.current.status).toBe('failed');
  });

  it('each new link gets a new linkId so the player is rebuilt', async () => {
    getPlaybackLink.mockResolvedValueOnce(linkIn('https://s3/a', 900000)).mockResolvedValueOnce(linkIn('https://s3/b', 900000));
    const { result } = renderHook(() => useProtectedVideo(MEDIA, PLAN));
    await flush();
    const first = result.current.linkId;
    act(() => result.current.onPlayerError({}));
    await flush();
    expect(result.current.linkId).not.toBe(first);
  });

  it('unmounting before the link arrives sets no refresh timer and updates nothing', async () => {
    let resolve;
    getPlaybackLink.mockReturnValue(new Promise((r) => { resolve = r; }));
    const err = jest.spyOn(console, 'error').mockImplementation(() => {});
    const { unmount } = renderHook(() => useProtectedVideo(MEDIA, PLAN));
    unmount();
    // The refresh timer is ours to clear: it must not be set once the component is gone.
    await act(async () => { resolve(linkIn('https://s3/a', 900000)); });
    jest.advanceTimersByTime(900000);
    expect(getPlaybackLink).toHaveBeenCalledTimes(1);
    expect(err).not.toHaveBeenCalled();
    err.mockRestore();
  });

  it('moving to another media fetches its link', async () => {
    getPlaybackLink.mockResolvedValueOnce(linkIn('https://s3/a', 900000)).mockResolvedValueOnce(linkIn('https://s3/b', 900000));
    const { result, rerender } = renderHook(({ id }) => useProtectedVideo(id, PLAN), { initialProps: { id: 'm1' } });
    await flush();
    rerender({ id: 'm2' });
    await flush();
    expect(getPlaybackLink.mock.calls[1][0]).toBe('m2');
    expect(result.current.url).toBe('https://s3/b');
  });
});
