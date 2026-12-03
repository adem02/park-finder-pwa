import { Skeleton, SkeletonGroup } from '../components/skeleton';
import styles from './page-loading.module.css';

/**
 * Pendant le téléchargement d'une page chargée à la demande (audit Slow 4G, lot 2) : une forme
 * générique plutôt qu'un écran vide. N'apparaît qu'après un court délai (routeur).
 */
export function PageLoading() {
  return (
    <SkeletonGroup label="Chargement de la page" className={styles.page}>
      <Skeleton width="45%" height={28} />
      <Skeleton height={160} radius="md" />
      <Skeleton height={56} radius="md" />
      <Skeleton height={56} radius="md" />
    </SkeletonGroup>
  );
}
