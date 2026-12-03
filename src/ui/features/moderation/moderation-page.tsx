import { useState } from 'react';
import { BackButton } from '../../components/back-button';
import { useMediaQuery } from '../../hooks/use-media-query';
import { ActiveMutes } from './active-mutes';
import { ModerationConsole } from './moderation-console';
import { ModerationLog } from './moderation-log';
import { ReportQueueList } from './moderation-queue';
import { TeamPanel } from './team-panel';
import { useMyModeration } from './use-my-moderation';
import styles from './moderation-page.module.css';

type Tab = 'reports' | 'mutes' | 'log' | 'team';

/** À partir de cette largeur, la console (barre latérale, tableaux) remplace les onglets. */
const WIDE_SCREEN = '(min-width: 1024px)';

/**
 * La vue Modération de l'admin et du super-admin : sur téléphone, des onglets (signalements,
 * sanctions en cours, journal, et « Équipe » pour qui a `moderators.manage`) ; sur grand écran, la console (PR 10b). Le modérateur n'y accède
 * pas : il agit depuis les fiches.
 */
export function ModerationPage() {
  const { access, ready } = useMyModeration();
  const allowed = access.hasModerationView();
  const wide = useMediaQuery(WIDE_SCREEN);
  const [selected, setTab] = useState<Tab>('reports');
  const teamTab = access.hasTeamTab();
  const tab: Tab = selected === 'team' && !teamTab ? 'reports' : selected;

  if (ready && allowed && wide) return <ModerationConsole />;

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
            <TabButton id="log" current={tab} onSelect={setTab}>
              Journal
            </TabButton>
            {teamTab && (
              <TabButton id="team" current={tab} onSelect={setTab}>
                Équipe
              </TabButton>
            )}
          </div>
          <div className={styles.content} role="tabpanel" aria-labelledby={`tab-${tab}`}>
            {tab === 'reports' && <ReportQueueList />}
            {tab === 'mutes' && <ActiveMutes />}
            {tab === 'log' && <ModerationLog layout="list" />}
            {tab === 'team' && <TeamPanel layout="list" />}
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
