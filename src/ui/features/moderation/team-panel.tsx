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
import { Button } from '../../components/button';
import { Sheet } from '../../components/sheet';
import { formatDay } from '../../format/format-date';
import { useNow } from '../../hooks/use-now';
import { CAPABILITY_HINTS, CAPABILITY_LABELS } from './capability-labels';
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

const grantorName = (grantor: TeamGrantor): string =>
  grantor.kind === 'workflow'
    ? `${grantor.login} (GitHub)`
    : (grantor.username ?? 'un compte supprimé');

const capabilitySummary = (grants: readonly CapabilityGrant[]): string =>
  grants.map((grant) => CAPABILITY_LABELS[grant.name]).join(', ');

/**
 * L'onglet « Équipe » (PR 13) : qui est dans l'équipe, qui l'a nommé et quand ; nommer quelqu'un ;
 * retirer un membre ; régler les capacités d'un admin (super-admin). Les boutons suivent les
 * réponses de l'API (`canRemove`, `canAppointAs`). Liste sur téléphone, tableau sur grand écran.
 */
export function TeamPanel({ layout }: { layout: 'list' | 'table' }) {
  const team = useTeam();
  const [appointing, setAppointing] = useState(false);

  return (
    <>
      <div className={pageStyles.actions}>
        <Button onClick={() => setAppointing(true)}>Nommer quelqu’un</Button>
      </div>
      {team.isPending ? (
        <p className={pageStyles.empty}>Chargement de l’équipe…</p>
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
  const [openId, setOpenId] = useState<string | null>(null);
  const open = members.find((member) => member.userId === openId) ?? null;

  return (
    <>
      <ul className={pageStyles.list} aria-label="Membres de l’équipe">
        {members.map((member) => (
          <li key={member.userId} className={pageStyles.card}>
            <p className={pageStyles.cardHeader}>
              <strong>{member.username}</strong> ({ROLE_LABELS[member.role]})
            </p>
            <p className={pageStyles.meta}>
              Nommé par {grantorName(member.grantedBy)} le {formatDay(new Date(member.grantedAt))}
            </p>
            {member.capabilities.length > 0 && (
              <p className={pageStyles.meta}>
                Capacités : {capabilitySummary(member.capabilities)}
              </p>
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
              <th scope="col">Pseudo</th>
              <th scope="col">Rôle</th>
              <th scope="col">Nommé par</th>
              <th scope="col">Depuis</th>
              <th scope="col">Capacités</th>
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
                  <td>
                    <strong>{member.username}</strong>
                  </td>
                  <td>{ROLE_LABELS[member.role]}</td>
                  <td>{grantorName(member.grantedBy)}</td>
                  <td>{formatDay(new Date(member.grantedAt))}</td>
                  <td>{capabilitySummary(member.capabilities) || '—'}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      {selected && (
        <aside className={consoleStyles.detail} aria-label="Détail du membre">
          <h2 className={styles.detailTitle}>{selected.username}</h2>
          <MemberDetails key={selected.userId} member={selected} onRemoved={() => undefined} />
        </aside>
      )}
    </div>
  );
}

/** Qui a nommé ce membre, ses capacités (super-admin, pour un admin), et « Retirer » si permis. */
function MemberDetails({ member, onRemoved }: { member: TeamMember; onRemoved: () => void }) {
  const { access } = useMyModeration();
  const showCapabilities = member.role === 'admin' && access.can('admins.manage');

  return (
    <div className={styles.details}>
      <p className={pageStyles.meta}>
        {ROLE_LABELS[member.role]} · nommé par {grantorName(member.grantedBy)} le{' '}
        {formatDay(new Date(member.grantedAt))}
      </p>
      {showCapabilities && <CapabilitiesForm member={member} />}
      {member.canRemove && (member.role === 'moderator' || member.role === 'admin') ? (
        <RemoveForm member={member} role={member.role} onDone={onRemoved} />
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
        Motif (gardé au journal)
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

const reasonOk = (reason: string) => {
  const length = reason.trim().length;
  return length > 0 && length <= TEAM_REASON_MAX_LENGTH;
};

function RemoveForm({
  member,
  role,
  onDone,
}: {
  member: TeamMember;
  role: AppointableRole;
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
      <p className={pageStyles.meta}>
        Retirer : {member.username} redevient utilisateur
        {role === 'admin' ? ' et perd ses capacités' : ''}.
      </p>
      <ReasonField value={reason} onChange={setReason} />
      {remove.isError && (
        <p className={formStyles.error} role="alert">
          {teamErrorMessage(remove.error)}
        </p>
      )}
      <Button
        type="submit"
        variant="danger"
        loading={remove.isPending}
        disabled={!reasonOk(reason)}
      >
        Retirer {ROLE_LABELS[role]}
      </Button>
    </form>
  );
}

/** Empreinte des capacités en vigueur : le formulaire repart de l'état réel quand elle change. */
const fingerprint = (grants: readonly CapabilityGrant[]) =>
  grants.map((grant) => `${grant.name}:${grant.expiresAt ?? ''}`).join('|');

/**
 * Une case et une date de fin facultative par capacité, un motif ; « Enregistrer » envoie un appel
 * par case changée. Après un refus, l'écran dit lequel et repart de l'état relu (decisions.md).
 */
function CapabilitiesForm({ member }: { member: TeamMember }) {
  const today = dayOf(useNow().toISOString());
  const [rows, setRows] = useState<CapabilityRow[]>(() =>
    capabilityRowsOf(CAPABILITIES, member.capabilities),
  );
  const [seen, setSeen] = useState(() => fingerprint(member.capabilities));
  const [reason, setReason] = useState('');
  const update = useUpdateCapabilities();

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
      <p className={formStyles.label}>Capacités</p>
      {rows.map((row) => (
        <CapabilityLine
          key={row.name}
          row={row}
          today={today}
          onChange={(patch) => setRow(row.name, patch)}
        />
      ))}
      <ReasonField value={reason} onChange={setReason} />
      {update.isError && (
        <p className={formStyles.error} role="alert">
          {capabilityErrorMessage(update.error)}
        </p>
      )}
      <Button
        type="submit"
        loading={update.isPending}
        disabled={changes.length === 0 || !reasonOk(reason)}
      >
        Enregistrer
      </Button>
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
  const dateId = useId();
  const label = CAPABILITY_LABELS[row.name];
  return (
    <div className={styles.capability}>
      <label className={styles.check}>
        <input
          type="checkbox"
          checked={row.enabled}
          onChange={(event) => onChange({ enabled: event.target.checked })}
        />
        <span>
          <span className={styles.capabilityName}>{label}</span>
          <span className={pageStyles.meta}>{CAPABILITY_HINTS[row.name]}</span>
        </span>
      </label>
      {row.enabled && (
        <div className={styles.end}>
          <label htmlFor={dateId} className={formStyles.label}>
            Jusqu’au (vide : sans fin)
          </label>
          <input
            id={dateId}
            type="date"
            className={styles.date}
            aria-label={`Fin de « ${label} »`}
            min={today}
            value={row.endDay ?? ''}
            onChange={(event) => onChange({ endDay: event.target.value || null })}
          />
        </div>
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
