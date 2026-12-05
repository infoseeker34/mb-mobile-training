import React from 'react';
import { render, screen, fireEvent, act } from '@testing-library/react-native';
import ActiveTrainingScreen from '../ActiveTrainingScreen';
import apiClient from '../../../services/api/apiClient';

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

const plan = {
  programId: 'plan-1',
  name: 'Plan',
  difficulty: 'medium',
  tasks: [
    { taskId: 't1', planTaskId: 'pt1', name: 'Form Shooting', timeTarget: 2, xpPerMinute: 10, primaryVideoUrl: null },
    { taskId: 't2', planTaskId: 'pt2', name: 'Free Throws', timeTarget: 2, xpPerMinute: 10, primaryVideoUrl: null },
  ],
};
const START_OK = { data: { status: 'success', data: { session: { sessionId: 's1' } } } };
const httpError = (status, message, data = {}) =>
  Object.assign(new Error(message), { response: { status, data: { status: 'error', message, ...data } } });
const notFoundAssignment = () => httpError(404, 'Assignment not found');
const notFoundPlan = () => httpError(404, 'Training plan not found');
const startCalls = () => apiClient.post.mock.calls.filter(([url]) => url === '/api/gamification/sessions/start');
const completeCalls = () => apiClient.post.mock.calls.filter(([url]) => url.endsWith('/complete'));

let goBack;
const mount = async (extra = { assignmentId: 'a1' }) => {
  goBack = jest.fn();
  const view = render(
    <ActiveTrainingScreen route={{ params: { planData: plan, ...extra } }} navigation={{ goBack }} />
  );
  await act(async () => {});
  return view;
};
const expectNoTrainingControls = () => {
  expect(screen.queryAllByText('Form Shooting')).toHaveLength(0);
  expect(screen.queryByText('icon:play')).toBeNull();
  expect(screen.queryByText('Skip')).toBeNull();
  expect(screen.queryByText('Finish')).toBeNull();
};

beforeEach(() => {
  jest.useFakeTimers();
  jest.spyOn(console, 'log').mockImplementation(() => {});
  jest.spyOn(console, 'error').mockImplementation(() => {});
  apiClient.post.mockReset();
});
afterEach(() => {
  jest.useRealTimers();
  jest.restoreAllMocks();
});

describe('AC-1: cancelled assignment', () => {
  it('AC-1: a 404 "Assignment not found" replaces the training screen with the message and a Back button', async () => {
    apiClient.post.mockRejectedValue(notFoundAssignment());
    await mount();
    expect(screen.getByText('This assignment is no longer available')).toBeTruthy();
    expect(screen.getByText("Your coach may have cancelled it. Training now won't earn steam.")).toBeTruthy();
    expect(screen.getByText('Back')).toBeTruthy();
    expectNoTrainingControls();
  });
});

describe('AC-2: Back', () => {
  it('AC-2: Back calls navigation.goBack once and never completes a session', async () => {
    apiClient.post.mockRejectedValue(notFoundAssignment());
    await mount();
    fireEvent.press(screen.getByText('Back'));
    expect(goBack).toHaveBeenCalledTimes(1);
    expect(completeCalls()).toHaveLength(0);
  });
});

describe('AC-3: abandon and retry', () => {
  it('AC-3: a 404 on the retried start shows the AC-1 message', async () => {
    apiClient.post
      .mockRejectedValueOnce(httpError(400, 'Active session', { data: { activeSession: { sessionId: 'old', programId: 'other' } } }))
      .mockResolvedValueOnce({ data: { status: 'success' } }) // abandon
      .mockRejectedValueOnce(notFoundAssignment());
    await mount();
    expect(apiClient.post).toHaveBeenCalledWith('/api/gamification/sessions/old/abandon');
    expect(screen.getByText('This assignment is no longer available')).toBeTruthy();
    expectNoTrainingControls();
  });

  it('AC-3: a failed abandon shows the generic message instead of silently training', async () => {
    apiClient.post
      .mockRejectedValueOnce(httpError(400, 'Active session', { data: { activeSession: { sessionId: 'old', programId: 'other' } } }))
      .mockRejectedValueOnce(httpError(500, 'boom'));
    await mount();
    expect(screen.getByText("Couldn't start your session. Check your connection and try again.")).toBeTruthy();
  });
});

describe('AC-4: no assignment', () => {
  it('AC-4: a 404 "Training plan not found" shows the plan message with Back', async () => {
    apiClient.post.mockRejectedValue(notFoundPlan());
    await mount({});
    expect(screen.getByText('This plan is no longer available')).toBeTruthy();
    expect(screen.getByText('Back')).toBeTruthy();
    expect(screen.queryByText('This assignment is no longer available')).toBeNull();
    expectNoTrainingControls();
  });
});

describe('AC-5: offline or server error', () => {
  const MSG = "Couldn't start your session. Check your connection and try again.";

  it('AC-5: a network error (no response) shows the message with Try again and Back', async () => {
    apiClient.post.mockRejectedValue(new Error('Network Error'));
    await mount();
    expect(screen.getByText(MSG)).toBeTruthy();
    expect(screen.getByText('Try again')).toBeTruthy();
    expect(screen.getByText('Back')).toBeTruthy();
    expectNoTrainingControls();
  });

  it('AC-5: a 500 shows the same message', async () => {
    apiClient.post.mockRejectedValue(httpError(500, 'Internal'));
    await mount();
    expect(screen.getByText(MSG)).toBeTruthy();
    expectNoTrainingControls();
  });

  it('AC-5: Try again posts start again with the same body and a 201 shows the first task', async () => {
    apiClient.post.mockRejectedValueOnce(new Error('Network Error')).mockResolvedValueOnce(START_OK);
    await mount();
    await act(async () => { fireEvent.press(screen.getByText('Try again')); });
    expect(startCalls()).toHaveLength(2);
    expect(startCalls()[1][1]).toEqual(startCalls()[0][1]);
    expect(startCalls()[1][1]).toEqual({ programId: 'plan-1', assignmentId: 'a1' });
    expect(screen.getAllByText('Form Shooting').length).toBeGreaterThan(0);
    expect(screen.queryByText(MSG)).toBeNull();
  });

  it('AC-5: Try again that fails again keeps the message', async () => {
    apiClient.post.mockRejectedValue(new Error('Network Error'));
    await mount();
    await act(async () => { fireEvent.press(screen.getByText('Try again')); });
    expect(screen.getByText(MSG)).toBeTruthy();
  });

  it('AC-5: Back goes back', async () => {
    apiClient.post.mockRejectedValue(new Error('Network Error'));
    await mount();
    fireEvent.press(screen.getByText('Back'));
    expect(goBack).toHaveBeenCalledTimes(1);
  });
});

describe('AC-6: regression', () => {
  it('AC-6: a successful start shows the first task and no message', async () => {
    apiClient.post.mockResolvedValue(START_OK);
    await mount();
    expect(screen.getAllByText('Form Shooting').length).toBeGreaterThan(0);
    expect(screen.queryByText('Back')).toBeNull();
  });

  it('AC-6: the 400 for the same program reuses the active session', async () => {
    apiClient.post.mockRejectedValueOnce(httpError(400, 'Active session', { data: { activeSession: { sessionId: 'same', programId: 'plan-1' } } }));
    await mount();
    expect(screen.getAllByText('Form Shooting').length).toBeGreaterThan(0);
    expect(screen.queryByText('Back')).toBeNull();
  });
});

describe('AC-7: refusal after Start was pressed', () => {
  it('AC-7: while the start is in flight the training UI shows, and a late refusal stops the timer and replaces the screen', async () => {
    let reject;
    apiClient.post.mockReturnValue(new Promise((_, rej) => { reject = rej; }));
    await mount();
    expect(screen.getAllByText('Form Shooting').length).toBeGreaterThan(0);
    fireEvent.press(screen.getByText('icon:play'));
    act(() => { jest.advanceTimersByTime(3000); });
    await act(async () => { reject(notFoundAssignment()); });
    expect(screen.getByText('This assignment is no longer available')).toBeTruthy();
    expectNoTrainingControls();
    // nothing is left running that could end the task or complete a session
    act(() => { jest.advanceTimersByTime(300000); });
    expect(completeCalls()).toHaveLength(0);
    expect(screen.getByText('This assignment is no longer available')).toBeTruthy();
  });

  it('AC-7: after a late refusal, Try again starts the first task fresh', async () => {
    let reject;
    apiClient.post
      .mockReturnValueOnce(new Promise((_, rej) => { reject = rej; }))
      .mockResolvedValueOnce(START_OK);
    await mount();
    fireEvent.press(screen.getByText('icon:play'));
    act(() => { jest.advanceTimersByTime(3000); });
    await act(async () => { reject(new Error('Network Error')); });
    await act(async () => { fireEvent.press(screen.getByText('Try again')); });
    expect(screen.getAllByText('Form Shooting').length).toBeGreaterThan(0);
    expect(screen.getByText('icon:play')).toBeTruthy(); // timer not running
  });
});

describe('AC-8: accessibility', () => {
  it('AC-8: the message is an alert and the buttons are labelled buttons', async () => {
    apiClient.post.mockRejectedValue(new Error('Network Error'));
    await mount();
    expect(screen.getByRole('alert')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Back' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Try again' })).toBeTruthy();
  });
});

describe('refusals that are not a connection problem (TD P2.30)', () => {
  const COULD_NOT = "Couldn't start your session. Check your connection and try again.";
  const CANT = "You can't start this session";
  const CANT_MSG = 'Go back and open the plan again. If this keeps happening, ask your coach.';
  const expectCantStart = () => {
    expect(screen.getByText(CANT)).toBeTruthy();
    expect(screen.getByText(CANT_MSG)).toBeTruthy();
    expect(screen.getByText('Back')).toBeTruthy();
    expect(screen.queryByText('Try again')).toBeNull();
    expect(screen.queryByText(COULD_NOT)).toBeNull();
    expectNoTrainingControls();
  };

  it('AC-14: a 403 PROFILE_REQUIRED says the player can\'t start, with Back only', async () => {
    apiClient.post.mockRejectedValue(
      httpError(403, 'Create your profile before using this feature', { code: 'PROFILE_REQUIRED' })
    );
    await mount();
    expectCantStart();
  });

  it.each([409, 422, 400])('AC-15: a %i (no activeSession) gives the same screen', async (status) => {
    apiClient.post.mockRejectedValue(httpError(status, 'Nope'));
    await mount();
    expectCantStart();
  });

  it('AC-16: a 429 says to wait, offers Try again and Back, and Try again posts the same start body', async () => {
    apiClient.post
      .mockRejectedValueOnce(httpError(429, 'Too many requests'))
      .mockResolvedValueOnce(START_OK);
    await mount();
    expect(screen.getByText('Too many attempts. Wait a minute, then try again.')).toBeTruthy();
    expect(screen.getByText('Back')).toBeTruthy();
    expect(screen.queryByText(COULD_NOT)).toBeNull();
    fireEvent.press(screen.getByText('Try again'));
    await act(async () => {});
    expect(startCalls()).toHaveLength(2);
    expect(startCalls()[1][1]).toEqual(startCalls()[0][1]);
  });

  it('AC-17: a 403 on the retried start after abandoning another session gives the 403 screen', async () => {
    apiClient.post
      .mockRejectedValueOnce(httpError(400, 'Active session', { data: { activeSession: { sessionId: 'old', programId: 'other' } } }))
      .mockResolvedValueOnce({ data: { status: 'success' } })
      .mockRejectedValueOnce(httpError(403, 'Deactivated', { code: 'ACCOUNT_DEACTIVATED' }));
    await mount();
    expectCantStart();
  });

  it('AC-18: a 503 still gets the connection message with Try again', async () => {
    apiClient.post.mockRejectedValue(httpError(503, 'Unavailable'));
    await mount();
    expect(screen.getByText(COULD_NOT)).toBeTruthy();
    expect(screen.getByText('Try again')).toBeTruthy();
  });
});
