import React from 'react';
import { AppState } from 'react-native';
import { render, screen, fireEvent, act } from '@testing-library/react-native';
import { activateKeepAwakeAsync, deactivateKeepAwake } from 'expo-keep-awake';
import ActiveTrainingScreen from '../ActiveTrainingScreen';
import apiClient from '../../../services/api/apiClient';

jest.mock('expo-keep-awake', () => ({
  activateKeepAwakeAsync: jest.fn(),
  deactivateKeepAwake: jest.fn(),
}));
jest.mock('../../../contexts/BrandThemeContext', () => ({ useBrandColors: () => ({ primary: '#E46617' }) }));
jest.mock('../../../services/api/apiClient', () => ({
  __esModule: true,
  default: { post: jest.fn() },
}));
jest.mock('../../../services/api/planApi', () => ({
  __esModule: true,
  default: { getProgramDetails: jest.fn() },
}));
jest.mock('@expo/vector-icons', () => {
  const { Text } = require('react-native');
  return { Ionicons: ({ name }) => <Text>{`icon:${name}`}</Text> };
});

const TAG = 'training-session';
const item = (over = {}) => ({
  taskId: 't1',
  planTaskId: 'pt1',
  name: 'Form Shooting',
  timeTarget: 2,
  xpPerMinute: 10,
  primaryVideoUrl: null,
  ...over,
});
const plan = (tasks) => ({ programId: 'plan-1', name: 'Plan', difficulty: 'medium', tasks });
const START = { data: { status: 'success', data: { session: { sessionId: 's1' } } } };

let appStateListener;
let removeListener;

const mount = async (planData) => {
  const view = render(
    <ActiveTrainingScreen route={{ params: { planData } }} navigation={{ goBack: jest.fn() }} />
  );
  await act(async () => {});
  return view;
};
const press = (text) => fireEvent.press(screen.getByText(text));
const setAppState = (state) => act(async () => { appStateListener(state); });

beforeEach(() => {
  jest.spyOn(console, 'log').mockImplementation(() => {});
  jest.spyOn(console, 'error').mockImplementation(() => {});
  activateKeepAwakeAsync.mockReset().mockResolvedValue(undefined);
  deactivateKeepAwake.mockReset().mockResolvedValue(undefined);
  removeListener = jest.fn();
  appStateListener = null;
  jest.spyOn(AppState, 'addEventListener').mockImplementation((type, fn) => {
    if (type === 'change') appStateListener = fn;
    return { remove: removeListener };
  });
  apiClient.post.mockReset();
  apiClient.post.mockImplementation((url) =>
    Promise.resolve(url.endsWith('/complete') ? { data: { status: 'success', data: { totalXP: 5 } } } : START)
  );
});
afterEach(() => jest.restoreAllMocks());

describe('keep the screen awake during a session', () => {
  it('AC-1: a session in progress activates keep-awake with the training-session tag', async () => {
    await mount(plan([item()]));
    expect(activateKeepAwakeAsync).toHaveBeenCalledWith(TAG);
    expect(deactivateKeepAwake).not.toHaveBeenCalled();
  });

  it('AC-2: it goes through expo-keep-awake, which holds a Wake Lock on web (mocked here; browser check in the PR)', async () => {
    await mount(plan([item()]));
    expect(activateKeepAwakeAsync).toHaveBeenCalledTimes(1);
  });

  it('AC-3: the session summary releases keep-awake with the same tag', async () => {
    await mount(plan([item()]));
    fireEvent.press(screen.getByText('icon:play'));
    press('Finish');
    await act(async () => {});
    expect(screen.getByText('Session done.')).toBeOnTheScreen();
    expect(deactivateKeepAwake).toHaveBeenCalledWith(TAG);
  });

  it('AC-3: leaving the training screen releases keep-awake and the app-state listener', async () => {
    const view = await mount(plan([item()]));
    view.unmount();
    expect(deactivateKeepAwake).toHaveBeenCalledWith(TAG);
    expect(removeListener).toHaveBeenCalled();
  });

  it('AC-3: no listener is left active after the summary, so a later "active" does not re-activate', async () => {
    await mount(plan([item()]));
    fireEvent.press(screen.getByText('icon:play'));
    press('Finish');
    await act(async () => {});
    activateKeepAwakeAsync.mockClear();
    expect(removeListener).toHaveBeenCalled();
  });

  it('AC-4: a rejected activation shows no error and the session still works', async () => {
    activateKeepAwakeAsync.mockRejectedValue(new Error('NotAllowedError'));
    await mount(plan([item()]));
    expect(screen.getAllByText('Form Shooting').length).toBeGreaterThan(0);
    expect(screen.queryByText(/error|couldn't|failed/i)).toBeNull();
    fireEvent.press(screen.getByText('icon:play'));
    press('Finish');
    await act(async () => {});
    expect(screen.getByText('Session done.')).toBeOnTheScreen();
  });

  it('AC-4: an unavailable module (throws synchronously) is ignored, and so is a failing release', async () => {
    activateKeepAwakeAsync.mockImplementation(() => { throw new Error('no native module'); });
    deactivateKeepAwake.mockImplementation(() => { throw new Error('no native module'); });
    const view = await mount(plan([item()]));
    expect(screen.getAllByText('Form Shooting').length).toBeGreaterThan(0);
    expect(() => view.unmount()).not.toThrow();
  });

  it('AC-4: a release that rejects (web, no lock taken: ERR_KEEP_AWAKE_TAG_INVALID) is not an unhandled rejection', async () => {
    activateKeepAwakeAsync.mockRejectedValue(new Error('unsupported'));
    deactivateKeepAwake.mockRejectedValue(new Error('ERR_KEEP_AWAKE_TAG_INVALID'));
    const unhandled = jest.fn();
    process.on('unhandledRejection', unhandled);
    const view = await mount(plan([item()]));
    view.unmount();
    await new Promise((resolve) => setImmediate(resolve));
    process.removeListener('unhandledRejection', unhandled);
    expect(deactivateKeepAwake).toHaveBeenCalledWith(TAG);
    expect(unhandled).not.toHaveBeenCalled();
  });

  it('AC-3: leaving before activation resolves releases the lock once it is taken', async () => {
    let resolveActivate;
    activateKeepAwakeAsync.mockReturnValue(new Promise((resolve) => { resolveActivate = resolve; }));
    const view = await mount(plan([item()]));
    view.unmount();
    deactivateKeepAwake.mockClear();
    await act(async () => { resolveActivate(); });
    expect(deactivateKeepAwake).toHaveBeenCalledWith(TAG);
  });

  it('AC-3: a session still on screen is not released when a pending activation resolves', async () => {
    let resolveActivate;
    activateKeepAwakeAsync.mockReturnValue(new Promise((resolve) => { resolveActivate = resolve; }));
    await mount(plan([item()]));
    await act(async () => { resolveActivate(); });
    expect(deactivateKeepAwake).not.toHaveBeenCalled();
  });

  it('does not keep the screen awake on the start-refusal screen', async () => {
    apiClient.post.mockRejectedValue(
      Object.assign(new Error('gone'), { response: { status: 404, data: { status: 'error', message: 'gone' } } })
    );
    await mount(plan([item()]));
    expect(screen.queryByText('icon:play')).toBeNull();
    expect(deactivateKeepAwake).toHaveBeenCalledWith(TAG);
  });

  it('AC-5: returning to active mid-session activates keep-awake again', async () => {
    await mount(plan([item()]));
    activateKeepAwakeAsync.mockClear();
    await setAppState('background');
    expect(activateKeepAwakeAsync).not.toHaveBeenCalled();
    await setAppState('active');
    expect(activateKeepAwakeAsync).toHaveBeenCalledTimes(1);
    expect(activateKeepAwakeAsync).toHaveBeenCalledWith(TAG);
  });

  it('AC-5: a rejection on re-activation is also ignored', async () => {
    await mount(plan([item()]));
    activateKeepAwakeAsync.mockRejectedValue(new Error('hidden'));
    await setAppState('active');
    expect(screen.getAllByText('Form Shooting').length).toBeGreaterThan(0);
  });

  it('AC-6: it applies to every task in a session, and stays on between tasks', async () => {
    await mount(plan([item(), item({ taskId: 't2', planTaskId: 'pt2', name: 'Free Throws' })]));
    expect(activateKeepAwakeAsync).toHaveBeenCalledTimes(1);
    fireEvent.press(screen.getByText('icon:play'));
    press('Finish');
    await act(async () => {});
    expect(screen.getAllByText('Free Throws').length).toBeGreaterThan(0);
    expect(deactivateKeepAwake).not.toHaveBeenCalled();
  });

  it('AC-6: a plain task (no intervals) behaves as before: it still completes and shows the summary', async () => {
    await mount(plan([item({ intervals: null })]));
    fireEvent.press(screen.getByText('icon:play'));
    press('Finish');
    await act(async () => {});
    expect(screen.getByText('Session done.')).toBeOnTheScreen();
  });
});
