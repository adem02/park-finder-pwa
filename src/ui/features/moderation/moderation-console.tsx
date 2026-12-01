import { useState } from 'react';
import { BackButton } from '../../components/back-button';
import { useMyProfile } from '../profile/use-profile';
import { ActiveMutes } from './active-mutes';
import { ModerationLog } from './moderation-log';
import { ReportQueueTable } from './moderation-queue';
import styles from './moderation-console.module.css';

type Section = 'reports' | 'mutes' | 'log';

const SECTIONS: readonly { id: Section; label: string }[] = [
  { id: 'reports', label: 'Signalements' },
  { id: 'mutes', label: 'Sanctions en cours' },
  { id: 'log', label: 'Journal' },
];

/**
 * La console sur grand écran (PR 10b), pour l'admin et le super-admin : barre latérale, file en
 * tableau avec le détail à droite, sanctions en cours, journal. L'onglet « Équipe » arrivera avec
 * la délégation.
 */
export function ModerationConsole() {
  const [section, setSection] = useState<Section>('reports');
  const pending = useMyProfile().data?.pendingReports ?? 0;
  const current = SECTIONS.find((item) => item.id === section) ?? SECTIONS[0];

  return (
    <div className={styles.console}>
      <nav className={styles.sidebar} aria-label="Console de modération">
        <div className={styles.brand}>
          <BackButton variant="plain" />
          <span>Console</span>
        </div>
        {SECTIONS.map((item) => (
          <button
            key={item.id}
            type="button"
            className={styles.navItem}
            aria-current={section === item.id ? 'page' : undefined}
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
        <h1 className={styles.title}>{current?.label}</h1>
        {section === 'reports' && <ReportQueueTable />}
        {section === 'mutes' && <ActiveMutes />}
        {section === 'log' && <ModerationLog layout="table" />}
      </main>
    </div>
  );
}
