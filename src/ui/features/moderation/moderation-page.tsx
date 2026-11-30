import { Link } from '@tanstack/react-router';
import { useState } from 'react';
import {
  targetOfQueueItem,
  type ActiveMute,
  type ModeratedKind,
  type QueueItem,
} from '@domain/moderation/team';
import { BackButton } from '../../components/back-button';
import { Button } from '../../components/button';
import { Sheet } from '../../components/sheet';
import { formatDay, formatDayAndTime } from '../../format/format-date';
import {
  DECIDE_LABEL,
  DecisionForm,
  PendingReports,
  ROLE_LABELS,
  SanctionForm,
  teamErrorMessage,
} from './team-sheets';
import { useMyModeration } from './use-my-moderation';
import {
  useActiveMutes,
  useDismissReports,
  useLiftSanction,
  useReportQueue,
} from './use-team-moderation';
import styles from './moderation-page.module.css';

const KIND_LABELS: Record<ModeratedKind, string> = {
  parking: 'Parking',
  comment: 'Commentaire',
  photo: 'Photo',
};

type Tab = 'reports' | 'mutes';
type Action = { mode: 'decide' | 'sanction'; item: QueueItem };

/**
 * La vue Modération de l'admin et du super-admin, sur mobile (PR 10a) : la file des signalements
 * et les paroles coupées en cours. Le modérateur n'y accède pas : il agit depuis les fiches.
 */
export function ModerationPage() {
  const { access, ready } = useMyModeration();
  const allowed = access.hasModerationView();
  const [tab, setTab] = useState<Tab>('reports');

  return (
    <main className={styles.page}>
      <header className={styles.header}>
        <BackButton variant="plain" />
        <h1 className={styles.title}>Modération</h1>
      </header>

      {!ready ? (
        <div className={styles.content}>
          <p className={styles.empty}>Chargement…</p>
        </div>
      ) : !allowed ? (
        <div className={styles.content}>
          <p className={styles.empty}>Cette vue est réservée aux administrateurs.</p>
        </div>
      ) : (
        <>
          <div className={styles.tabs} role="tablist" aria-label="Modération">
            <TabButton id="reports" current={tab} onSelect={setTab}>
              Signalements
            </TabButton>
            <TabButton id="mutes" current={tab} onSelect={setTab}>
              Sanctions en cours
            </TabButton>
          </div>
          <div className={styles.content} role="tabpanel" aria-labelledby={`tab-${tab}`}>
            {tab === 'reports' ? <ReportQueue /> : <ActiveMutes />}
          </div>
        </>
      )}
    </main>
  );
}

function TabButton({
  id,
  current,
  onSelect,
  children,
}: {
  id: Tab;
  current: Tab;
  onSelect: (tab: Tab) => void;
  children: string;
}) {
  return (
    <button
      type="button"
      role="tab"
      id={`tab-${id}`}
      aria-selected={current === id}
      className={styles.tab}
      onClick={() => onSelect(id)}
    >
      {children}
    </button>
  );
}

function ReportQueue() {
  const queue = useReportQueue();
  const [action, setAction] = useState<Action | null>(null);
  const items = queue.data?.pages.flatMap((page) => page.items) ?? [];
  const close = () => setAction(null);

  if (queue.isPending) return <p className={styles.empty}>Chargement des signalements…</p>;
  if (queue.isError) {
    return (
      <p className={styles.error} role="alert">
        {teamErrorMessage(queue.error)}
      </p>
    );
  }

  return (
    <>
      {items.length === 0 ? (
        <p className={styles.empty}>Aucun signalement en attente.</p>
      ) : (
        <ul className={styles.list} aria-label="Signalements en attente">
          {items.map((item) => (
            <QueueCard
              key={`${item.target.kind}:${targetOfQueueItem(item).id}`}
              item={item}
              onDecide={() => setAction({ mode: 'decide', item })}
              onSanction={() => setAction({ mode: 'sanction', item })}
            />
          ))}
        </ul>
      )}
      {queue.hasNextPage && (
        <Button
          variant="ghost"
          loading={queue.isFetchingNextPage}
          onClick={() => void queue.fetchNextPage()}
        >
          Voir plus
        </Button>
      )}

      <Sheet
        open={action !== null}
        title={
          action
            ? action.mode === 'decide'
              ? DECIDE_LABEL[action.item.target.kind]
              : `Sanctionner ${action.item.author.username}`
            : ''
        }
        onClose={close}
      >
        {action?.mode === 'decide' && (
          <DecisionForm
            target={targetOfQueueItem(action.item)}
            parkingId={action.item.target.parkingId}
            onDone={close}
          />
        )}
        {action?.mode === 'sanction' && <SanctionForm person={action.item.author} onDone={close} />}
      </Sheet>
    </>
  );
}

function QueueCard({
  item,
  onDecide,
  onSanction,
}: {
  item: QueueItem;
  onDecide: () => void;
  onSanction: () => void;
}) {
  const { target, author, reports } = item;
  const dismiss = useDismissReports(target.parkingId);
  const actionable = item.access === 'actionable';

  return (
    <li className={styles.card}>
      <p className={styles.cardHeader}>
        <strong>{KIND_LABELS[target.kind]}</strong> · {target.parkingName}
        {!actionable && <span className={styles.readOnly}>Lecture seule</span>}
      </p>
      {target.commentContent && (
        <blockquote className={styles.quote}>{target.commentContent}</blockquote>
      )}
      {target.photoUrl && (
        <img
          className={styles.thumb}
          src={target.photoUrl}
          alt={`Photo signalée de ${target.parkingName}`}
          loading="lazy"
        />
      )}
      <p className={styles.meta}>
        Par {author.username} ({ROLE_LABELS[author.role]}) · signalé depuis le{' '}
        {formatDay(new Date(item.oldestReportedAt))}
      </p>
      <PendingReports reports={reports} />

      <div className={styles.actions}>
        {actionable && (
          <>
            <Button onClick={onDecide}>{DECIDE_LABEL[target.kind]}</Button>
            <Button
              variant="secondary"
              loading={dismiss.isPending}
              onClick={() => dismiss.mutate(reports.map((report) => report.id))}
            >
              Classer
            </Button>
            <Button variant="danger" onClick={onSanction}>
              Sanctionner
            </Button>
          </>
        )}
        <Link
          to="/parking/$parkingId"
          params={{ parkingId: target.parkingId }}
          className={styles.link}
        >
          Ouvrir la fiche
        </Link>
      </div>
      {dismiss.isError && (
        <p className={styles.error} role="alert">
          {teamErrorMessage(dismiss.error)}
        </p>
      )}
    </li>
  );
}

function ActiveMutes() {
  const mutes = useActiveMutes();

  if (mutes.isPending) return <p className={styles.empty}>Chargement des sanctions…</p>;
  if (mutes.isError) {
    return (
      <p className={styles.error} role="alert">
        {teamErrorMessage(mutes.error)}
      </p>
    );
  }
  if (mutes.data.length === 0)
    return <p className={styles.empty}>Aucune parole coupée en ce moment.</p>;

  return (
    <ul className={styles.list} aria-label="Paroles coupées en cours">
      {mutes.data.map((mute) => (
        <MuteCard key={mute.id} mute={mute} />
      ))}
    </ul>
  );
}

function MuteCard({ mute }: { mute: ActiveMute }) {
  const lift = useLiftSanction();
  return (
    <li className={styles.card}>
      <p className={styles.cardHeader}>
        <strong>{mute.person.username}</strong> ({ROLE_LABELS[mute.person.role]})
      </p>
      <p className={styles.meta}>
        Parole coupée{' '}
        {mute.endsAt ? `jusqu’au ${formatDayAndTime(new Date(mute.endsAt))}` : 'sans date de fin'} ·
        par {mute.issuedBy.username ?? 'un compte supprimé'} ({ROLE_LABELS[mute.issuedBy.role]})
      </p>
      <p className={styles.reason}>« {mute.reason} »</p>
      {mute.canLift ? (
        <Button variant="secondary" loading={lift.isPending} onClick={() => lift.mutate(mute.id)}>
          Lever
        </Button>
      ) : (
        <p className={styles.meta}>Décidée par un rang égal ou supérieur au vôtre.</p>
      )}
      {lift.isError && (
        <p className={styles.error} role="alert">
          {teamErrorMessage(lift.error)}
        </p>
      )}
    </li>
  );
}
