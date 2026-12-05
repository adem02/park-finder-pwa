import { Link } from '@tanstack/react-router';
import { DATA_SOURCES } from './data-sources';
import { PRIVACY_CONTACT } from './privacy-page';
import styles from './privacy-page.module.css';

/**
 * Sources des données, publique (sans compte) : les licences des lieux importés (ODbL, Licence Ouverte,
 * information publique) exigent de citer chaque source et la date de ses données. La carte y renvoie
 * depuis son attribution, le profil et la politique de confidentialité aussi.
 */
export function DataSourcesPage() {
  return (
    <main className={styles.page}>
      <article className={styles.content}>
        <Link to="/" className={styles.back}>
          ← Retour à PlaceGratos
        </Link>

        <header className={styles.header}>
          <h1 className={styles.title}>Sources des données</h1>
          <p>
            Une partie des lieux de PlaceGratos vient de données ouvertes, vérifiées avant d’être
            importées ; les autres sont ajoutés par la communauté. Les règles de gratuité (horaires,
            premières minutes gratuites, zones bleues) viennent des arrêtés et des sites officiels
            des villes et des exploitants.
          </p>
        </header>

        {DATA_SOURCES.map((source) => (
          <section key={source.name}>
            <h2>{source.name}</h2>
            <p>{source.provides}</p>
            <ul>
              <li>Zone : {source.zones}</li>
              <li>
                Licence :{' '}
                <a href={source.licenceUrl} target="_blank" rel="noreferrer">
                  {source.licence}
                </a>
              </li>
              <li>Données : {source.dataDate}</li>
              <li>
                <a href={source.url} target="_blank" rel="noreferrer">
                  Site de la source
                </a>
              </li>
            </ul>
          </section>
        ))}

        <section>
          <h2>Une erreur ?</h2>
          <p>
            Un lieu indiqué gratuit ne l’est pas, ou plus ? Signalez-le depuis sa fiche (« Signaler
            un problème ») ou écrivez à <a href={`mailto:${PRIVACY_CONTACT}`}>{PRIVACY_CONTACT}</a>.
          </p>
        </section>
      </article>
    </main>
  );
}
