import { z } from 'zod';
import { CAPABILITIES, type Capability, type CapabilityGrant } from '@domain/moderation/moderation';

/** Formats des routes /admin de park-finder-api (onglet « Équipe »). Ne sortent jamais d'infrastructure/. */
const isCapability = (name: string): name is Capability =>
  (CAPABILITIES as readonly string[]).includes(name);

/**
 * Les capacités : une capacité ajoutée côté API que cette version ne connaît pas encore est
 * ignorée, plutôt que de faire échouer toute la réponse.
 */
export const capabilitiesDtoSchema = z
  .array(z.object({ name: z.string(), expiresAt: z.string().nullable() }))
  .transform((items) =>
    items.flatMap((item): CapabilityGrant[] =>
      isCapability(item.name) ? [{ name: item.name, expiresAt: item.expiresAt }] : [],
    ),
  );

const grantorDtoSchema = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('user'), id: z.string(), username: z.string().nullable() }),
  z.object({ kind: z.literal('workflow'), login: z.string() }),
]);

export const teamDtoSchema = z.object({
  members: z.array(
    z.object({
      userId: z.string(),
      username: z.string(),
      role: z.enum(['moderator', 'admin', 'super_admin']),
      grantedAt: z.string(),
      grantedBy: grantorDtoSchema,
      canRemove: z.boolean(),
      capabilities: capabilitiesDtoSchema.default([]),
    }),
  ),
});

export const peopleDtoSchema = z.object({
  users: z.array(
    z.object({
      userId: z.string(),
      username: z.string(),
      role: z.enum(['user', 'moderator', 'admin', 'super_admin']),
      isMuted: z.boolean(),
      canAppointAs: z
        .array(z.string())
        .transform((roles) =>
          roles.filter(
            (role): role is 'moderator' | 'admin' => role === 'moderator' || role === 'admin',
          ),
        ),
    }),
  ),
});
