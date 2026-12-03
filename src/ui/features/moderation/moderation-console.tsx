import { useState } from 'react';
import { BackButton } from '../../components/back-button';
import { useMyProfile } from '../profile/use-profile';
import { ActiveMutes } from './active-mutes';
import { ModerationLog } from './moderation-log';
import { ReportQueueTable } from './moderation-queue';
import { TeamPanel } from './team-panel';
import { useMyModeration } from './use-my-moderation';
import styles from './moderation-console.module.css';

type Section = 'reports' | 'mutes' | 'log' | 'team';

const SECTIONS: readonly { id: Section; label: string }[] = [
  { id: 'reports', label: 'Signalements' },
  { id: 'mutes', label: 'Sanctions en cours' },
  { id: 'log', label: 'Journal' },
  { id: 'team', label: 'Équipe' },
];

/**
 * La console sur grand écran (PR 10b), pour l'admin et le super-admin : barre latérale, file en
 * tableau avec le détail à droite, sanctions en cours, journal, et « Équipe » (PR 13) pour qui a
 * `moderators.manage`.
 */
export function ModerationConsole() {
  const [section, setSection] = useState<Section>('reports');
  const pending = useMyProfile().data?.pendingReports ?? 0;
  const { access } = useMyModeration();
  const sections = SECTIONS.filter((item) => item.id !== 'team' || access.hasTeamTab());
  const current = sections.find((item) => item.id === section) ?? sections[0];

  return (
    <div className={styles.console}>
      <nav className={styles.sidebar} aria-label="Console de modération">
        <div className={styles.brand}>
          <BackButton variant="plain" />
          <span>Console</span>
        </div>
        {sections.map((item) => (
          <button
            key={item.id}
            type="button"
            className={styles.navItem}
            aria-current={current?.id === item.id ? 'page' : undefined}
            onClick={() => setSection(item.id)}
          >
            {item.label}{' '}
            {item.id === 'reports' && pending > 0 && (
              <span className={styles.count}>
                {pending} <span className={styles.visuallyHidden}>en attente</span>
              </span>
            )}
          </button>
        ))}
      </nav>
      <main className={styles.main}>
        {current?.id !== 'team' && <h1 className={styles.title}>{current?.label}</h1>}
        {current?.id === 'reports' && <ReportQueueTable />}
        {current?.id === 'mutes' && <ActiveMutes />}
        {current?.id === 'log' && <ModerationLog layout="table" />}
        {current?.id === 'team' && <TeamPanel layout="table" title={current.label} />}
      </main>
    </div>
  );
}
