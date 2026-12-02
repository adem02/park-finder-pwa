import { Link } from '@tanstack/react-router';
import { useId, useState } from 'react';
import {
  LOG_ACTIONS,
  NO_LOG_FILTER,
  workflowLoginOf,
  type LogAction,
  type ModerationLogEntry,
  type ModerationLogFilters,
} from '@domain/moderation/log';
import { SkeletonList } from '../../components/skeleton';
import { Button } from '../../components/button';
import { formatDayAndTime } from '../../format/format-date';
import { PROBLEM_REASON_LABELS } from '../parking/problem-report-labels';
import { CAPABILITY_LABELS, isCapability } from './capability-labels';
import { ROLE_LABELS, teamErrorMessage } from './team-sheets';
import { useModerationLog } from './use-team-moderation';
import consoleStyles from './moderation-console.module.css';
import styles from './moderation-page.module.css';

export const ACTION_LABELS: Record<LogAction | 'unknown', string> = {
  'comment.hidden': 'Commentaire masqué',
  'comment.restored': 'Commentaire restauré',
  'photo.hidden': 'Photo masquée',
  'photo.restored': 'Photo restaurée',
  'parking.flagged': 'Parking marqué « à vérifier »',
  'parking.unflagged': '« À vérifier » retiré',
  'reports.dismissed': 'Signalements classés',
  'user.warned': 'Avertissement',
  'user.muted': 'Parole coupée',
  'sanction.lifted': 'Sanction levée',
  'moderator.appointed': 'Modérateur nommé',
  'moderator.removed': 'Modérateur retiré',
  'admin.appointed': 'Admin nommé',
  'admin.removed': 'Admin retiré',
  'capability.granted': 'Capacité accordée',
  'capability.revoked': 'Capacité retirée',
  'super_admin.granted': 'Super-admin nommé',
  'super_admin.revoked': 'Super-admin retiré',
  unknown: 'Autre action',
};

const plural = (count: number, word: string) => `${count} ${word}${count > 1 ? 's' : ''}`;

const actorName = (entry: ModerationLogEntry): string => {
  const login = workflowLoginOf(entry);
  return login ? `${login} (GitHub)` : (entry.actor.username ?? 'un compte supprimé');
};

const actorRole = (entry: ModerationLogEntry): string =>
  entry.actor.role === 'workflow' ? 'workflow' : ROLE_LABELS[entry.actor.role];

const isReason = (value: string): value is keyof typeof PROBLEM_REASON_LABELS =>
  value in PROBLEM_REASON_LABELS;

/** Les faits courts gardés avec l'entrée, en clair (jamais le texte d'un contenu). */
function detailsOf({ action, details }: ModerationLogEntry): string[] {
  const parts: string[] = [];
  if (details.reasonCode && isReason(details.reasonCode)) {
    parts.push(PROBLEM_REASON_LABELS[details.reasonCode]);
  }
  const closed = Number(details.closedReports ?? 0);
  if (closed > 0) parts.push(`${plural(closed, 'signalement')} clos`);
  const count = Number(details.count ?? 0);
  if (action === 'reports.dismissed' && count > 0) parts.push(plural(count, 'signalement'));
  if (action === 'user.muted' && details.endsAt) {
    parts.push(
      details.endsAt === 'none'
        ? 'sans fin'
        : `jusqu’au ${formatDayAndTime(new Date(details.endsAt))}`,
    );
  }
  if (details.previousRole === 'moderator') parts.push('était modérateur');
  if (details.capability && isCapability(details.capability)) {
    parts.push(CAPABILITY_LABELS[details.capability]);
  }
  if (action === 'capability.granted' && details.expiresAt) {
    parts.push(
      details.expiresAt === 'none'
        ? 'sans fin'
        : `jusqu’au ${formatDayAndTime(new Date(details.expiresAt))}`,
    );
  }
  return parts;
}

/**
 * Le journal de l'équipe (PR 10b) : filtrer par action, et cliquer un nom pour ne garder que les
 * entrées de cette personne (qui agit ou qui est visée). Liste sur téléphone, tableau sur grand
 * écran.
 */
export function ModerationLog({ layout }: { layout: 'list' | 'table' }) {
  const [filters, setFilters] = useState<ModerationLogFilters>(NO_LOG_FILTER);
  const log = useModerationLog(filters);
  const actionId = useId();
  const entries = log.data?.pages.flatMap((page) => page.items) ?? [];
  const byPerson = (id: string, username: string) =>
    setFilters((current) => ({ ...current, person: { id, username } }));

  return (
    <>
      <div className={consoleStyles.filters}>
        <label htmlFor={actionId} className={styles.meta}>
          Action
        </label>
        <select
          id={actionId}
          className={consoleStyles.select}
          value={filters.action ?? ''}
          onChange={(event) =>
            setFilters((current) => ({
              ...current,
              action: (event.target.value || null) as LogAction | null,
            }))
          }
        >
          <option value="">Toutes</option>
          {LOG_ACTIONS.map((action) => (
            <option key={action} value={action}>
              {ACTION_LABELS[action]}
            </option>
          ))}
        </select>
        {filters.person && (
          <span className={consoleStyles.chip}>
            Entrées de {filters.person.username}
            <button
              type="button"
              aria-label="Retirer le filtre sur la personne"
              onClick={() => setFilters((current) => ({ ...current, person: null }))}
            >
              ✕
            </button>
          </span>
        )}
      </div>

      {log.isPending ? (
        <SkeletonList label="Chargement du journal" count={3} height={64} />
      ) : log.isError ? (
        <p className={styles.error} role="alert">
          {teamErrorMessage(log.error)}
        </p>
      ) : entries.length === 0 ? (
        <p className={styles.empty}>Aucune entrée.</p>
      ) : layout === 'table' ? (
        <LogTable entries={entries} onPerson={byPerson} />
      ) : (
        <LogList entries={entries} onPerson={byPerson} />
      )}
      {log.hasNextPage && (
        <Button
          variant="ghost"
          loading={log.isFetchingNextPage}
          onClick={() => void log.fetchNextPage()}
        >
          Voir plus
        </Button>
      )}
    </>
  );
}

type OnPerson = (id: string, username: string) => void;

function Actor({ entry, onPerson }: { entry: ModerationLogEntry; onPerson: OnPerson }) {
  const { username, id } = entry.actor;
  const name = actorName(entry);
  return (
    <>
      {username && !workflowLoginOf(entry) ? (
        <PersonButton name={name} onClick={() => onPerson(id, username)} />
      ) : (
        name
      )}{' '}
      <span className={styles.meta}>({actorRole(entry)})</span>
    </>
  );
}

function Target({ entry, onPerson }: { entry: ModerationLogEntry; onPerson: OnPerson }) {
  const { target } = entry;
  if (target.type === 'user') {
    const { username } = target;
    return username ? (
      <PersonButton name={username} onClick={() => onPerson(target.id, username)} />
    ) : (
      <>un compte supprimé</>
    );
  }
  const what =
    target.type === 'comment' ? 'commentaire · ' : target.type === 'photo' ? 'photo · ' : '';
  return (
    <>
      {what}
      {target.parkingId ? (
        <Link
          to="/parking/$parkingId"
          params={{ parkingId: target.parkingId }}
          className={styles.link}
        >
          {target.parkingName ?? 'parking supprimé'}
        </Link>
      ) : (
        'parking supprimé'
      )}
    </>
  );
}

function PersonButton({ name, onClick }: { name: string; onClick: () => void }) {
  return (
    <button
      type="button"
      className={consoleStyles.person}
      aria-label={`Voir les entrées de ${name}`}
      onClick={onClick}
    >
      {name}
    </button>
  );
}

function Why({ entry }: { entry: ModerationLogEntry }) {
  const details = detailsOf(entry);
  return (
    <>
      {entry.reason && <>« {entry.reason} »</>}
      {details.length > 0 && (
        <span className={styles.meta}>
          {entry.reason ? ' · ' : ''}
          {details.join(' · ')}
        </span>
      )}
    </>
  );
}

function LogList({
  entries,
  onPerson,
}: {
  entries: readonly ModerationLogEntry[];
  onPerson: OnPerson;
}) {
  return (
    <ul className={styles.list} aria-label="Journal">
      {entries.map((entry) => (
        <li key={entry.id} className={styles.card}>
          <p className={styles.cardHeader}>
            <strong>{ACTION_LABELS[entry.action]}</strong>
            <span className={styles.meta}>{formatDayAndTime(new Date(entry.createdAt))}</span>
          </p>
          <p className={styles.reason}>
            Par <Actor entry={entry} onPerson={onPerson} /> · sur{' '}
            <Target entry={entry} onPerson={onPerson} />
          </p>
          {(entry.reason || detailsOf(entry).length > 0) && (
            <p className={styles.reason}>
              <Why entry={entry} />
            </p>
          )}
        </li>
      ))}
    </ul>
  );
}

function LogTable({
  entries,
  onPerson,
}: {
  entries: readonly ModerationLogEntry[];
  onPerson: OnPerson;
}) {
  return (
    <div className={consoleStyles.tableWrap}>
      <table className={consoleStyles.table} aria-label="Journal">
        <thead>
          <tr>
            <th scope="col">Quand</th>
            <th scope="col">Qui</th>
            <th scope="col">Action</th>
            <th scope="col">Sur</th>
            <th scope="col">Motif</th>
          </tr>
        </thead>
        <tbody>
          {entries.map((entry) => (
            <tr key={entry.id}>
              <td>{formatDayAndTime(new Date(entry.createdAt))}</td>
              <td>
                <Actor entry={entry} onPerson={onPerson} />
              </td>
              <td>{ACTION_LABELS[entry.action]}</td>
              <td>
                <Target entry={entry} onPerson={onPerson} />
              </td>
              <td>
                <Why entry={entry} />
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
