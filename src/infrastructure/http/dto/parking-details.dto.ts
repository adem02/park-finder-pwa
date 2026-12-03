import { z } from 'zod';
import {
  authorDtoSchema,
  availabilityDtoSchema,
  commentDtoSchema,
  contentModerationDtoSchema,
  coordinatesDtoSchema,
  moderationReasonDtoSchema,
  parkingKindDtoSchema,
  freeConditionsDtoSchema,
} from './shared.dto';

/** Format de GET /parkings/:id (GetParkingDetailsOutputDTO côté API). */
export const parkingDetailsDtoSchema = z.object({
  id: z.string(),
  name: z.string(),
  totalSpots: z.number().int().nonnegative(),
  kind: parkingKindDtoSchema,
  pricing: z.string().optional(),
  freeConditions: freeConditionsDtoSchema.optional(),
  photos: z.array(z.string()),
  /** Mêmes photos avec leur id et leur auteur (absent des API antérieures au registre des photos). */
  photoItems: z
    .array(
      z.object({
        id: z.string(),
        url: z.string(),
        isMine: z.boolean(),
        moderation: contentModerationDtoSchema.nullish(),
      }),
    )
    .optional(),
  coordinates: coordinatesDtoSchema,
  addedBy: authorDtoSchema,
  availability: availabilityDtoSchema,
  votes: z.object({
    upvotes: z.number().int().nonnegative(),
    downvotes: z.number().int().nonnegative(),
    userVote: z.enum(['UPVOTE', 'DOWNVOTE']).nullable(),
  }),
  recentComments: z.array(commentDtoSchema),
  createdAt: z.string(),
  updatedAt: z.string().nullish(),
  /** « À vérifier » (absent des API antérieures à la modération). */
  verification: z
    .object({ reason: moderationReasonDtoSchema, note: z.string().nullable(), since: z.string() })
    .nullish(),
});

export type ParkingDetailsDto = z.infer<typeof parkingDetailsDtoSchema>;
