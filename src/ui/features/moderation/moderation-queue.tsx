import { Link } from '@tanstack/react-router';
import { useRef, useState, type KeyboardEvent } from 'react';
import { targetOfQueueItem, type ModeratedKind, type QueueItem } from '@domain/moderation/team';
import { SkeletonList } from '../../components/skeleton';
import { Button } from '../../components/button';
import { Sheet } from '../../components/sheet';
import { formatDay } from '../../format/format-date';
import {
  DECIDE_LABEL,
  DecisionForm,
  PendingReports,
  ROLE_LABELS,
  SanctionForm,
  teamErrorMessage,
} from './team-sheets';
import { useDismissReports, useReportQueue } from './use-team-moderation';
import consoleStyles from './moderation-console.module.css';
import styles from './moderation-page.module.css';
import { photoUrl } from '../../format/photo-url';

export const KIND_LABELS: Record<ModeratedKind, string> = {
  parking: 'Parking',
  comment: 'Commentaire',
  photo: 'Photo',
};

const keyOf = (item: QueueItem) => `${item.target.kind}:${targetOfQueueItem(item).id}`;

type Action = { mode: 'decide' | 'sanction'; item: QueueItem };

/** Masquer (ou marquer) et sanctionner s'ouvrent dans une feuille, depuis la liste comme le tableau. */
function useQueueActions() {
  const [action, setAction] = useState<Action | null>(null);
  const close = () => setAction(null);
  const sheet = (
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
  );
  return {
    decide: (item: QueueItem) => setAction({ mode: 'decide', item }),
    sanction: (item: QueueItem) => setAction({ mode: 'sanction', item }),
    sheet,
  };
}

/** La file chargée, ou son état (chargement, erreur, vide) à afficher à la place. */
function useQueue() {
  const queue = useReportQueue();
  const items = queue.data?.pages.flatMap((page) => page.items) ?? [];
  const state = queue.isPending ? (
    <SkeletonList label="Chargement des signalements" count={3} height={110} />
  ) : queue.isError ? (
    <p className={styles.error} role="alert">
      {teamErrorMessage(queue.error)}
    </p>
  ) : items.length === 0 ? (
    <p className={styles.empty}>Aucun signalement en attente.</p>
  ) : null;
  const more = queue.hasNextPage && (
    <Button
      variant="ghost"
      loading={queue.isFetchingNextPage}
      onClick={() => void queue.fetchNextPage()}
    >
      Voir plus
    </Button>
  );
  return { items, state, more };
}

/** La file sur téléphone : une carte par contenu signalé. */
export function ReportQueueList() {
  const { items, state, more } = useQueue();
  const actions = useQueueActions();

  return (
    <>
      {state ?? (
        <ul className={styles.list} aria-label="Signalements en attente">
          {items.map((item) => (
            <li key={keyOf(item)} className={styles.card}>
              <QueueDetails
                item={item}
                onDecide={() => actions.decide(item)}
                onSanction={() => actions.sanction(item)}
              />
            </li>
          ))}
        </ul>
      )}
      {more}
      {actions.sheet}
    </>
  );
}

/**
 * La file sur grand écran : un tableau, et le détail de la ligne choisie à droite. Les flèches
 * haut et bas changent de ligne, pour traiter vite au clavier.
 */
export function ReportQueueTable() {
  const { items, state, more } = useQueue();
  const actions = useQueueActions();
  const [selectedKey, setSelectedKey] = useState<string | null>(null);
  const rows = useRef<(HTMLTableRowElement | null)[]>([]);
  // Après une décision la ligne quitte la file : la suivante (ou la première) prend sa place.
  const selectedIndex = Math.max(
    0,
    items.findIndex((item) => keyOf(item) === selectedKey),
  );
  const selected = items[selectedIndex] ?? null;

  const select = (index: number) => {
    const item = items[index];
    if (!item) return;
    setSelectedKey(keyOf(item));
    rows.current[index]?.focus();
  };
  const onKeyDown = (event: KeyboardEvent) => {
    if (event.key === 'ArrowDown') select(selectedIndex + 1);
    else if (event.key === 'ArrowUp') select(selectedIndex - 1);
    else return;
    event.preventDefault();
  };

  if (state) return state;
  return (
    <div className={consoleStyles.split}>
      <div className={consoleStyles.tableWrap}>
        <table className={consoleStyles.table} role="grid" aria-label="Signalements en attente">
          <thead>
            <tr>
              <th scope="col">Contenu</th>
              <th scope="col">Parking</th>
              <th scope="col">Auteur</th>
              <th scope="col">Signalements</th>
              <th scope="col">Depuis</th>
            </tr>
          </thead>
          <tbody onKeyDown={onKeyDown}>
            {items.map((item, index) => {
              const isSelected = item === selected;
              return (
                <tr
                  key={keyOf(item)}
                  ref={(row) => {
                    rows.current[index] = row;
                  }}
                  aria-selected={isSelected}
                  tabIndex={isSelected ? 0 : -1}
                  onClick={() => select(index)}
                >
                  <td>
                    <strong>{KIND_LABELS[item.target.kind]}</strong>
                    {item.target.commentContent && (
                      <span className={consoleStyles.excerpt}> {item.target.commentContent}</span>
                    )}
                  </td>
                  <td>{item.target.parkingName}</td>
                  <td>{item.author.username}</td>
                  <td>{item.reports.length}</td>
                  <td>{formatDay(new Date(item.oldestReportedAt))}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
        {more}
      </div>
      {selected && (
        <aside className={consoleStyles.detail} aria-label="Détail du signalement">
          <QueueDetails
            item={selected}
            onDecide={() => actions.decide(selected)}
            onSanction={() => actions.sanction(selected)}
          />
        </aside>
      )}
      {actions.sheet}
    </div>
  );
}

/** Un contenu signalé : ce qu'il montre, qui l'a écrit, les signalements, et les actions. */
function QueueDetails({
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
    <>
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
          src={photoUrl(target.photoUrl, 'large')}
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
    </>
  );
}
