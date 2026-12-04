/** Codes posés par l'API sur `/login?oauthError=` quand une connexion sociale n'aboutit pas. */
export type OAuthErrorCode = 'google_unavailable' | 'google_failed' | 'google_email_taken';

const MESSAGES: Record<OAuthErrorCode, string> = {
  google_unavailable: 'La connexion avec Google n’est pas encore disponible. Utilisez votre email.',
  google_failed: 'La connexion avec Google a été annulée ou n’a pas abouti. Réessayez.',
  // Un compte (inscription par e-mail) a déjà l'adresse : pas de rattachement automatique
  // (decisions.md, 2026-12-04).
  google_email_taken:
    'Un compte existe déjà avec cette adresse. Connectez-vous avec votre e-mail et votre mot de passe.',
};

export const isOAuthErrorCode = (value: unknown): value is OAuthErrorCode =>
  typeof value === 'string' && Object.hasOwn(MESSAGES, value);

export const oauthErrorMessage = (code: OAuthErrorCode): string => MESSAGES[code];
