import React from 'react';
import { Alert, Linking } from 'react-native';
import { render, screen, fireEvent, act } from '@testing-library/react-native';
import PlanDetailsScreen from '../PlanDetailsScreen';
import planApi from '../../../services/api/planApi';
import { getPlaybackLink } from '../../../services/api/playbackApi';

jest.mock('../../../services/api/planApi', () => ({ __esModule: true, default: { getProgramDetails: jest.fn() } }));
jest.mock('../../../services/api/assignmentApi', () => ({ __esModule: true, default: { checkProgramAssignment: jest.fn() } }));
jest.mock('../../../services/api/playbackApi', () => ({ __esModule: true, getPlaybackLink: jest.fn() }));
jest.mock('../../../contexts/AuthContext', () => ({ useAuth: () => ({ user: null }) }));

const PROTECTED = { mediaId: 'media-1', kind: 'video', url: null, protected: true };
const task = (over = {}) => ({
  taskId: 't1', planTaskId: 'pt1', name: 'Toe Taps', timeTarget: 10, xpPerMinute: 8, xp: 80,
  phase: null, reps: null, game: null, primaryVideoUrl: null, ...over,
});
const renderPlan = async (tasks) => {
  planApi.getProgramDetails.mockResolvedValue({
    programId: 'plan-7', name: 'Plan', difficulty: 'medium', sportCategory: 'soccer', estimatedDuration: 10, totalXp: 80, tasks,
  });
  render(<PlanDetailsScreen route={{ params: { programId: 'plan-7' } }} navigation={{ goBack: jest.fn(), navigate: jest.fn() }} />);
  await screen.findAllByText(tasks[0].name);
};

describe('PlanDetailsScreen: Watch Demo for protected video (TL P5.10)', () => {
  let open; let alert;
  beforeEach(() => {
    jest.clearAllMocks();
    open = jest.spyOn(Linking, 'openURL').mockResolvedValue(true);
    alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
  });
  afterEach(() => { open.mockRestore(); alert.mockRestore(); });

  it('AC-4: Watch Demo is shown for protected media even though primaryVideoUrl is null', async () => {
    await renderPlan([task({ media: [PROTECTED] })]);
    expect(screen.getByText('Watch Demo')).toBeTruthy();
  });

  it('AC-4: pressing it gets a link (with this plan) and opens it', async () => {
    getPlaybackLink.mockResolvedValue({ url: 'https://s3/toe-taps.mp4?sig=1', expiresAt: new Date(Date.now() + 900000).toISOString() });
    await renderPlan([task({ media: [PROTECTED] })]);
    await act(async () => { fireEvent.press(screen.getByText('Watch Demo')); });
    expect(getPlaybackLink.mock.calls[0].slice(0, 2)).toEqual(['media-1', 'plan-7']);
    expect(open).toHaveBeenCalledWith('https://s3/toe-taps.mp4?sig=1');
    expect(alert).not.toHaveBeenCalled();
  });

  it('AC-4: no link is fetched until the player presses it', async () => {
    await renderPlan([task({ media: [PROTECTED] })]);
    expect(getPlaybackLink).not.toHaveBeenCalled();
  });

  it('AC-4: a failure shows an alert and opens nothing', async () => {
    getPlaybackLink.mockRejectedValue({ response: { status: 404 } });
    await renderPlan([task({ media: [PROTECTED] })]);
    await act(async () => { fireEvent.press(screen.getByText('Watch Demo')); });
    expect(open).not.toHaveBeenCalled();
    expect(alert).toHaveBeenCalledTimes(1);
    expect(alert.mock.calls[0][0]).toBe('Error');
  });

  it('AC-4: if opening the link fails, the alert shows too', async () => {
    getPlaybackLink.mockResolvedValue({ url: 'https://s3/x', expiresAt: new Date(Date.now() + 900000).toISOString() });
    open.mockRejectedValue(new Error('no handler'));
    await renderPlan([task({ media: [PROTECTED] })]);
    await act(async () => { fireEvent.press(screen.getByText('Watch Demo')); });
    expect(alert).toHaveBeenCalledTimes(1);
  });

  it('AC-5: a task with a primaryVideoUrl opens it as before and never asks for a playback link', async () => {
    await renderPlan([task({ primaryVideoUrl: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ', media: [{ mediaId: 'm2', kind: 'video', url: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ', protected: false }] })]);
    await act(async () => { fireEvent.press(screen.getByText('Watch Demo')); });
    expect(open).toHaveBeenCalledWith('https://www.youtube.com/watch?v=dQw4w9WgXcQ');
    expect(getPlaybackLink).not.toHaveBeenCalled();
  });

  it('AC-5: a task with no video has no Watch Demo', async () => {
    await renderPlan([task({ media: [] })]);
    expect(screen.queryByText('Watch Demo')).toBeNull();
  });

  it('AC-5: protected media with no mediaId has no Watch Demo', async () => {
    await renderPlan([task({ media: [{ kind: 'video', url: null, protected: true }] })]);
    expect(screen.queryByText('Watch Demo')).toBeNull();
  });
});
