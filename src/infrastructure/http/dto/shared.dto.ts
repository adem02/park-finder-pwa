import { z } from 'zod';
import {
  CONTENT_ITEM_PROBLEM_REASONS,
  PARKING_PROBLEM_REASONS,
} from '@domain/report/problem-report';
import type { ParkingKind } from '@domain/parking/parking-kind';

/** Briques communes aux réponses de park-finder-api. */
export const coordinatesDtoSchema = z.object({
  latitude: z.number(),
  longitude: z.number(),
});

/**
 * Parking ou places en rue. Absent (API plus ancienne) ou inconnu (type ajouté plus tard) : parking,
 * plutôt que de faire échouer toute la réponse.
 */
export const parkingKindDtoSchema = z
  .string()
  .optional()
  .transform((kind): ParkingKind => (kind === 'street' ? 'street' : 'parking'));

export const availabilityDtoSchema = z.object({
  availableSpots: z.number().int().nonnegative().nullable(),
  reportedAt: z.string().nullable(),
  isRecent: z.boolean(),
});

export const authorDtoSchema = z.object({
  id: z.string(),
  username: z.string(),
  photoUrl: z.string().nullish(),
});

/** Un motif de modération. Un motif inconnu (ajouté côté API plus tard) se lit « autre ». */
export const moderationReasonDtoSchema = z
  .enum([...PARKING_PROBLEM_REASONS, ...CONTENT_ITEM_PROBLEM_REASONS])
  .catch('other');

/** Contenu masqué par l'équipe (reçu seulement par son auteur et l'équipe). */
export const contentModerationDtoSchema = z.object({
  reason: moderationReasonDtoSchema,
  note: z.string().nullable(),
});

export const commentDtoSchema = z.object({
  id: z.string(),
  content: z.string(),
  author: authorDtoSchema,
  createdAt: z.string(),
  updatedAt: z.string().nullish(),
  moderation: contentModerationDtoSchema.nullish(),
});

export type AvailabilityDto = z.infer<typeof availabilityDtoSchema>;
export type AuthorDto = z.infer<typeof authorDtoSchema>;
export type CommentDto = z.infer<typeof commentDtoSchema>;
