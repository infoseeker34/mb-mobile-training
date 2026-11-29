import assignmentApi from '../assignmentApi';
import apiClient from '../apiClient';

jest.mock('../apiClient', () => ({
  __esModule: true,
  default: { get: jest.fn(), post: jest.fn(), put: jest.fn(), delete: jest.fn() },
}));

// The shape axios rejects with on a non-2xx answer.
const httpError = (status, data) =>
  Object.assign(new Error(`Request failed with status code ${status}`), {
    isAxiosError: true,
    response: { status, data },
  });

const DRAFTS_MESSAGE = 'This plan has 2 draft tasks. Publish them first, or publish and continue.';
const EDIT_FORBIDDEN = 'Only the person who assigned this plan or an admin can change it';

const rejection = async (promise) => {
  try {
    await promise;
  } catch (e) {
    return e;
  }
  throw new Error('expected the call to reject');
};

describe('assignmentApi error mapping', () => {
  beforeEach(() => {
    jest.spyOn(console, 'error').mockImplementation(() => {});
    jest.spyOn(console, 'log').mockImplementation(() => {});
  });
  afterEach(() => jest.restoreAllMocks());

  it('AC-11: createAssignment rejects with the server message, status and code on a 409', async () => {
    apiClient.post.mockRejectedValue(
      httpError(409, { status: 'error', message: DRAFTS_MESSAGE, code: 'PLAN_HAS_DRAFTS', draftTasks: [] })
    );
    const err = await rejection(assignmentApi.createAssignment({ programId: 'p' }));
    expect(err).toBeInstanceOf(Error);
    expect(err.message).toBe(DRAFTS_MESSAGE);
    expect(err.status).toBe(409);
    expect(err.code).toBe('PLAN_HAS_DRAFTS');
    expect(err.hasServerMessage).toBe(true);
  });

  it('AC-11: createAssignment rejects with the server message and code on a 403', async () => {
    const message = "You can't publish 1 draft task in this plan. Ask the owner to publish it, or remove it from the plan.";
    apiClient.post.mockRejectedValue(httpError(403, { status: 'error', message, code: 'DRAFT_NOT_PUBLISHABLE' }));
    const err = await rejection(assignmentApi.createAssignment({ programId: 'p' }));
    expect(err.message).toBe(message);
    expect(err.status).toBe(403);
    expect(err.code).toBe('DRAFT_NOT_PUBLISHABLE');
  });

  it('AC-11: updateAssignment rejects with the server message on a 403 without a code', async () => {
    apiClient.put.mockRejectedValue(httpError(403, { status: 'error', message: EDIT_FORBIDDEN }));
    const err = await rejection(assignmentApi.updateAssignment('a-1', {}));
    expect(err.message).toBe(EDIT_FORBIDDEN);
    expect(err.status).toBe(403);
    expect(err.code).toBeUndefined();
    expect(err.hasServerMessage).toBe(true);
  });

  it('AC-11: a 500 without a body keeps the status and carries no server message', async () => {
    apiClient.post.mockRejectedValue(httpError(500, undefined));
    const err = await rejection(assignmentApi.createAssignment({ programId: 'p' }));
    expect(err).toBeInstanceOf(Error);
    expect(err.status).toBe(500);
    expect(err.hasServerMessage).toBe(false);
    expect(err.message).toBe('Request failed with status code 500');
  });

  it('AC-11: a 500 whose body is not JSON text carries no server message', async () => {
    apiClient.put.mockRejectedValue(httpError(500, '<html>Bad gateway</html>'));
    const err = await rejection(assignmentApi.updateAssignment('a-1', {}));
    expect(err.status).toBe(500);
    expect(err.hasServerMessage).toBe(false);
  });

  it('AC-11: a network error (no response) carries no server message or status', async () => {
    apiClient.post.mockRejectedValue(Object.assign(new Error('Network Error'), { isAxiosError: true }));
    const err = await rejection(assignmentApi.createAssignment({ programId: 'p' }));
    expect(err.message).toBe('Network Error');
    expect(err.status).toBeUndefined();
    expect(err.hasServerMessage).toBe(false);
  });

  it('AC-11: success still resolves to the created assignment', async () => {
    apiClient.post.mockResolvedValue({ data: { status: 'success', data: { assignment: { assignmentId: 'a-9' } } } });
    await expect(assignmentApi.createAssignment({ programId: 'p' })).resolves.toEqual({ assignmentId: 'a-9' });
  });
});
