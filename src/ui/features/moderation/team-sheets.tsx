import { useId, useState } from 'react';
import {
  BadRequestError,
  ConflictError,
  ForbiddenError,
} from '@application/errors/gateway.errors';
import type { ModerationReason, TeamRole } from '@domain/moderation/moderation';
import {
  InvalidModerationDecisionError,
  InvalidSanctionError,
  MODERATION_NOTE_MAX_LENGTH,
  MUTE_DURATIONS,
  allowedMuteDurations,
  ModerationDecisionDraft,
  SANCTION_REASON_MAX_LENGTH,
  type ModeratedItem,
  type ModeratedTarget,
  type MuteDuration,
  type PendingReportView,
  type TeamPerson,
} from '@domain/moderation/team';
import { InvalidTeamReasonError, TEAM_REASON_MAX_LENGTH } from '@domain/moderation/team-members';
import { Button } from '../../components/button';
import { ChoiceChips } from '../../components/choice-chips';
import { Sheet } from '../../components/sheet';
import { formatDay, formatDayAndTime } from '../../format/format-date';
import { parkingErrorMessage } from '../parking/messages';
import { PROBLEM_REASON_LABELS } from '../parking/problem-report-labels';
import { useMyModeration } from './use-my-moderation';
import {
  useDismissReports,
  useModerateContent,
  useSanctionPerson,
  useUndoModeration,
  useUserSanctions,
} from './use-team-moderation';
import styles from './team.module.css';

export const ROLE_LABELS: Record<TeamRole, string> = {
  user: 'utilisateur',
  moderator: 'modérateur',
  admin: 'admin',
  super_admin: 'super-admin',
};

const DURATION_LABELS: Record<MuteDuration, string> = {
  '24h': '24 h',
  '7d': '7 jours',
  '30d': '30 jours',
  indefinite: 'Sans fin',
};

export const reportReasonLabel = (reason: PendingReportView['reason']): string =>
  reason === 'downvoted' ? 'Très mal noté' : PROBLEM_REASON_LABELS[reason];

/** Message lisible pour une action de l'équipe refusée. */
export function teamErrorMessage(error: Error): string {
  if (error instanceof ForbiddenError) return 'Votre rang ne permet pas cette action.';
  if (error instanceof ConflictError) {
    if (error.code === 'AlreadyMutedException') {
      return 'La parole de cette personne est déjà coupée. Levez-la d’abord pour changer la durée.';
    }
    if (error.code === 'ReportsAlreadyHandledException') {
      return 'Un membre de l’équipe a déjà traité ces signalements.';
    }
    if (error.code === 'ParkingPhotosFullException') {
      return 'Le parking montre déjà 3 photos : impossible de restaurer celle-ci.';
    }
    if (error.code === 'CannotAppointMutedPersonException') {
      return 'La parole de cette personne est coupée : levez la sanction avant de la nommer.';
    }
    if (error.code === 'HasAnotherTeamRoleException') {
      return 'Cette personne a changé de rôle entre-temps. La liste est rechargée.';
    }
    if (error.code === 'CapabilityForAdminsOnlyException') {
      return 'Cette personne n’est plus admin : les capacités ne vont qu’aux admins.';
    }
  }
  if (error instanceof BadRequestError && error.code === 'InvalidCapabilityExpiryException') {
    return 'La date de fin doit être dans le futur.';
  }
  if (error instanceof InvalidTeamReasonError) {
    return `Écrivez un motif (${TEAM_REASON_MAX_LENGTH} caractères maximum) : il ira au journal.`;
  }
  if (error instanceof InvalidModerationDecisionError) {
    return error.reason === 'note-required'
      ? 'Ajoutez une note quand vous choisissez « Autre ».'
      : error.reason === 'note-too-long'
        ? `La note est trop longue (${MODERATION_NOTE_MAX_LENGTH} caractères maximum).`
        : 'Choisissez un motif dans la liste.';
  }
  if (error instanceof InvalidSanctionError) {
    return `Écrivez un motif (${SANCTION_REASON_MAX_LENGTH} caractères maximum) : la personne le lira.`;
  }
  return parkingErrorMessage(error);
}

/** « Signalé N fois », pour l'équipe. */
export function ReportedPill({ count }: { count: number }) {
  if (count === 0) return null;
  return <span className={styles.reported}>Signalé {count} fois</span>;
}

/** Les signalements en attente d'un contenu : motif, précision, qui. */
export function PendingReports({ reports }: { reports: readonly PendingReportView[] }) {
  if (reports.length === 0) return null;
  return (
    <ul className={styles.reports} aria-label="Signalements en attente">
      {reports.map((report) => (
        <li key={report.id}>
          <strong>{reportReasonLabel(report.reason)}</strong>
          {report.details ? ` : « ${report.details} »` : ''}
          <span className={styles.reporter}>
            {report.reporter.isSystem ? ' · automatique' : ` · ${report.reporter.username}`}
          </span>
        </li>
      ))}
    </ul>
  );
}

/** Une décision vue par l'équipe : motif, qui l'a prise (avec son rang d'alors), quand. */
export function TeamDecisionNotice({ item }: { item: ModeratedItem }) {
  const { decision } = item;
  if (!decision) return null;
  return (
    <p className={styles.decision}>
      {decision.state === 'hidden' ? 'Masqué' : 'À vérifier'} :{' '}
      {PROBLEM_REASON_LABELS[decision.reason].toLowerCase()}
      {decision.note ? ` (${decision.note})` : ''} · par{' '}
      {decision.decidedBy.username ?? 'un compte supprimé'} ({ROLE_LABELS[decision.decidedBy.role]})
      · {formatDay(new Date(decision.decidedAt))}
    </p>
  );
}

export const DECIDE_LABEL: Record<ModeratedItem['kind'], string> = {
  comment: 'Masquer',
  photo: 'Masquer la photo',
  parking: 'Marquer « à vérifier »',
};

const UNDO_LABEL: Record<ModeratedItem['kind'], string> = {
  comment: 'Restaurer',
  photo: 'Restaurer la photo',
  parking: 'Retirer « à vérifier »',
};

const TITLE: Record<ModeratedItem['kind'], string> = {
  comment: 'Modérer ce commentaire',
  photo: 'Modérer cette photo',
  parking: 'Modérer ce parking',
};

/**
 * Le menu « Modérer » d'un contenu sur la fiche (PR 10a). Il ne propose que ce que l'API a dit
 * possible (`canModerate`, `canUndo`, `canSanctionAuthor`) : aucune règle de rang ici.
 */
export function TeamActionsSheet({
  item,
  parkingId,
  onClose,
}: {
  item: ModeratedItem | null;
  parkingId: string;
  onClose: () => void;
}) {
  const [view, setView] = useState<'menu' | 'decide' | 'sanction'>('menu');
  const close = () => {
    setView('menu');
    onClose();
  };
  const title = item
    ? view === 'decide'
      ? DECIDE_LABEL[item.kind]
      : view === 'sanction'
        ? `Sanctionner ${item.author.username}`
        : TITLE[item.kind]
    : '';

  return (
    <Sheet open={item !== null} title={title} onClose={close}>
      {item && view === 'menu' && (
        <ActionsMenu
          item={item}
          parkingId={parkingId}
          onDecide={() => setView('decide')}
          onSanction={() => setView('sanction')}
          onDone={close}
        />
      )}
      {item && view === 'decide' && (
        <DecisionForm
          target={{ kind: item.kind, id: item.id }}
          parkingId={parkingId}
          onDone={close}
        />
      )}
      {item && view === 'sanction' && <SanctionForm person={item.author} onDone={close} />}
    </Sheet>
  );
}

function ActionsMenu({
  item,
  parkingId,
  onDecide,
  onSanction,
  onDone,
}: {
  item: ModeratedItem;
  parkingId: string;
  onDecide: () => void;
  onSanction: () => void;
  onDone: () => void;
}) {
  const undo = useUndoModeration(parkingId);
  const dismiss = useDismissReports(parkingId);
  const error = undo.error ?? dismiss.error;
  const target = { kind: item.kind, id: item.id };

  return (
    <div className={styles.menu}>
      <p className={styles.meta}>
        Par {item.author.username} ({ROLE_LABELS[item.author.role]})
      </p>
      <PendingReports reports={item.pendingReports} />
      <TeamDecisionNotice item={item} />

      {item.canModerate && item.decision === null && (
        <Button block onClick={onDecide}>
          {DECIDE_LABEL[item.kind]}
        </Button>
      )}
      {item.canUndo && (
        <Button
          block
          variant="secondary"
          loading={undo.isPending}
          onClick={() => undo.mutate(target, { onSuccess: onDone })}
        >
          {UNDO_LABEL[item.kind]}
        </Button>
      )}
      {item.decision !== null && !item.canUndo && (
        <p className={styles.meta}>
          Décision d’un rang égal ou supérieur au vôtre : vous ne pouvez pas la défaire.
        </p>
      )}
      {item.canModerate && item.pendingReports.length > 0 && (
        <Button
          block
          variant="secondary"
          loading={dismiss.isPending}
          onClick={() =>
            dismiss.mutate(
              item.pendingReports.map((report) => report.id),
              { onSuccess: onDone },
            )
          }
        >
          Classer sans suite ({item.pendingReports.length})
        </Button>
      )}
      {item.canSanctionAuthor && (
        <Button block variant="danger" onClick={onSanction}>
          Sanctionner {item.author.username}
        </Button>
      )}
      {!item.canModerate && !item.canUndo && !item.canSanctionAuthor && (
        <p className={styles.meta}>
          Contenu d’un rang égal ou supérieur au vôtre : aucune action possible.
        </p>
      )}
      {error && (
        <p className={styles.error} role="alert">
          {teamErrorMessage(error)}
        </p>
      )}
    </div>
  );
}

/** Masquer ou marquer « à vérifier » : un motif de la liste du contenu, une note. */
export function DecisionForm({
  target,
  parkingId,
  onDone,
}: {
  target: ModeratedTarget;
  parkingId: string;
  onDone: () => void;
}) {
  const [reason, setReason] = useState<ModerationReason | null>(null);
  const [note, setNote] = useState('');
  const moderate = useModerateContent(parkingId);
  const noteId = useId();
  const length = note.trim().length;
  const canSubmit =
    reason !== null && length <= MODERATION_NOTE_MAX_LENGTH && (reason !== 'other' || length > 0);
  const options = ModerationDecisionDraft.reasonsFor(target.kind).map((value) => ({
    value,
    label: PROBLEM_REASON_LABELS[value],
  }));

  return (
    <form
      className={styles.form}
      onSubmit={(event) => {
        event.preventDefault();
        if (reason) moderate.mutate({ target, reason, note }, { onSuccess: onDone });
      }}
    >
      <ChoiceChips legend="Motif" options={options} value={reason} onChange={setReason} />
      <label htmlFor={noteId} className={styles.label}>
        {reason === 'other' ? 'Note (obligatoire)' : 'Note (facultative)'}
      </label>
      <textarea
        id={noteId}
        className={styles.textarea}
        rows={3}
        value={note}
        onChange={(event) => setNote(event.target.value)}
      />
      <p className={styles.meta}>
        {target.kind === 'parking'
          ? 'Le motif et la note s’afficheront à tous dans le bandeau du parking.'
          : 'L’auteur verra le motif et la note.'}
      </p>
      {moderate.isError && (
        <p className={styles.error} role="alert">
          {teamErrorMessage(moderate.error)}
        </p>
      )}
      <Button type="submit" block loading={moderate.isPending} disabled={!canSubmit}>
        {DECIDE_LABEL[target.kind]}
      </Button>
    </form>
  );
}

/** Avertir, ou couper la parole pour une durée que le rang permet (les autres sont barrées). */
export function SanctionForm({ person, onDone }: { person: TeamPerson; onDone: () => void }) {
  const { access } = useMyModeration();
  const allowed = allowedMuteDurations(access);
  const [type, setType] = useState<'warning' | 'mute'>('mute');
  const [duration, setDuration] = useState<MuteDuration>(allowed[0] ?? '24h');
  const [reason, setReason] = useState('');
  const history = useUserSanctions(person.id, true);
  const sanction = useSanctionPerson();
  const reasonId = useId();
  const durationName = useId();
  const length = reason.trim().length;
  const recent = history.data?.slice(0, 3) ?? [];

  return (
    <form
      className={styles.form}
      onSubmit={(event) => {
        event.preventDefault();
        sanction.mutate({ userId: person.id, type, reason, duration }, { onSuccess: onDone });
      }}
    >
      <ChoiceChips
        legend="Sanction"
        options={[
          { value: 'warning', label: 'Avertir' },
          { value: 'mute', label: 'Couper la parole' },
        ]}
        value={type}
        onChange={setType}
      />
      {type === 'mute' && (
        <fieldset className={styles.durations}>
          <legend className={styles.label}>Durée</legend>
          {MUTE_DURATIONS.map((value) => {
            const disabled = !allowed.includes(value);
            return (
              <label key={value} className={styles.duration} data-disabled={disabled || undefined}>
                <input
                  type="radio"
                  name={durationName}
                  checked={duration === value}
                  disabled={disabled}
                  onChange={() => setDuration(value)}
                />
                {DURATION_LABELS[value]}
              </label>
            );
          })}
        </fieldset>
      )}
      <label htmlFor={reasonId} className={styles.label}>
        Motif (la personne le lira)
      </label>
      <textarea
        id={reasonId}
        className={styles.textarea}
        rows={3}
        value={reason}
        onChange={(event) => setReason(event.target.value)}
      />
      {recent.length > 0 && (
        <div className={styles.history} aria-label="Sanctions récentes">
          <p className={styles.label}>Déjà sanctionné</p>
          <ul>
            {recent.map((item) => (
              <li key={item.id}>
                {item.type === 'mute' ? 'Parole coupée' : 'Avertissement'} le{' '}
                {formatDay(new Date(item.startsAt))}
                {item.inForce && item.endsAt
                  ? `, jusqu’au ${formatDayAndTime(new Date(item.endsAt))}`
                  : ''}
                {item.inForce ? ' (en cours)' : ''} · par {item.issuedBy.username ?? '—'}
              </li>
            ))}
          </ul>
        </div>
      )}
      {sanction.isError && (
        <p className={styles.error} role="alert">
          {teamErrorMessage(sanction.error)}
        </p>
      )}
      <Button
        type="submit"
        block
        variant="danger"
        loading={sanction.isPending}
        disabled={length === 0 || length > SANCTION_REASON_MAX_LENGTH}
      >
        {type === 'mute' ? 'Couper la parole' : 'Avertir'}
      </Button>
    </form>
  );
}
