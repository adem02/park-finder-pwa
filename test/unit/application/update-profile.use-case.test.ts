import { describe, expect, it, vi } from 'vitest';
import { UsernameAlreadyTakenError } from '@application/auth/auth.errors';
import { ConflictError } from '@application/errors/gateway.errors';
import type { ProfileGateway } from '@application/ports/profile.gateway';
import { UpdateProfile } from '@application/profile/update-profile.use-case';
import { InvalidCredentialsInputError } from '@domain/auth/credentials';
import { err, ok } from '@domain/shared/result';

const gatewayWith = (update: ProfileGateway['updateProfile']) => {
  const updateProfile = vi.fn(update);
  const gateway = {
    getMyProfile: vi.fn(),
    getLeaderboard: vi.fn(),
    updateProfile,
  } as unknown as ProfileGateway;
  return { gateway, updateProfile };
};

const renamed = () => Promise.resolve(ok({ username: 'camille_r', photoUrl: null }));

describe('UpdateProfile', () => {
  it('envoie le pseudo sans les espaces autour', async () => {
    const { gateway, updateProfile } = gatewayWith(renamed);

    const result = await new UpdateProfile(gateway).execute({ username: '  camille_r ' });

    expect(updateProfile).toHaveBeenCalledWith({ username: 'camille_r' });
    expect(result).toEqual(ok({ username: 'camille_r', photoUrl: null }));
  });

  it('refuse un pseudo trop court sans appeler l’API', async () => {
    const { gateway, updateProfile } = gatewayWith(renamed);

    const result = await new UpdateProfile(gateway).execute({ username: ' ab ' });

    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error).toBeInstanceOf(InvalidCredentialsInputError);
    expect(updateProfile).not.toHaveBeenCalled();
  });

  it('traduit le 409 « pseudo pris » en UsernameAlreadyTakenError', async () => {
    const { gateway } = gatewayWith(() =>
      Promise.resolve(err(new ConflictError('taken', 'UsernameAlreadyTakenException'))),
    );

    const result = await new UpdateProfile(gateway).execute({ username: 'karim' });

    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error).toBeInstanceOf(UsernameAlreadyTakenError);
  });

  it('retire seulement la photo, sans toucher au pseudo', async () => {
    const { gateway, updateProfile } = gatewayWith(renamed);

    await new UpdateProfile(gateway).execute({ removePhoto: true });

    expect(updateProfile).toHaveBeenCalledWith({ removePhoto: true });
  });
});
