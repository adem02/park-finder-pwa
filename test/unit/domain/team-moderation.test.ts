import { describe, expect, it } from 'vitest';
import { TeamAccess, type TeamRole } from '@domain/moderation/moderation';
import {
  InvalidModerationDecisionError,
  InvalidSanctionError,
  MODERATION_NOTE_MAX_LENGTH,
  ModerationDecisionDraft,
  SANCTION_REASON_MAX_LENGTH,
  SanctionDraft,
  hasTeamActions,
  targetOfQueueItem,
  type ModeratedItem,
  type QueueItem,
} from '@domain/moderation/team';

const anItem = (overrides: Partial<ModeratedItem> = {}): ModeratedItem => ({
  kind: 'comment',
  id: 'c1',
  author: { id: 'u1', username: 'troll', role: 'user' },
  decision: null,
  pendingReports: [],
  canModerate: false,
  canUndo: false,
  canSanctionAuthor: false,
  ...overrides,
});

describe('ModerationDecisionDraft', () => {
  it('n’accepte que les motifs du type de contenu', () => {
    expect(ModerationDecisionDraft.create({ kind: 'parking', reason: 'paying' }).ok).toBe(true);
    const wrong = ModerationDecisionDraft.create({ kind: 'comment', reason: 'paying' });
    expect(!wrong.ok && wrong.error).toEqual(
      new InvalidModerationDecisionError('reason-not-allowed'),
    );
  });

  it('exige une note avec « autre », et la nettoie', () => {
    const empty = ModerationDecisionDraft.create({ kind: 'photo', reason: 'other', note: '   ' });
    expect(!empty.ok && empty.error.reason).toBe('note-required');

    const ok = ModerationDecisionDraft.create({
      kind: 'photo',
      reason: 'other',
      note: '  Visage  ',
    });
    expect(ok.ok && ok.value.note).toBe('Visage');
  });

  it('refuse une note trop longue, et oublie une note vide', () => {
    const long = ModerationDecisionDraft.create({
      kind: 'comment',
      reason: 'spam',
      note: 'x'.repeat(MODERATION_NOTE_MAX_LENGTH + 1),
    });
    expect(!long.ok && long.error.reason).toBe('note-too-long');

    const blank = ModerationDecisionDraft.create({ kind: 'comment', reason: 'spam', note: ' ' });
    expect(blank.ok && blank.value.note).toBeNull();
  });
});

describe('SanctionDraft', () => {
  it('garde la durée d’une parole coupée, pas celle d’un avertissement', () => {
    const mute = SanctionDraft.create({ type: 'mute', reason: ' Pubs ', duration: '7d' });
    expect(mute.ok && [mute.value.reason, mute.value.duration]).toEqual(['Pubs', '7d']);

    const warning = SanctionDraft.create({ type: 'warning', reason: 'Ton' });
    expect(warning.ok && warning.value.duration).toBeNull();
  });

  it('exige un motif, la personne le lira', () => {
    const empty = SanctionDraft.create({ type: 'warning', reason: '  ' });
    expect(!empty.ok && empty.error).toBeInstanceOf(InvalidSanctionError);
    const long = SanctionDraft.create({
      type: 'warning',
      reason: 'x'.repeat(SANCTION_REASON_MAX_LENGTH + 1),
    });
    expect(long.ok).toBe(false);
  });
});

describe('hasTeamActions', () => {
  it('rien à faire ni à lire : pas de menu', () => {
    expect(hasTeamActions(anItem())).toBe(false);
  });

  it('un menu dès qu’il y a une action permise ou des signalements à lire', () => {
    expect(hasTeamActions(anItem({ canModerate: true }))).toBe(true);
    expect(hasTeamActions(anItem({ canUndo: true }))).toBe(true);
    expect(hasTeamActions(anItem({ canSanctionAuthor: true }))).toBe(true);
    expect(
      hasTeamActions(
        anItem({
          pendingReports: [
            {
              id: 'r1',
              reason: 'spam',
              details: null,
              reportedAt: '2026-11-20T09:00:00.000Z',
              reporter: { id: 'u2', username: 'voisin', isSystem: false },
            },
          ],
        }),
      ),
    ).toBe(true);
  });

  it('masquer n’est plus proposé sur un contenu déjà masqué', () => {
    const decided = anItem({
      canModerate: true,
      decision: {
        state: 'hidden',
        reason: 'spam',
        note: null,
        decidedAt: '2026-11-20T09:00:00.000Z',
        decidedBy: { id: 'a1', username: 'chef', role: 'admin' },
      },
    });
    expect(hasTeamActions(decided)).toBe(false);
  });
});

describe('targetOfQueueItem', () => {
  const queueItem = (target: Partial<QueueItem['target']>): QueueItem => ({
    target: {
      kind: 'parking',
      parkingId: 'p1',
      parkingName: 'Erlon',
      commentId: null,
      commentContent: null,
      photoId: null,
      photoUrl: null,
      ...target,
    },
    author: { id: 'u1', username: 'troll', role: 'user' },
    access: 'actionable',
    reports: [],
    oldestReportedAt: '2026-11-20T09:00:00.000Z',
  });

  it('vise le commentaire, la photo, ou le parking', () => {
    expect(targetOfQueueItem(queueItem({ kind: 'comment', commentId: 'c1' }))).toEqual({
      kind: 'comment',
      id: 'c1',
    });
    expect(targetOfQueueItem(queueItem({ kind: 'photo', photoId: 'ph1' }))).toEqual({
      kind: 'photo',
      id: 'ph1',
    });
    expect(targetOfQueueItem(queueItem({}))).toEqual({ kind: 'parking', id: 'p1' });
  });
});

describe('TeamAccess.hasModerationView', () => {
  it.each([
    ['user', false],
    ['moderator', false],
    ['admin', true],
    ['super_admin', true],
  ] as [TeamRole, boolean][])('%s : %s', (role, expected) => {
    expect(TeamAccess.fromSnapshot({ role, permissions: [] }).hasModerationView()).toBe(expected);
  });
});
