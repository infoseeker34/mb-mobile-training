import React from 'react';
import { Alert } from 'react-native';
import { render, screen, fireEvent, waitFor } from '@testing-library/react-native';
import PlanDetailsScreen from '../PlanDetailsScreen';
import planApi from '../../../services/api/planApi';
import assignmentApi from '../../../services/api/assignmentApi';

jest.mock('../../../services/api/planApi', () => ({
  __esModule: true,
  default: { getProgramDetails: jest.fn() },
}));
jest.mock('../../../services/api/assignmentApi', () => ({
  __esModule: true,
  default: { checkProgramAssignment: jest.fn(), createAssignment: jest.fn(), updateAssignment: jest.fn() },
}));

let mockUser;
jest.mock('../../../contexts/AuthContext', () => ({
  useAuth: () => ({ user: mockUser }),
}));

const planFixture = {
  programId: 'plan-1',
  name: 'Shooting Fundamentals',
  difficulty: 'beginner',
  sportCategory: 'basketball',
  estimatedDurationMinutes: 30,
  totalXp: 100,
  tasks: [{ taskId: 't1', name: 'Form Shooting', timeTarget: 10, xpPerMinute: 2 }],
};

const ME = 'user-me';
const COACH = 'user-coach';
const DRAFTS_MESSAGE = 'This plan has 2 draft tasks. Publish them first, or publish and continue.';
const EDIT_FORBIDDEN = 'Only the person who assigned this plan or an admin can change it';

const personal = (assignedBy) => ({
  isAssigned: true,
  assignmentType: 'personal',
  assignment: {
    assignmentId: 'a-1',
    programId: 'plan-1',
    assignedToUser: ME,
    assignedBy,
    startDate: '2026-12-01T00:00:00.000Z',
    status: 'scheduled',
  },
});
const unassigned = { isAssigned: false, assignment: null, assignmentType: null };

// The error assignmentApi rejects with (AC-11).
const apiError = (message, status, code) =>
  Object.assign(new Error(message), { status, code, hasServerMessage: true });

const renderScreen = async () => {
  render(
    <PlanDetailsScreen
      route={{ params: { programId: 'plan-1' } }}
      navigation={{ goBack: jest.fn(), navigate: jest.fn() }}
    />
  );
  await screen.findByText('Form Shooting');
};

// Footer buttons are the first "Update"/"Add"; once the modal is open its own "Update"/"Save" follow.
const openFooter = async (label) => {
  fireEvent.press(await screen.findByText(label));
};

describe('PlanDetailsScreen assignments', () => {
  let alertSpy;
  beforeEach(() => {
    jest.spyOn(console, 'log').mockImplementation(() => {});
    jest.spyOn(console, 'error').mockImplementation(() => {});
    alertSpy = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
    mockUser = { userId: ME, isSystemAdmin: false };
    planApi.getProgramDetails.mockResolvedValue(planFixture);
    assignmentApi.createAssignment.mockReset();
    assignmentApi.updateAssignment.mockReset();
  });
  afterEach(() => jest.restoreAllMocks());

  describe('Update is offered only to people who may change the assignment', () => {
    it('AC-1: the assigner sees Update and Start Training', async () => {
      assignmentApi.checkProgramAssignment.mockResolvedValue(personal(ME));
      await renderScreen();
      expect(await screen.findByText('Update')).toBeOnTheScreen();
      expect(screen.getByText('Start Training')).toBeOnTheScreen();
    });

    it('AC-2: someone else assigned it, so only Start Training shows and the label stays', async () => {
      assignmentApi.checkProgramAssignment.mockResolvedValue(personal(COACH));
      await renderScreen();
      expect(await screen.findByText('Personal Assignment')).toBeOnTheScreen();
      expect(screen.getByText('Start Training')).toBeOnTheScreen();
      expect(screen.queryByText('Update')).not.toBeOnTheScreen();
      expect(screen.queryByText('Add')).not.toBeOnTheScreen();
    });

    it('AC-3: a system admin sees Update on someone else\'s assignment', async () => {
      mockUser = { userId: ME, isSystemAdmin: true };
      assignmentApi.checkProgramAssignment.mockResolvedValue(personal(COACH));
      await renderScreen();
      expect(await screen.findByText('Update')).toBeOnTheScreen();
    });

    it.each([[null], [undefined]])('AC-4: assignedBy %p (legacy row) gives a non-admin no Update', async (assignedBy) => {
      assignmentApi.checkProgramAssignment.mockResolvedValue(personal(assignedBy));
      await renderScreen();
      expect(await screen.findByText('Personal Assignment')).toBeOnTheScreen();
      expect(screen.queryByText('Update')).not.toBeOnTheScreen();
    });

    it('AC-4: a legacy row with no assignedBy still shows Update to a system admin', async () => {
      mockUser = { userId: ME, isSystemAdmin: true };
      assignmentApi.checkProgramAssignment.mockResolvedValue(personal(null));
      await renderScreen();
      expect(await screen.findByText('Update')).toBeOnTheScreen();
    });
  });

  describe('regressions', () => {
    it('AC-5: with no assignment the footer shows Add and Start Training, and saving creates a personal assignment', async () => {
      assignmentApi.checkProgramAssignment.mockResolvedValue(unassigned);
      assignmentApi.createAssignment.mockResolvedValue({ assignmentId: 'a-new' });
      await renderScreen();
      expect(await screen.findByText('Add')).toBeOnTheScreen();
      expect(screen.getByText('Start Training')).toBeOnTheScreen();

      fireEvent.press(screen.getByText('Add'));
      fireEvent.press(await screen.findByText('Save'));

      await waitFor(() => expect(assignmentApi.createAssignment).toHaveBeenCalledTimes(1));
      expect(assignmentApi.createAssignment).toHaveBeenCalledWith(
        expect.objectContaining({ programId: 'plan-1', assignedToUser: ME })
      );
      expect(alertSpy).toHaveBeenCalledWith('Success', 'Training plan added to your schedule');
    });

    it('AC-5: a team assignment shows only Start Training', async () => {
      assignmentApi.checkProgramAssignment.mockResolvedValue({
        isAssigned: true,
        assignmentType: 'team',
        assignment: { assignmentId: 'a-2', assignedToTeam: 'team-1', assignedBy: ME },
      });
      await renderScreen();
      expect(await screen.findByText('Team Assignment')).toBeOnTheScreen();
      expect(screen.getByText('Start Training')).toBeOnTheScreen();
      expect(screen.queryByText('Update')).not.toBeOnTheScreen();
      expect(screen.queryByText('Add')).not.toBeOnTheScreen();
    });
  });

  describe('server refusals are shown', () => {
    it('AC-6: a 403 on update shows the server message, keeps the modal open and shows no success', async () => {
      assignmentApi.checkProgramAssignment.mockResolvedValue(personal(ME));
      assignmentApi.updateAssignment.mockRejectedValue(apiError(EDIT_FORBIDDEN, 403));
      await renderScreen();
      await openFooter('Update');
      // the modal's own save button is the second "Update"
      const updates = await screen.findAllByText('Update');
      expect(updates).toHaveLength(2);
      fireEvent.press(updates[1]);

      await waitFor(() => expect(alertSpy).toHaveBeenCalledWith('Error', EDIT_FORBIDDEN));
      expect(alertSpy).not.toHaveBeenCalledWith('Success', expect.anything());
      expect(screen.getByText('Modify Schedule')).toBeOnTheScreen();
    });

    it('AC-7: a 409 PLAN_HAS_DRAFTS shows the server message verbatim, the modal stays open, no success', async () => {
      assignmentApi.checkProgramAssignment.mockResolvedValue(unassigned);
      assignmentApi.createAssignment.mockRejectedValue(apiError(DRAFTS_MESSAGE, 409, 'PLAN_HAS_DRAFTS'));
      await renderScreen();
      await openFooter('Add');
      fireEvent.changeText(await screen.findByPlaceholderText(/notes/i), 'my note');
      fireEvent.press(screen.getByText('Save'));

      await waitFor(() => expect(alertSpy).toHaveBeenCalledWith('Error', DRAFTS_MESSAGE));
      expect(alertSpy).not.toHaveBeenCalledWith('Success', 'Training plan added to your schedule');
      expect(screen.getByText('Add to Schedule')).toBeOnTheScreen();
      expect(screen.getByDisplayValue('my note')).toBeOnTheScreen();
    });

    it.each([
      ['DRAFT_NOT_PUBLISHABLE', "You can't publish 1 draft task in this plan. Ask the owner to publish it, or remove it from the plan."],
      [undefined, 'Only coaches and assistant coaches can manage team training assignments'],
    ])('AC-8: a 403 (%s) shows the server message verbatim', async (code, message) => {
      assignmentApi.checkProgramAssignment.mockResolvedValue(unassigned);
      assignmentApi.createAssignment.mockRejectedValue(apiError(message, 403, code));
      await renderScreen();
      await openFooter('Add');
      fireEvent.press(await screen.findByText('Save'));

      await waitFor(() => expect(alertSpy).toHaveBeenCalledWith('Error', message));
      expect(alertSpy).not.toHaveBeenCalledWith('Success', expect.anything());
      expect(screen.getByText('Add to Schedule')).toBeOnTheScreen();
    });

    it.each([
      ['a network error', Object.assign(new Error('Network Error'), { hasServerMessage: false })],
      ['a 500 without a body', Object.assign(new Error('Request failed with status code 500'), { status: 500, hasServerMessage: false })],
    ])('AC-10: %s keeps the generic text in the modal', async (_name, error) => {
      assignmentApi.checkProgramAssignment.mockResolvedValue(unassigned);
      assignmentApi.createAssignment.mockRejectedValue(error);
      await renderScreen();
      await openFooter('Add');
      fireEvent.press(await screen.findByText('Save'));

      await waitFor(() => expect(alertSpy).toHaveBeenCalledWith('Error', 'Failed to save assignment'));
    }, 15000);
  });
});
