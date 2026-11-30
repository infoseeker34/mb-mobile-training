import assignmentApi from '../assignmentApi';

jest.mock('../apiClient', () => ({
  __esModule: true,
  default: { get: jest.fn(), post: jest.fn(), put: jest.fn(), delete: jest.fn() },
}));

describe('AC-9: dead completeAssignment caller', () => {
  it('AC-9: assignmentApi has no completeAssignment (the server records completion with the session)', () => {
    expect(assignmentApi.completeAssignment).toBeUndefined();
  });
});
