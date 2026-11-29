import React from 'react';
import { render, screen, within } from '@testing-library/react-native';
import ActiveTrainingScreen from '../ActiveTrainingScreen';
import PlanDetailsScreen from '../PlanDetailsScreen';
import planApi from '../../../services/api/planApi';
import assignmentApi from '../../../services/api/assignmentApi';

jest.mock('../../../services/api/apiClient', () => ({
  __esModule: true,
  default: {
    post: jest.fn().mockResolvedValue({
      data: { status: 'success', data: { session: { sessionId: 's1' } } },
    }),
  },
}));
jest.mock('../../../services/api/planApi', () => ({
  __esModule: true,
  default: { getProgramDetails: jest.fn() },
}));
jest.mock('../../../services/api/assignmentApi', () => ({
  __esModule: true,
  default: { checkProgramAssignment: jest.fn() },
}));
jest.mock('../../../contexts/AuthContext', () => ({
  useAuth: () => ({ user: null }),
}));

// Icon fonts load asynchronously, which makes snapshots flaky; render the icon name instead.
jest.mock('@expo/vector-icons', () => {
  const { Text } = require('react-native');
  return { Ionicons: ({ name }) => <Text>{`icon:${name}`}</Text> };
});

const YT = 'https://www.youtube.com/watch?v=dQw4w9WgXcQ';
const NOTE_140 = 'Keep your elbow tucked and follow through on every shot '.repeat(3).slice(0, 140);
const REPS_100 = 'Three sets of ten shots each foot with a short rest between every set '.repeat(2).slice(0, 100);

const task = (over = {}) => ({
  taskId: 't1',
  planTaskId: 'pt1',
  name: 'Form Shooting',
  description: 'Close-range form work',
  timeTarget: 10,
  xpPerMinute: 8,
  primaryVideoUrl: null,
  ...over,
});

const renderSession = (t) => {
  const planData = { programId: 'plan-1', name: 'Plan', difficulty: 'medium', tasks: [t] };
  return render(
    <ActiveTrainingScreen
      route={{ params: { planData } }}
      navigation={{ goBack: jest.fn() }}
    />
  );
};

const hasPlayer = () => screen.UNSAFE_queryAllByType('YoutubePlayer').length > 0;

describe('ActiveTrainingScreen: coach note, reps, game badge', () => {
  it('AC-1: a coach note shows as a banner at the top of the task', () => {
    renderSession(task({ coachNotes: 'Elbow in, follow through', primaryVideoUrl: YT }));
    expect(screen.getByText('Elbow in, follow through')).toBeTruthy();
    const order = screen.toJSON();
    const flat = JSON.stringify(order);
    // Banner comes after the header (task name) and before the timer.
    expect(flat.indexOf('Form Shooting')).toBeLessThan(flat.indexOf('Elbow in, follow through'));
    expect(flat.indexOf('Elbow in, follow through')).toBeLessThan(flat.indexOf('Target'));
  });

  it('AC-2: reps show under the timer', () => {
    renderSession(task({ reps: '3 × 10 each foot', primaryVideoUrl: YT }));
    expect(screen.getByText('3 × 10 each foot')).toBeTruthy();
    const flat = JSON.stringify(screen.toJSON());
    expect(flat.indexOf('10 min')).toBeLessThan(flat.indexOf('3 × 10 each foot'));
    expect(flat.indexOf('3 × 10 each foot')).toBeLessThan(flat.indexOf('Skip'));
  });

  it('AC-3: a game link shows the badge and it is not a button', () => {
    renderSession(task({ game: { type: 'target-practice', name: 'Target Practice' }, primaryVideoUrl: YT }));
    const badge = screen.getByText('🎮 Play on Magic Board: Target Practice');
    expect(badge).toBeTruthy();
    expect(screen.queryByRole('button', { name: /Target Practice/ })).toBeNull();
    let node = badge;
    while (node) {
      expect(node.props.onPress).toBeUndefined();
      node = node.parent;
    }
  });

  it('AC-4: with no note, reps or game the screen is unchanged (snapshot)', () => {
    renderSession(task({ primaryVideoUrl: YT }));
    expect(screen.toJSON()).toMatchSnapshot();
  });

  it('AC-4: empty-string note and reps add no banner', () => {
    renderSession(task({ coachNotes: '', reps: '', primaryVideoUrl: YT }));
    expect(screen.queryByLabelText(/Coach note/)).toBeNull();
    expect(screen.queryByLabelText(/Reps/)).toBeNull();
  });

  it('AC-5: a 140-character note wraps to at most 3 lines and long reps do not truncate or overlay', () => {
    renderSession(task({ coachNotes: NOTE_140, reps: REPS_100, primaryVideoUrl: YT }));
    const note = screen.getByText(NOTE_140);
    expect(note.props.numberOfLines).toBe(3);
    const reps = screen.getByText(REPS_100);
    expect(reps.props.numberOfLines).toBeUndefined();
    // In normal flow: no absolute positioning on either element's ancestors.
    for (const el of [note, reps]) {
      let node = el;
      while (node) {
        const style = Array.isArray(node.props.style)
          ? Object.assign({}, ...node.props.style.flat(Infinity).filter(Boolean))
          : node.props.style || {};
        expect(style.position).not.toBe('absolute');
        node = node.parent;
      }
    }
  });

  it('AC-6: screen readers read "Coach note: <text>" and "Reps: <text>"', () => {
    renderSession(task({ coachNotes: 'Keep eyes up', reps: '3 × 10', primaryVideoUrl: YT }));
    expect(screen.getByLabelText('Coach note: Keep eyes up')).toBeTruthy();
    expect(screen.getByLabelText('Reps: 3 × 10')).toBeTruthy();
  });

  it('AC-7: no auth change (the session screen does not read auth)', () => {
    const src = require('fs').readFileSync(require.resolve('../ActiveTrainingScreen'), 'utf8');
    expect(src).not.toMatch(/AuthContext|useAuth/);
  });
});

const flatStyle = (node) => Object.assign({}, ...[node.props.style].flat(Infinity).filter(Boolean));
// Nearest ancestor (host View) that sets a background colour.
const bgOf = (node) => {
  for (let n = node.parent; n; n = n.parent) {
    const bg = flatStyle(n).backgroundColor;
    if (bg) return { bg, node: n };
  }
  return {};
};
const lum = (hex) => {
  const c = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255)
    .map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
};
const contrast = (a, b) => {
  const [hi, lo] = [lum(a), lum(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
};

describe('ActiveTrainingScreen: banner and badge styling', () => {
  it('AC-1: the note banner has a defined background and sits directly under the progress header', () => {
    renderSession(task({ coachNotes: 'Elbow in', primaryVideoUrl: YT }));
    const { bg } = bgOf(screen.getByText('Elbow in'));
    expect(bg).toMatch(/^#[0-9a-f]{6}$/i);
    // Banner shares the progress header's container, so nothing floats between them.
    const { node: header } = bgOf(screen.getByText('Task 1/1'));
    expect(within(header).getByText('Elbow in')).toBeTruthy();
  });

  it('AC-3: badge text meets WCAG AA contrast (4.5:1) on its background', () => {
    renderSession(task({ game: { name: 'Target Practice' }, primaryVideoUrl: YT }));
    const text = screen.getByText('🎮 Play on Magic Board: Target Practice');
    const fg = flatStyle(text).color;
    const { bg } = bgOf(text);
    expect(fg).toMatch(/^#/);
    expect(bg).toMatch(/^#/);
    expect(contrast(fg, bg)).toBeGreaterThanOrEqual(4.5);
  });

  it('AC-3: a game with no name shows no badge', () => {
    renderSession(task({ game: { type: 'x' }, primaryVideoUrl: YT }));
    expect(screen.queryByText(/Play on Magic Board/)).toBeNull();
  });
});

describe('ActiveTrainingScreen: media and the instructions card', () => {
  it('AC-8: a task with a video shows it as today', () => {
    renderSession(task({ primaryVideoUrl: YT, instructions: 'Step one' }));
    expect(hasPlayer()).toBe(true);
    expect(screen.queryByText('Step one')).toBeNull();
  });

  it('AC-9: no media hides the media area and shows the instructions card', () => {
    renderSession(task({ instructions: '1. Square up\n2. Shoot', primaryVideoUrl: null }));
    expect(hasPlayer()).toBe(false);
    expect(screen.getByText(/1\. Square up/)).toBeTruthy();
  });

  it('AC-9: a non-YouTube video URL (no playable video) also shows the card, not an empty frame', () => {
    renderSession(task({ instructions: 'Do it', primaryVideoUrl: 'https://example.com/form.mp4' }));
    expect(hasPlayer()).toBe(false);
    expect(screen.getByText('Do it')).toBeTruthy();
  });

  it('AC-10: an unknown media kind is treated as no media, with no error', () => {
    const spy = jest.spyOn(console, 'error').mockImplementation(() => {});
    renderSession(
      task({
        instructions: 'Read this',
        media: [{ kind: 'digital', url: null, content: { x: 1 } }],
        primaryVideoUrl: YT,
      })
    );
    expect(hasPlayer()).toBe(false);
    expect(screen.getByText('Read this')).toBeTruthy();
    expect(spy).not.toHaveBeenCalled();
    spy.mockRestore();
  });

  it('AC-11: no media and no steps shows name and description in the slot', () => {
    renderSession(task({ name: 'Free Throws', description: 'Shoot twenty' }));
    expect(hasPlayer()).toBe(false);
    // Name and description appear in the header and again in the card.
    expect(screen.getAllByText('Free Throws').length).toBe(2);
    expect(screen.getAllByText('Shoot twenty').length).toBe(2);
  });

  it('AC-12: a video that fails to load behaves as today (logs, no crash, player stays)', () => {
    const log = jest.spyOn(console, 'log').mockImplementation(() => {});
    renderSession(task({ primaryVideoUrl: YT }));
    const player = screen.UNSAFE_getByType('YoutubePlayer');
    player.props.onError('boom');
    expect(log).toHaveBeenCalledWith('YouTube Player Error:', 'boom');
    expect(hasPlayer()).toBe(true);
    log.mockRestore();
  });

  it('AC-13: no auth change (no auth reads or role checks gate the media area)', () => {
    const src = require('fs').readFileSync(require.resolve('../ActiveTrainingScreen'), 'utf8');
    expect(src).not.toMatch(/AuthContext|useAuth|(?<!accessibility)role/i);
  });

  it('AC-14: the instructions card fills the slot (scrolls, no fixed height, no clipping)', () => {
    renderSession(task({ instructions: 'Long\n'.repeat(60) }));
    const card = screen.getByTestId('instructions-card');
    const style = Object.assign({}, ...[card.props.style].flat(Infinity).filter(Boolean));
    expect(style.flex).toBe(1);
    expect(style.overflow).not.toBe('hidden');
    expect(style.height).toBeUndefined();
  });

  it('AC-15: the card shows steps, tips, safety notes and equipment', () => {
    renderSession(
      task({
        instructions: 'Step A',
        tips: 'Tip A',
        safetyNotes: 'Safe A',
        equipment: ['Ball', 'Cones'],
      })
    );
    expect(screen.getByText('Step A')).toBeTruthy();
    expect(screen.getByText('Tip A')).toBeTruthy();
    expect(screen.getByText('Safe A')).toBeTruthy();
    expect(screen.getByText(/Ball, Cones/)).toBeTruthy();
  });

  it('AC-15: plan details still shows steps, tips, safety notes and equipment', async () => {
    planApi.getProgramDetails.mockResolvedValue({
      programId: 'p',
      name: 'P',
      difficulty: 'medium',
      tasks: [task({ instructions: 'Step A', tips: 'Tip A', safetyNotes: 'Safe A', equipment: ['Ball'] })],
    });
    assignmentApi.checkProgramAssignment.mockResolvedValue({});
    render(<PlanDetailsScreen route={{ params: { programId: 'p' } }} navigation={{ goBack: jest.fn(), navigate: jest.fn() }} />);
    await screen.findAllByText('Form Shooting');
    expect(screen.getByText('Instructions')).toBeTruthy();
    expect(screen.getByText('Tips')).toBeTruthy();
    expect(screen.getByText('Safety Notes')).toBeTruthy();
    expect(screen.getByText('Equipment')).toBeTruthy();
  });

  it('AC-T1: media[0].kind decides when present, else primaryVideoUrl', () => {
    // media says video: shown, even with no primaryVideoUrl
    const a = renderSession(task({ media: [{ kind: 'video', url: YT }], primaryVideoUrl: null }));
    expect(hasPlayer()).toBe(true);
    a.unmount();
    // media empty array: falls back to primaryVideoUrl
    const b = renderSession(task({ media: [], primaryVideoUrl: YT }));
    expect(hasPlayer()).toBe(true);
    b.unmount();
    // no media key (older API): primaryVideoUrl rule
    renderSession(task({ primaryVideoUrl: YT }));
    expect(hasPlayer()).toBe(true);
  });
});
