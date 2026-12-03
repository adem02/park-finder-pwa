import { z } from 'zod';
import { capabilitiesDtoSchema } from './team.dto';
import { sessionUserDtoSchema } from './auth.dto';
import { moderationReasonDtoSchema } from './shared.dto';

const rankDtoSchema = z.object({
  rank: z.number().int().positive(),
  percentile: z.string(),
  monthlyPoints: z.number().int().nonnegative(),
});

/** GET /users/me (GetUserProfileOutputDTO). */
export const profileDtoSchema = z.object({
  user: sessionUserDtoSchema,
  stats: z.object({
    parkingsAdded: z.number().int().nonnegative(),
    reportsCount: z.number().int().nonnegative(),
    votesCount: z.number().int().nonnegative(),
    points: z.number().int().nonnegative(),
    level: z.number().int().nonnegative(),
    nextLevelThreshold: z.number().int().nonnegative(),
    progressToNextLevel: z.number().int().nonnegative(),
    pointsToNextLevel: z.number().int().nonnegative(),
  }),
  badges: z.array(
    z.object({ id: z.string(), name: z.string(), description: z.string(), iconUrl: z.string() }),
  ),
  rank: rankDtoSchema.nullable(),
  recentParkings: z.array(
    z.object({
      id: z.string(),
      name: z.string(),
      score: z.number().int(),
      votesCount: z.number().int(),
    }),
  ),
  /** Absents des API antérieures aux rôles et à la modération : la PWA retombe sur « utilisateur ». */
  role: z.enum(['user', 'moderator', 'admin', 'super_admin']).optional(),
  permissions: z.array(z.string()).optional(),
  /** Admin seulement (API PR 12 et suivantes). */
  capabilities: capabilitiesDtoSchema.optional(),
  pendingReports: z.number().int().nonnegative().nullish(),
  moderation: z
    .object({
      sanctions: z.array(
        z.object({
          id: z.string(),
          type: z.enum(['warning', 'mute']),
          reason: z.string(),
          startsAt: z.string(),
          endsAt: z.string().nullable(),
        }),
      ),
      decisions: z.array(
        z.object({
          kind: z.enum(['comment', 'photo', 'parking']),
          parkingId: z.string(),
          commentId: z.string().nullable(),
          photoId: z.string().nullable(),
          state: z.enum(['hidden', 'to_verify']),
          reason: moderationReasonDtoSchema,
          note: z.string().nullable(),
          decidedAt: z.string(),
        }),
      ),
    })
    .optional(),
});

/** GET /users/leaderboard (GetLeaderboardOutputDTO). */
export const leaderboardDtoSchema = z.object({
  month: z.string(),
  entries: z.array(
    z.object({
      rank: z.number().int().positive(),
      userId: z.string(),
      username: z.string(),
      photoUrl: z.string().nullish(),
      monthlyPoints: z.number().int().nonnegative(),
    }),
  ),
  userRank: rankDtoSchema.nullable(),
});

export type ProfileDto = z.infer<typeof profileDtoSchema>;
export type LeaderboardDto = z.infer<typeof leaderboardDtoSchema>;

/** Réponse de PATCH /users/me (UpdateProfileOutputDTO côté API). */
export const updatedProfileDtoSchema = z.object({
  id: z.string(),
  username: z.string(),
  photoUrl: z.string().nullable(),
});
