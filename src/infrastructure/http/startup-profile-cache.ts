/**
 * Âge maximal de la réponse gardée : au-delà, le profil est relu (points, compteurs ont pu changer
 * entre-temps).
 */
const MAX_AGE_MS = 60_000;

/**
 * La réponse de `GET /users/me` lue au démarrage (reprise de session), servie une seule fois au
 * profil : sur réseau lent, le premier écran qui lit le profil (fiche, Profil) n'attend pas un
 * second aller-retour (audit Slow 4G, lot 1). Effacée à la déconnexion.
 */
export class StartupProfileCache {
  private entry: { body: unknown; at: number } | null = null;

  constructor(private readonly now: () => number = () => Date.now()) {}

  keep(body: unknown): void {
    this.entry = { body, at: this.now() };
  }

  /** La réponse gardée si elle a moins d'une minute, puis plus rien (une seule fois). */
  take(): unknown {
    const entry = this.entry;
    this.entry = null;
    return entry && this.now() - entry.at <= MAX_AGE_MS ? entry.body : undefined;
  }

  clear(): void {
    this.entry = null;
  }
}
