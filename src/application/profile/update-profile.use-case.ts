import {
  InvalidCredentialsInputError,
  usernameProblem,
} from '@domain/auth/credentials';
import { err, type Result } from '@domain/shared/result';
import { ConflictError, type GatewayError } from '../errors/gateway.errors';
import { API_ERROR_CODES, UsernameAlreadyTakenError } from '../auth/auth.errors';
import type { ProfileGateway, ProfileIdentity } from '../ports/profile.gateway';

export interface UpdateProfileInput {
  /** Le nouveau pseudo ; absent : inchangé. */
  readonly username?: string;
  /** Ne plus afficher la photo (celle de Google) : elle est effacée. */
  readonly removePhoto?: boolean;
}

export type UpdateProfileError =
  | InvalidCredentialsInputError
  | UsernameAlreadyTakenError
  | GatewayError;

/**
 * Changer de pseudo, retirer sa photo Google (decisions.md, 2026-12-02) : de quoi rester anonyme
 * après une connexion Google. Mêmes règles de pseudo qu'à l'inscription ; l'API refuse un pseudo
 * déjà pris sans tenir compte de la casse.
 */
export class UpdateProfile {
  constructor(private readonly profiles: ProfileGateway) {}

  async execute(input: UpdateProfileInput): Promise<Result<ProfileIdentity, UpdateProfileError>> {
    const username = input.username?.trim();
    if (username !== undefined) {
      const problem = usernameProblem(username);
      if (problem) return err(new InvalidCredentialsInputError({ username: problem }));
    }

    const result = await this.profiles.updateProfile({
      ...(username !== undefined && { username }),
      ...(input.removePhoto && { removePhoto: true }),
    });
    if (
      !result.ok &&
      result.error instanceof ConflictError &&
      result.error.code === API_ERROR_CODES.usernameTaken
    ) {
      return err(new UsernameAlreadyTakenError());
    }
    return result;
  }
}
