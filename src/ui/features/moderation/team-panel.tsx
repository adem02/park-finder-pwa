import { useId, useRef, useState, type KeyboardEvent } from 'react';
import { CAPABILITIES, type CapabilityGrant } from '@domain/moderation/moderation';
import {
  PERSON_SEARCH_MIN_LENGTH,
  TEAM_REASON_MAX_LENGTH,
  capabilityRowsOf,
  dayOf,
  planCapabilityChanges,
  type AppointableRole,
  type CapabilityRow,
  type PersonSearchResult,
  type TeamGrantor,
  type TeamMember,
} from '@domain/moderation/team-members';
import { CapabilityUpdateFailure } from '@application/moderation/team-management.use-cases';
import { SkeletonList } from '../../components/skeleton';
import { Button } from '../../components/button';
import { Sheet } from '../../components/sheet';
import { formatDay, formatShortDay } from '../../format/format-date';
import { useNow } from '../../hooks/use-now';
import { useSession } from '../auth/use-session';
import {
  CAPABILITY_COUNT,
  CAPABILITY_HINTS,
  CAPABILITY_LABELS,
  UPCOMING_CAPABILITIES,
} from './capability-labels';
import { ROLE_LABELS, teamErrorMessage } from './team-sheets';
import { useMyModeration } from './use-my-moderation';
import {
  useAppointTeamMember,
  usePeopleSearch,
  useRemoveTeamMember,
  useTeam,
  useUpdateCapabilities,
} from './use-team-management';
import consoleStyles from './moderation-console.module.css';
import pageStyles from './moderation-page.module.css';
import styles from './team-panel.module.css';
import formStyles from './team.module.css';

const APPOINT_LABELS: Record<AppointableRole, string> = {
  moderator: 'Nommer modérateur',
  admin: 'Nommer admin',
};

const REMOVE_LABELS: Record<AppointableRole, string> = {
  moderator: 'Retirer le rôle de modérateur',
  admin: 'Retirer le rôle d’admin',
};

const capitalize = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

/** Qui a nommé : « vous » si c'est moi, le pseudo, ou le login GitHub du workflow. */
const grantorName = (grantor: TeamGrantor, myId: string | null): string =>
  grantor.kind === 'workflow'
    ? `${grantor.login} (GitHub)`
    : grantor.id === myId
      ? 'vous'
      : (grantor.username ?? 'un compte supprimé');

const useMyId = (): string | null => useSession().data?.id ?? null;

/** « 2 sur 4 » pour un admin (les capacités à venir comptent) ; « — » sinon. */
const capabilityCount = (member: TeamMember): string =>
  member.role === 'admin' ? `${member.capabilities.length} sur ${CAPABILITY_COUNT}` : '—';

/**
 * L'onglet « Équipe » (PR 13, maquette v2) : qui est dans l'équipe, qui l'a nommé et quand ;
 * nommer quelqu'un ; retirer un membre ; régler les capacités d'un admin (super-admin). Les boutons
 * suivent les réponses de l'API (`canRemove`, `canAppointAs`). Liste sur téléphone, tableau avec
 * détail sur grand écran (le titre et « Nommer… » sur la même ligne).
 */
export function TeamPanel({ layout, title }: { layout: 'list' | 'table'; title?: string }) {
  const team = useTeam();
  const [appointing, setAppointing] = useState(false);

  return (
    <>
      {layout === 'table' ? (
        <div className={styles.header}>
          {title && <h1 className={consoleStyles.title}>{title}</h1>}
          <Button size="sm" aria-label="Nommer quelqu’un" onClick={() => setAppointing(true)}>
            Nommer…
          </Button>
        </div>
      ) : (
        <Button block onClick={() => setAppointing(true)}>
          Nommer quelqu’un
        </Button>
      )}
      {team.isPending ? (
        <SkeletonList label="Chargement de l’équipe" count={3} height={72} />
      ) : team.isError ? (
        <p className={pageStyles.error} role="alert">
          {teamErrorMessage(team.error)}
        </p>
      ) : team.data.length === 0 ? (
        <p className={pageStyles.empty}>Personne dans l’équipe que vous gérez.</p>
      ) : layout === 'table' ? (
        <TeamTable members={team.data} />
      ) : (
        <TeamList members={team.data} />
      )}
      <Sheet open={appointing} title="Nommer quelqu’un" onClose={() => setAppointing(false)}>
        {appointing && <AppointForm onDone={() => setAppointing(false)} />}
      </Sheet>
    </>
  );
}

function TeamList({ members }: { members: readonly TeamMember[] }) {
  const myId = useMyId();
  const [openId, setOpenId] = useState<string | null>(null);
  const open = members.find((member) => member.userId === openId) ?? null;

  return (
    <>
      <ul className={pageStyles.list} aria-label="Membres de l’équipe">
        {members.map((member) => (
          <li key={member.userId} className={pageStyles.card}>
            <p className={pageStyles.cardHeader}>
              <strong>{member.username}</strong>
              <span className={styles.rolePill}>{capitalize(ROLE_LABELS[member.role])}</span>
            </p>
            <p className={pageStyles.meta}>
              Nommé le {formatShortDay(new Date(member.grantedAt))}, par{' '}
              {grantorName(member.grantedBy, myId)}
            </p>
            {member.role === 'admin' && (
              <p className={pageStyles.meta}>Capacités : {capabilityCount(member)}</p>
            )}
            <div className={pageStyles.actions}>
              <Button
                variant="secondary"
                aria-label={`Gérer ${member.username}`}
                onClick={() => setOpenId(member.userId)}
              >
                Gérer
              </Button>
            </div>
          </li>
        ))}
      </ul>
      <Sheet open={open !== null} title={open?.username ?? ''} onClose={() => setOpenId(null)}>
        {open && <MemberDetails member={open} onRemoved={() => setOpenId(null)} />}
      </Sheet>
    </>
  );
}

function TeamTable({ members }: { members: readonly TeamMember[] }) {
  const myId = useMyId();
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const rows = useRef<(HTMLTableRowElement | null)[]>([]);
  const selectedIndex = Math.max(
    0,
    members.findIndex((member) => member.userId === selectedId),
  );
  const selected = members[selectedIndex] ?? null;

  const select = (index: number) => {
    const member = members[index];
    if (!member) return;
    setSelectedId(member.userId);
    rows.current[index]?.focus();
  };
  const onKeyDown = (event: KeyboardEvent) => {
    if (event.key === 'ArrowDown') select(selectedIndex + 1);
    else if (event.key === 'ArrowUp') select(selectedIndex - 1);
    else return;
    event.preventDefault();
  };

  return (
    <div className={consoleStyles.split}>
      <div className={consoleStyles.tableWrap}>
        <table className={consoleStyles.table} role="grid" aria-label="Membres de l’équipe">
          <thead>
            <tr>
              <th scope="col">Personne</th>
              <th scope="col">Rôle</th>
              <th scope="col">Capacités</th>
              <th scope="col">Nommé</th>
            </tr>
          </thead>
          <tbody onKeyDown={onKeyDown}>
            {members.map((member, index) => {
              const isSelected = member === selected;
              return (
                <tr
                  key={member.userId}
                  ref={(row) => {
                    rows.current[index] = row;
                  }}
                  aria-selected={isSelected}
                  tabIndex={isSelected ? 0 : -1}
                  onClick={() => select(index)}
                >
                  <td>{member.username}</td>
                  <td>{capitalize(ROLE_LABELS[member.role])}</td>
                  <td>{capabilityCount(member)}</td>
                  <td>
                    {formatShortDay(new Date(member.grantedAt))}, par{' '}
                    {grantorName(member.grantedBy, myId)}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      {selected && (
        <aside className={consoleStyles.detail} aria-label="Détail du membre">
          <div className={styles.detailHeader}>
            <h2 className={styles.detailTitle}>{selected.username}</h2>
            <span className={styles.rolePill}>{capitalize(ROLE_LABELS[selected.role])}</span>
          </div>
          <MemberDetails
            key={selected.userId}
            member={selected}
            compact
            onRemoved={() => undefined}
          />
        </aside>
      )}
    </div>
  );
}

/**
 * Le détail d'un membre : qui l'a nommé, puis selon le cas le formulaire des capacités (un admin vu
 * par le super-admin, avec « Retirer le rôle d'admin » à côté d'« Enregistrer »), ou « Retirer ».
 */
function MemberDetails({
  member,
  compact = false,
  onRemoved,
}: {
  member: TeamMember;
  compact?: boolean;
  onRemoved: () => void;
}) {
  const { access } = useMyModeration();
  const myId = useMyId();
  const role = member.role === 'moderator' || member.role === 'admin' ? member.role : null;

  return (
    <div className={styles.details}>
      <p className={pageStyles.meta}>
        Nommé le {formatDay(new Date(member.grantedAt))}, par {grantorName(member.grantedBy, myId)}
      </p>
      {member.role === 'admin' && access.can('admins.manage') ? (
        <CapabilitiesForm member={member} compact={compact} onRemoved={onRemoved} />
      ) : role && member.canRemove ? (
        <RemoveForm member={member} role={role} compact={compact} onDone={onRemoved} />
      ) : member.role === 'super_admin' ? (
        <p className={pageStyles.meta}>
          Un super-admin se nomme et se retire par le workflow GitHub.
        </p>
      ) : (
        <p className={pageStyles.meta}>Votre rang ne permet pas de retirer ce membre.</p>
      )}
    </div>
  );
}

function ReasonField({ value, onChange }: { value: string; onChange: (value: string) => void }) {
  const id = useId();
  return (
    <>
      <label htmlFor={id} className={formStyles.label}>
        Motif (facultatif, gardé au journal)
      </label>
      <textarea
        id={id}
        className={formStyles.textarea}
        rows={2}
        value={value}
        onChange={(event) => onChange(event.target.value)}
      />
    </>
  );
}

/** Le motif est facultatif ; seul un motif trop long bloque l'envoi. */
const reasonOk = (reason: string) => reason.trim().length <= TEAM_REASON_MAX_LENGTH;

const removeNote = (member: TeamMember, role: AppointableRole) =>
  role === 'admin'
    ? 'Retirer le rôle fait perdre toutes les capacités ; les modérateurs qu’il a nommés restent.'
    : `Retirer le rôle : ${member.username} redevient utilisateur.`;

function RemoveForm({
  member,
  role,
  compact,
  onDone,
}: {
  member: TeamMember;
  role: AppointableRole;
  compact: boolean;
  onDone: () => void;
}) {
  const [reason, setReason] = useState('');
  const remove = useRemoveTeamMember();

  return (
    <form
      className={formStyles.form}
      aria-label={`Retirer ${member.username}`}
      onSubmit={(event) => {
        event.preventDefault();
        remove.mutate({ userId: member.userId, role, reason }, { onSuccess: onDone });
      }}
    >
      <ReasonField value={reason} onChange={setReason} />
      {remove.isError && (
        <p className={formStyles.error} role="alert">
          {teamErrorMessage(remove.error)}
        </p>
      )}
      <div className={pageStyles.actions}>
        <Button
          type="submit"
          variant="danger"
          size={compact ? 'sm' : 'md'}
          loading={remove.isPending}
          disabled={!reasonOk(reason)}
        >
          {REMOVE_LABELS[role]}
        </Button>
      </div>
      <p className={pageStyles.meta}>{removeNote(member, role)}</p>
    </form>
  );
}

/** Empreinte des capacités en vigueur : le formulaire repart de l'état réel quand elle change. */
const fingerprint = (grants: readonly CapabilityGrant[]) =>
  grants.map((grant) => `${grant.name}:${grant.expiresAt ?? ''}`).join('|');

/**
 * Les capacités d'un admin (maquette v2) : une case et une date de fin facultative par capacité,
 * les capacités à venir grisées, un motif commun ; « Enregistrer » envoie un appel par case changée,
 * « Retirer le rôle d'admin » à côté. Après un refus, l'écran dit lequel et repart de l'état relu.
 */
function CapabilitiesForm({
  member,
  compact,
  onRemoved,
}: {
  member: TeamMember;
  compact: boolean;
  onRemoved: () => void;
}) {
  const today = dayOf(useNow().toISOString());
  const [rows, setRows] = useState<CapabilityRow[]>(() =>
    capabilityRowsOf(CAPABILITIES, member.capabilities),
  );
  const [seen, setSeen] = useState(() => fingerprint(member.capabilities));
  const [reason, setReason] = useState('');
  const update = useUpdateCapabilities();
  const remove = useRemoveTeamMember();
  const size = compact ? 'sm' : 'md';

  // L'état réel a changé (enregistrement, autre super-admin) : on repart de lui.
  const current = fingerprint(member.capabilities);
  if (current !== seen) {
    setSeen(current);
    setRows(capabilityRowsOf(CAPABILITIES, member.capabilities));
  }

  const changes = planCapabilityChanges(member.capabilities, rows);
  const setRow = (name: CapabilityRow['name'], patch: Partial<CapabilityRow>) =>
    setRows((all) => all.map((row) => (row.name === name ? { ...row, ...patch } : row)));

  return (
    <form
      className={formStyles.form}
      aria-label="Capacités"
      onSubmit={(event) => {
        event.preventDefault();
        update.mutate(
          { userId: member.userId, current: member.capabilities, rows, reason },
          { onSuccess: () => setReason('') },
        );
      }}
    >
      <p className={styles.kind}>Capacités (en plus du socle d’admin)</p>
      <div className={styles.capabilities}>
        {rows.map((row) => (
          <CapabilityLine
            key={row.name}
            row={row}
            today={today}
            onChange={(patch) => setRow(row.name, patch)}
          />
        ))}
        {UPCOMING_CAPABILITIES.map((upcoming) => (
          <div key={upcoming.label} className={styles.capability} data-upcoming>
            <input type="checkbox" disabled aria-label={`${upcoming.label} (à venir)`} />
            <span>
              <span className={styles.capabilityName}>{upcoming.label}</span>
              <span className={pageStyles.meta}>{upcoming.hint}</span>
            </span>
            <span className={pageStyles.meta}>à venir</span>
          </div>
        ))}
      </div>
      <ReasonField value={reason} onChange={setReason} />
      {update.isError && (
        <p className={formStyles.error} role="alert">
          {capabilityErrorMessage(update.error)}
        </p>
      )}
      {remove.isError && (
        <p className={formStyles.error} role="alert">
          {teamErrorMessage(remove.error)}
        </p>
      )}
      <div className={pageStyles.actions}>
        <Button
          type="submit"
          size={size}
          loading={update.isPending}
          disabled={changes.length === 0 || !reasonOk(reason)}
        >
          Enregistrer
        </Button>
        {member.canRemove && (
          <Button
            variant="danger"
            size={size}
            loading={remove.isPending}
            disabled={!reasonOk(reason)}
            onClick={() =>
              remove.mutate(
                { userId: member.userId, role: 'admin', reason },
                { onSuccess: onRemoved },
              )
            }
          >
            {REMOVE_LABELS.admin}
          </Button>
        )}
      </div>
      {member.canRemove && <p className={pageStyles.meta}>{removeNote(member, 'admin')}</p>}
    </form>
  );
}

function CapabilityLine({
  row,
  today,
  onChange,
}: {
  row: CapabilityRow;
  today: string;
  onChange: (patch: Partial<CapabilityRow>) => void;
}) {
  const checkId = useId();
  const label = CAPABILITY_LABELS[row.name];
  return (
    <div className={styles.capability}>
      <input
        id={checkId}
        type="checkbox"
        checked={row.enabled}
        onChange={(event) => onChange({ enabled: event.target.checked })}
      />
      <label htmlFor={checkId}>
        <span className={styles.capabilityName}>{label}</span>
        <span className={pageStyles.meta}>{CAPABILITY_HINTS[row.name]}</span>
      </label>
      {row.enabled ? (
        <span className={styles.end}>
          <input
            type="date"
            className={styles.date}
            aria-label={`Fin de « ${label} »`}
            title="Jusqu’au (vide : sans fin)"
            min={today}
            value={row.endDay ?? ''}
            onChange={(event) => onChange({ endDay: event.target.value || null })}
          />
          {!row.endDay && <span className={pageStyles.meta}>sans fin</span>}
        </span>
      ) : (
        <span />
      )}
    </div>
  );
}

function capabilityErrorMessage(error: Error): string {
  if (!(error instanceof CapabilityUpdateFailure)) return teamErrorMessage(error);
  const label = CAPABILITY_LABELS[error.change.name];
  const done =
    error.applied > 0
      ? ` ${error.applied} changement${error.applied > 1 ? 's' : ''} déjà enregistré${error.applied > 1 ? 's' : ''}.`
      : '';
  return `« ${label} » n’a pas pu être enregistrée : ${teamErrorMessage(error.error)}${done} Le formulaire montre l’état réel.`;
}

/** Chercher une personne, choisir le rôle (seulement ceux que l'API propose), écrire le motif. */
function AppointForm({ onDone }: { onDone: () => void }) {
  const [query, setQuery] = useState('');
  const [choice, setChoice] = useState<{
    person: PersonSearchResult;
    role: AppointableRole;
  } | null>(null);
  const [reason, setReason] = useState('');
  const search = usePeopleSearch(query);
  const appoint = useAppointTeamMember();
  const searchId = useId();
  const hintId = useId();

  if (choice) {
    const { person, role } = choice;
    return (
      <form
        className={formStyles.form}
        onSubmit={(event) => {
          event.preventDefault();
          appoint.mutate({ userId: person.userId, role, reason }, { onSuccess: onDone });
        }}
      >
        <p className={pageStyles.reason}>
          Nommer <strong>{person.username}</strong> {ROLE_LABELS[role]}
          {person.role === 'moderator' && role === 'admin' ? ' (aujourd’hui modérateur)' : ''}.
        </p>
        <ReasonField value={reason} onChange={setReason} />
        {appoint.isError && (
          <p className={formStyles.error} role="alert">
            {teamErrorMessage(appoint.error)}
          </p>
        )}
        <div className={pageStyles.actions}>
          <Button type="button" variant="ghost" onClick={() => setChoice(null)}>
            Retour
          </Button>
          <Button type="submit" loading={appoint.isPending} disabled={!reasonOk(reason)}>
            Confirmer
          </Button>
        </div>
      </form>
    );
  }

  const results = search.data ?? [];
  return (
    <div className={formStyles.form}>
      <label htmlFor={searchId} className={formStyles.label}>
        Pseudo
      </label>
      <input
        id={searchId}
        type="search"
        className={styles.search}
        autoComplete="off"
        aria-describedby={hintId}
        value={query}
        onChange={(event) => setQuery(event.target.value)}
      />
      <p id={hintId} className={pageStyles.meta}>
        Le début du pseudo, {PERSON_SEARCH_MIN_LENGTH} lettres au moins.
      </p>
      {search.isError ? (
        <p className={formStyles.error} role="alert">
          {teamErrorMessage(search.error)}
        </p>
      ) : search.searched && search.isPending ? (
        <p className={pageStyles.empty}>Recherche…</p>
      ) : search.searched && results.length === 0 ? (
        <p className={pageStyles.empty}>Personne ne correspond.</p>
      ) : search.searched ? (
        <ul className={pageStyles.list} aria-label="Résultats">
          {results.map((person) => (
            <li key={person.userId} className={styles.result}>
              <p className={pageStyles.cardHeader}>
                <strong>{person.username}</strong>
                {person.role !== 'user' && ` (${ROLE_LABELS[person.role]})`}
              </p>
              {person.isMuted ? (
                <p className={pageStyles.meta}>Parole coupée : impossible de la nommer.</p>
              ) : person.canAppointAs.length === 0 ? (
                <p className={pageStyles.meta}>Rien à lui donner.</p>
              ) : (
                <div className={pageStyles.actions}>
                  {person.canAppointAs.map((role) => (
                    <Button
                      key={role}
                      variant="secondary"
                      aria-label={`${APPOINT_LABELS[role]} : ${person.username}`}
                      onClick={() => setChoice({ person, role })}
                    >
                      {APPOINT_LABELS[role]}
                    </Button>
                  ))}
                </div>
              )}
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}
