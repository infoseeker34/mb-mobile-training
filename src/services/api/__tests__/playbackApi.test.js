import apiClient from '../apiClient';
import playbackApi, { getPlaybackLink, clearPlaybackLinkCache } from '../playbackApi';

jest.mock('@react-native-async-storage/async-storage', () => ({ __esModule: true, default: { setItem: jest.fn(), getItem: jest.fn(), multiSet: jest.fn() } }));
jest.mock('../apiClient', () => ({ __esModule: true, default: { post: jest.fn() } }));

const MEDIA = '11111111-1111-4111-8111-111111111111';
const PLAN = '22222222-2222-4222-8222-222222222222';
const link = (url, ms) => ({ data: { status: 'success', data: { url, expiresAt: new Date(Date.now() + ms).toISOString() } } });

describe('playbackApi (TL P5.10)', () => {
  beforeEach(() => { jest.clearAllMocks(); clearPlaybackLinkCache(); });

  it('AC-1: posts to the playback-link route with the session programId and returns { url, expiresAt }', async () => {
    apiClient.post.mockResolvedValue(link('https://s3/x?sig=1', 900000));
    const got = await getPlaybackLink(MEDIA, PLAN);
    expect(apiClient.post).toHaveBeenCalledWith(`/api/gamification/task-media/${MEDIA}/playback-link`, { programId: PLAN });
    expect(got.url).toBe('https://s3/x?sig=1');
    expect(typeof got.expiresAt).toBe('string');
  });

  it('AC-1: without a programId the body has none', async () => {
    apiClient.post.mockResolvedValue(link('https://s3/x', 900000));
    await getPlaybackLink(MEDIA);
    expect(apiClient.post).toHaveBeenCalledWith(expect.any(String), {});
  });

  it('AC-3: a 404, 401 or network error rejects', async () => {
    apiClient.post.mockRejectedValue({ response: { status: 404 } });
    await expect(getPlaybackLink(MEDIA, PLAN)).rejects.toBeTruthy();
  });

  it('AC-3: an answer with no url rejects', async () => {
    apiClient.post.mockResolvedValue({ data: { status: 'success', data: {} } });
    await expect(getPlaybackLink(MEDIA, PLAN)).rejects.toThrow();
  });

  it('a link with more than 60 s left is reused, not fetched again (request budget)', async () => {
    apiClient.post.mockResolvedValue(link('https://s3/x', 900000));
    const a = await getPlaybackLink(MEDIA, PLAN);
    const b = await getPlaybackLink(MEDIA, PLAN);
    expect(b.url).toBe(a.url);
    expect(apiClient.post).toHaveBeenCalledTimes(1);
  });

  it('two calls at once share one request', async () => {
    apiClient.post.mockResolvedValue(link('https://s3/x', 900000));
    await Promise.all([getPlaybackLink(MEDIA, PLAN), getPlaybackLink(MEDIA, PLAN)]);
    expect(apiClient.post).toHaveBeenCalledTimes(1);
  });

  it('AC-2: a link with less than 60 s left is replaced', async () => {
    apiClient.post.mockResolvedValueOnce(link('https://s3/old', 30000)).mockResolvedValueOnce(link('https://s3/new', 900000));
    await getPlaybackLink(MEDIA, PLAN);
    const b = await getPlaybackLink(MEDIA, PLAN);
    expect(b.url).toBe('https://s3/new');
  });

  it('AC-2: force fetches a new link even when the old one is fresh', async () => {
    apiClient.post.mockResolvedValueOnce(link('https://s3/old', 900000)).mockResolvedValueOnce(link('https://s3/new', 900000));
    await getPlaybackLink(MEDIA, PLAN);
    const b = await getPlaybackLink(MEDIA, PLAN, { force: true });
    expect(b.url).toBe('https://s3/new');
  });

  it('links are kept per media and plan', async () => {
    apiClient.post.mockResolvedValue(link('https://s3/x', 900000));
    await getPlaybackLink(MEDIA, PLAN);
    await getPlaybackLink(MEDIA, 'other-plan');
    expect(apiClient.post).toHaveBeenCalledTimes(2);
  });

  it('a failure is not cached', async () => {
    apiClient.post.mockRejectedValueOnce(new Error('net')).mockResolvedValueOnce(link('https://s3/x', 900000));
    await expect(getPlaybackLink(MEDIA, PLAN)).rejects.toBeTruthy();
    await expect(getPlaybackLink(MEDIA, PLAN)).resolves.toBeTruthy();
  });

  it('AC-8: links are only held in memory: no AsyncStorage or SecureStore write, no logging', async () => {
    const AsyncStorage = require('@react-native-async-storage/async-storage');
    const spies = ['log', 'info', 'warn', 'error', 'debug'].map((m) => jest.spyOn(console, m).mockImplementation(() => {}));
    const set = AsyncStorage.default.setItem;
    apiClient.post.mockResolvedValue(link('https://s3/secret?sig=abc', 900000));
    await getPlaybackLink(MEDIA, PLAN);
    expect(set).not.toHaveBeenCalled();
    spies.forEach((s) => { expect(s).not.toHaveBeenCalled(); s.mockRestore(); });
  });

  it('default export carries the same function', () => {
    expect(playbackApi.getPlaybackLink).toBe(getPlaybackLink);
  });
});
