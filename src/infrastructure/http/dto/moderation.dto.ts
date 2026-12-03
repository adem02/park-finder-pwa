import { z } from 'zod';
import { LOG_ACTIONS, type LogAction } from '@domain/moderation/log';
import { moderationReasonDtoSchema } from './shared.dto';

/** Formats des routes /moderation de park-finder-api. Ne sortent jamais d'infrastructure/. */
const roleDtoSchema = z.enum(['user', 'moderator', 'admin', 'super_admin']);

const personDtoSchema = z.object({ id: z.string(), username: z.string(), role: roleDtoSchema });

const reportDtoSchema = z.object({
  id: z.string(),
  reason: z.union([z.literal('downvoted'), moderationReasonDtoSchema]),
  details: z.string().nullable(),
  reportedAt: z.string(),
  reporter: z.object({ id: z.string(), username: z.string(), isSystem: z.boolean() }),
});

const moderatedItemDtoSchema = z.object({
  kind: z.enum(['parking', 'comment', 'photo']),
  id: z.string(),
  author: personDtoSchema,
  decision: z
    .object({
      state: z.enum(['hidden', 'to_verify']),
      reason: moderationReasonDtoSchema,
      note: z.string().nullable(),
      decidedAt: z.string(),
      decidedBy: z.object({ id: z.string(), username: z.string().nullable(), role: roleDtoSchema }),
    })
    .nullable(),
  pendingReports: z.array(reportDtoSchema),
  canModerate: z.boolean(),
  canUndo: z.boolean(),
  canSanctionAuthor: z.boolean(),
});

/** GET /moderation/parkings/:id */
export const parkingModerationDtoSchema = z.object({
  parking: moderatedItemDtoSchema,
  comments: z.array(moderatedItemDtoSchema),
  photos: z.array(moderatedItemDtoSchema),
});

/** GET /moderation/reports */
export const reportQueueDtoSchema = z.object({
  items: z.array(
    z.object({
      target: z.object({
        kind: z.enum(['parking', 'comment', 'photo']),
        parkingId: z.string(),
        parkingName: z.string(),
        commentId: z.string().nullable(),
        commentContent: z.string().nullable(),
        photoId: z.string().nullable(),
        photoUrl: z.string().nullable(),
      }),
      author: personDtoSchema,
      access: z.enum(['actionable', 'read_only']),
      pendingCount: z.number().int().nonnegative(),
      oldestReportedAt: z.string(),
      reports: z.array(reportDtoSchema),
    }),
  ),
  nextCursor: z.string().nullable(),
});

const issuerDtoSchema = z.object({
  id: z.string(),
  username: z.string().nullable(),
  role: roleDtoSchema,
});

/** GET /moderation/users/:id/sanctions */
export const sanctionHistoryDtoSchema = z.array(
  z.object({
    id: z.string(),
    type: z.enum(['warning', 'mute']),
    reason: z.string(),
    startsAt: z.string(),
    endsAt: z.string().nullable(),
    inForce: z.boolean(),
    issuedBy: issuerDtoSchema,
    lifted: z.object({ at: z.string(), reason: z.string().nullable() }).passthrough().nullable(),
  }),
);

/** GET /moderation/sanctions */
export const activeMutesDtoSchema = z.array(
  z.object({
    id: z.string(),
    person: personDtoSchema,
    reason: z.string(),
    startsAt: z.string(),
    endsAt: z.string().nullable(),
    issuedBy: issuerDtoSchema,
    canLift: z.boolean(),
  }),
);

export const issuedSanctionDtoSchema = z.object({ id: z.string() });

/** GET /moderation/log */
export const moderationLogDtoSchema = z.object({
  items: z.array(
    z.object({
      id: z.string(),
      // Une action ajoutée côté API, inconnue de cette version : lue comme « unknown ».
      action: z
        .string()
        .transform((value): LogAction | 'unknown' =>
          (LOG_ACTIONS as readonly string[]).includes(value) ? (value as LogAction) : 'unknown',
        ),
      actor: z.object({
        id: z.string(),
        username: z.string().nullable(),
        role: z.union([roleDtoSchema, z.literal('workflow')]),
      }),
      target: z.object({
        type: z.enum(['user', 'parking', 'comment', 'photo']),
        id: z.string(),
        username: z.string().nullable(),
        parkingId: z.string().nullable(),
        parkingName: z.string().nullable(),
      }),
      reason: z.string().nullable(),
      metadata: z.record(z.string(), z.string()).nullable(),
      createdAt: z.string(),
    }),
  ),
  nextCursor: z.string().nullable(),
});
