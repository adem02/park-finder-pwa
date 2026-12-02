import { z } from 'zod';
import {
  CONTENT_ITEM_PROBLEM_REASONS,
  PARKING_PROBLEM_REASONS,
} from '@domain/report/problem-report';
import type { ParkingKind } from '@domain/parking/parking-kind';
import {
  TOTALLY_FREE,
  WEEK_DAYS,
  type FreeConditions,
  type WeekDay,
} from '@domain/parking/free-conditions';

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

const weekDaySchema = z.enum(WEEK_DAYS);

/** Les conditions telles que l'API les renvoie (`FreeConditionsResponseDto`). */
export const freeConditionsDtoSchema = z.object({
  freeFirstMinutes: z.number().int().nullable(),
  maxStayMinutes: z.number().int().nullable(),
  discRequired: z.boolean(),
  freeWindows: z.array(z.object({ days: z.array(z.string()), from: z.string(), to: z.string() })),
});

/**
 * Gratuité (decisions.md, 2026-12-02). Absente (API plus ancienne) ou inconnue : totalement gratuit.
 * Un jour inconnu est ignoré plutôt que de faire échouer toute la réponse.
 */
export function toFreeConditions(
  pricing: string | undefined,
  conditions: z.infer<typeof freeConditionsDtoSchema> | undefined,
): FreeConditions {
  if (pricing !== 'partial' || !conditions) return TOTALLY_FREE;
  return {
    pricing: 'partial',
    freeFirstMinutes: conditions.freeFirstMinutes,
    maxStayMinutes: conditions.maxStayMinutes,
    discRequired: conditions.discRequired,
    freeWindows: conditions.freeWindows.map((window) => ({
      days: window.days.filter((day): day is WeekDay => weekDaySchema.safeParse(day).success),
      from: window.from,
      to: window.to,
    })),
  };
}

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
