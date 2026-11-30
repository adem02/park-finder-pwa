import { describe, expect, it, vi } from 'vitest';
import { Coordinates } from '@domain/geo/coordinates';
import { ParkingFilters } from '@domain/search/parking-filters';
import { FetchHttpClient } from '@infrastructure/http/fetch-http-client';
import { HttpCommentGateway } from '@infrastructure/http/http-comment.gateway';
import { HttpParkingGateway } from '@infrastructure/http/http-parking.gateway';
import { HttpProfileGateway } from '@infrastructure/http/http-profile.gateway';
import { NOW, minutesAgo } from '../../support/parking.builder';

const BASE = 'https://api.parkfinder.test';
const json = (body: unknown) =>
  new Response(JSON.stringify(body), {
    status: 200,
    headers: { 'Content-Type': 'application/json' },
  });
const client = (body: unknown) =>
  new FetchHttpClient({
    baseUrl: BASE,
    fetchFn: vi.fn<typeof fetch>().mockResolvedValue(json(body)),
    isOnline: () => true,
  });

const comment = (moderation?: unknown) => ({
  id: 'c1',
  content: 'Texte',
  author: { id: 'u1', username: 'camille' },
  createdAt: minutesAgo(10).toISOString(),
  ...(moderation === undefined ? {} : { moderation }),
});

const details = (extra: Record<string, unknown> = {}) => ({
  id: 'p1',
  name: 'Parking Erlon',
  totalSpots: 30,
  photos: ['https://cdn/b.jpg'],
  photoItems: [
    {
      id: 'ph1',
      url: 'https://cdn/a.jpg',
      isMine: true,
      moderation: { reason: 'personal_data', note: null },
    },
    { id: 'ph2', url: 'https://cdn/b.jpg', isMine: false, moderation: null },
  ],
  coordinates: { latitude: 49.25, longitude: 4.03 },
  addedBy: { id: 'u2', username: 'theo' },
  availability: { availableSpots: null, reportedAt: null, isRecent: false },
  votes: { upvotes: 0, downvotes: 0, userVote: null },
  recentComments: [comment({ reason: 'spam', note: 'Pub' })],
  createdAt: '2026-08-01T10:00:00.000Z',
  ...extra,
});

describe('Modération reçue de l’API', () => {
  it('lit le bandeau « à vérifier », les photos et commentaires masqués d’une fiche', async () => {
    const result = await new HttpParkingGateway(
      client(
        details({ verification: { reason: 'paying', note: 'Panneau', since: NOW.toISOString() } }),
      ),
    ).getDetails('p1');

    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.value.verification).toMatchObject({ reason: 'paying', note: 'Panneau' });
    expect(result.value.photos[0]?.moderation).toEqual({ reason: 'personal_data', note: null });
    expect(result.value.photos[1]?.moderation).toBeNull();
    expect(result.value.recentComments[0]?.moderation).toEqual({ reason: 'spam', note: 'Pub' });
    expect(result.value.remainingPhotoSlots).toBe(2);
  });

  it('reste compatible avec une API sans modération (champs absents)', async () => {
    const result = await new HttpParkingGateway(
      client(details({ photoItems: undefined, recentComments: [comment()] })),
    ).getDetails('p1');

    expect(result.ok && result.value.verification).toBeNull();
    expect(result.ok && result.value.recentComments[0]?.isHidden()).toBe(false);
  });

  it('lit un motif inconnu comme « autre » plutôt que de rejeter la réponse', async () => {
    const result = await new HttpCommentGateway(
      client({
        items: [comment({ reason: 'new_reason_from_the_future', note: null })],
        nextCursor: null,
      }),
    ).list('p1', null);

    expect(result.ok && result.value.items[0]?.moderation?.reason).toBe('other');
  });

  it('lit la pastille « à vérifier » de la liste, absente des anciennes API', async () => {
    const item = (toVerify?: boolean) => ({
      id: toVerify === undefined ? 'old' : 'p1',
      name: 'Parking',
      totalSpots: 10,
      photos: [],
      coordinates: { latitude: 49.25, longitude: 4.03 },
      distanceMeters: 100,
      availability: { availableSpots: null, reportedAt: null, isRecent: false },
      votes: { upvotes: 0, downvotes: 0, score: 0 },
      verified: false,
      createdAt: '2026-08-01T10:00:00.000Z',
      ...(toVerify === undefined ? {} : { toVerify }),
    });

    const result = await new HttpParkingGateway(
      client({ parkings: [item(true), item()] }),
    ).findNearby({
      center: Coordinates.fromSnapshot({ latitude: 49.25, longitude: 4.03 }),
      filters: ParkingFilters.DEFAULT,
    });

    expect(result.ok && result.value.map((parking) => parking.isToVerify())).toEqual([true, false]);
  });

  it('lit le rôle, le compteur et l’encart « Modération » du profil, ou « utilisateur » par défaut', async () => {
    const base = {
      user: { id: 'u1', username: 'camille', email: 'camille@parkfinder.app' },
      stats: {
        parkingsAdded: 0,
        reportsCount: 0,
        votesCount: 0,
        points: 0,
        level: 0,
        nextLevelThreshold: 100,
        progressToNextLevel: 0,
        pointsToNextLevel: 100,
      },
      badges: [],
      rank: null,
      recentParkings: [],
    };
    const moderation = {
      sanctions: [
        { id: 's1', type: 'mute', reason: 'Insultes', startsAt: NOW.toISOString(), endsAt: null },
      ],
      decisions: [
        {
          kind: 'comment',
          parkingId: 'p1',
          commentId: 'c1',
          photoId: null,
          state: 'hidden',
          reason: 'spam',
          note: null,
          decidedAt: NOW.toISOString(),
        },
      ],
    };

    const team = await new HttpProfileGateway(
      client({
        ...base,
        role: 'moderator',
        permissions: ['comment.hide'],
        pendingReports: 4,
        moderation,
      }),
    ).getMyProfile();
    const old = await new HttpProfileGateway(client(base)).getMyProfile();

    expect(team.ok && team.value.access.isTeamMember()).toBe(true);
    expect(team.ok && team.value.pendingReports).toBe(4);
    expect(team.ok && team.value.moderation.activeMute(NOW)?.id).toBe('s1');
    expect(old.ok && old.value.access.isTeamMember()).toBe(false);
    expect(old.ok && old.value.moderation.isEmpty()).toBe(true);
  });
});
