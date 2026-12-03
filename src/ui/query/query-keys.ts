import type { ParkingFiltersSnapshot } from '@domain/search/parking-filters';

export const parkingKeys = {
  all: ['parkings'] as const,
  nearbyAll: () => [...parkingKeys.all, 'nearby'] as const,
  nearby: (latitude: number, longitude: number, filters: ParkingFiltersSnapshot) =>
    [...parkingKeys.nearbyAll(), { latitude, longitude, ...filters }] as const,
  detail: (id: string) => [...parkingKeys.all, 'detail', id] as const,
  comments: (id: string) => [...parkingKeys.all, 'comments', id] as const,
};

export const locationKeys = {
  current: ['location', 'current'] as const,
};

export const sessionKeys = {
  current: ['session'] as const,
};

export const profileKeys = {
  all: ['profile'] as const,
  me: () => [...profileKeys.all, 'me'] as const,
  leaderboard: (month: string) => [...profileKeys.all, 'leaderboard', month] as const,
};

export const moderationKeys = {
  all: ['moderation'] as const,
  parking: (id: string) => [...moderationKeys.all, 'parking', id] as const,
  queue: () => [...moderationKeys.all, 'queue'] as const,
  mutes: () => [...moderationKeys.all, 'mutes'] as const,
  userSanctions: (userId: string) => [...moderationKeys.all, 'sanctions', userId] as const,
  log: (person: string | null, action: string | null) =>
    [...moderationKeys.all, 'log', person, action] as const,
  team: () => [...moderationKeys.all, 'team'] as const,
  people: (query: string) => [...moderationKeys.all, 'people', query] as const,
};
