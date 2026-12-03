/** Routes de park-finder-api. */
export const Endpoints = {
  auth: {
    login: '/auth/login',
    register: '/auth/register',
    refresh: '/auth/refresh',
    logout: '/auth/logout',
  },
  users: {
    me: '/users/me',
    leaderboard: '/users/leaderboard',
  },
  parkings: {
    nearby: '/parkings',
    add: '/parkings/new',
    details: (id: string) => `/parkings/${encodeURIComponent(id)}`,
    photos: (id: string) => `/parkings/${encodeURIComponent(id)}/photos`,
    photo: (id: string, photoId: string) =>
      `/parkings/${encodeURIComponent(id)}/photos/${encodeURIComponent(photoId)}`,
    report: (id: string) => `/parkings/${encodeURIComponent(id)}/report`,
    vote: (id: string) => `/parkings/${encodeURIComponent(id)}/vote`,
    comments: (id: string) => `/parkings/${encodeURIComponent(id)}/comments`,
    /** « Signaler un problème » (modération), distinct de `report` (places libres). */
    problemReports: (id: string) => `/parkings/${encodeURIComponent(id)}/problem-reports`,
    commentProblemReports: (id: string, commentId: string) =>
      `/parkings/${encodeURIComponent(id)}/comments/${encodeURIComponent(commentId)}/problem-reports`,
    photoProblemReports: (id: string, photoId: string) =>
      `/parkings/${encodeURIComponent(id)}/photos/${encodeURIComponent(photoId)}/problem-reports`,
  },
  moderation: {
    parking: (id: string) => `/moderation/parkings/${encodeURIComponent(id)}`,
    reports: '/moderation/reports',
    dismissals: '/moderation/reports/dismissals',
    hiddenComment: (id: string) => `/moderation/comments/${encodeURIComponent(id)}/hidden`,
    hiddenPhoto: (id: string) => `/moderation/photos/${encodeURIComponent(id)}/hidden`,
    parkingToVerify: (id: string) => `/moderation/parkings/${encodeURIComponent(id)}/to-verify`,
    warnings: (userId: string) => `/moderation/users/${encodeURIComponent(userId)}/warnings`,
    mutes: (userId: string) => `/moderation/users/${encodeURIComponent(userId)}/mutes`,
    userSanctions: (userId: string) => `/moderation/users/${encodeURIComponent(userId)}/sanctions`,
    liftSanction: (id: string) => `/moderation/sanctions/${encodeURIComponent(id)}/lifted`,
    activeMutes: '/moderation/sanctions',
    log: '/moderation/log',
  },
  admin: {
    team: '/admin/team',
    users: '/admin/users',
    moderator: (userId: string) => `/admin/moderators/${encodeURIComponent(userId)}`,
    admin: (userId: string) => `/admin/admins/${encodeURIComponent(userId)}`,
    capability: (userId: string, capability: string) =>
      `/admin/admins/${encodeURIComponent(userId)}/capabilities/${encodeURIComponent(capability)}`,
  },
} as const;
