import {
  BadRequestError,
  ConflictError,
  ForbiddenError,
  NotFoundError,
  type GatewayError,
} from '@application/errors/gateway.errors';
import type { Clock } from '@application/ports/clock.port';
import type { TeamGateway } from '@application/ports/team.gateway';
import type { LogAction } from '@domain/moderation/log';
import type { Capability, TeamRole } from '@domain/moderation/moderation';
import type {
  AppointableRole,
  PersonSearchResult,
  TeamMember,
} from '@domain/moderation/team-members';
import { err, ok, type Result } from '@domain/shared/result';
import {
  DEMO_USER,
  type DemoTeamMember,
  type InMemoryParkingStore,
} from './in-memory-parking.store';

const RANK: Record<TeamRole, number> = { user: 0, moderator: 1, admin: 2, super_admin: 3 };
const ROLE_ORDER: Record<string, number> = { super_admin: 0, admin: 1, moderator: 2 };
const APPOINTABLE_FROM: Record<AppointableRole, readonly TeamRole[]> = {
  moderator: ['user'],
  admin: ['user', 'moderator'],
};
const PERMISSION: Record<AppointableRole, string> = {
  moderator: 'moderators.manage',
  admin: 'admins.manage',
};

const forbidden = () => err(new ForbiddenError('Votre rang ne permet pas cette action.'));
const conflict = (code: string) => err(new ConflictError(code, code));

/**
 * Reproduit les routes /admin pour la démo et les tests : DEMO_USER agit avec le rôle et les
 * permissions réglés dans le store. Mêmes règles que l'API (decisions.md, PR 11 et 12).
 */
export class InMemoryTeamGateway implements TeamGateway {
  private sequence = 0;

  constructor(
    private readonly store: InMemoryParkingStore,
    private readonly clock: Clock,
  ) {}

  private can(permission: string): boolean {
    return this.store.teamAccess.permissions.includes(permission);
  }

  private get role(): TeamRole {
    return this.store.teamAccess.role;
  }

  private roleOf(userId: string): TeamRole {
    return this.store.teamMembers().find((member) => member.userId === userId)?.role ?? 'user';
  }

  private isMuted(userId: string): boolean {
    const now = this.clock.now().getTime();
    return this.store
      .sanctionsOf(userId)
      .some(
        (sanction) =>
          sanction.type === 'mute' &&
          sanction.lifted === null &&
          (sanction.endsAt === null || new Date(sanction.endsAt).getTime() > now),
      );
  }

  private canAppoint(userId: string, role: AppointableRole): boolean {
    const current = this.roleOf(userId);
    return (
      this.can(PERMISSION[role]) &&
      RANK[this.role] > RANK[current] &&
      APPOINTABLE_FROM[role].includes(current) &&
      !this.isMuted(userId)
    );
  }

  private canRemove(member: DemoTeamMember): boolean {
    return (
      member.role !== 'super_admin' &&
      this.can(PERMISSION[member.role]) &&
      RANK[this.role] > RANK[member.role]
    );
  }

  listTeam(): Promise<Result<TeamMember[], GatewayError>> {
    if (!this.can('moderators.manage')) return Promise.resolve(forbidden());
    const seesAll = this.can('admins.manage');
    const members = this.store
      .teamMembers()
      .filter((member) => seesAll || member.role === 'moderator')
      .map((member): TeamMember => ({
        ...member,
        canRemove: this.canRemove(member),
        capabilities: seesAll ? member.capabilities : [],
      }))
      .sort(
        (a, b) =>
          (ROLE_ORDER[a.role] ?? 9) - (ROLE_ORDER[b.role] ?? 9) ||
          a.username.localeCompare(b.username),
      );
    return Promise.resolve(ok(members));
  }

  searchPeople(query: string): Promise<Result<PersonSearchResult[], GatewayError>> {
    if (!this.can('moderators.manage')) return Promise.resolve(forbidden());
    const prefix = query.toLowerCase();
    const found = this.store
      .people()
      .filter((person) => person.username.toLowerCase().startsWith(prefix))
      .sort((a, b) => a.username.localeCompare(b.username))
      .slice(0, 10)
      .map((person): PersonSearchResult => ({
        userId: person.id,
        username: person.username,
        role: this.roleOf(person.id),
        isMuted: this.isMuted(person.id),
        canAppointAs: (['moderator', 'admin'] as const).filter((role) =>
          this.canAppoint(person.id, role),
        ),
      }));
    return Promise.resolve(ok(found));
  }

  appoint(
    userId: string,
    role: AppointableRole,
    reason: string | null,
  ): Promise<Result<void, GatewayError>> {
    const person = this.store.people().find((candidate) => candidate.id === userId);
    if (!person) return Promise.resolve(err(new NotFoundError()));
    const previous = this.roleOf(userId);
    if (previous === role) return Promise.resolve(ok(undefined));
    if (!this.can(PERMISSION[role]) || RANK[this.role] <= RANK[previous]) {
      return Promise.resolve(forbidden());
    }
    if (!APPOINTABLE_FROM[role].includes(previous)) {
      return Promise.resolve(conflict('HasAnotherTeamRoleException'));
    }
    if (this.isMuted(userId)) return Promise.resolve(conflict('CannotAppointMutedPersonException'));

    const member: DemoTeamMember = {
      userId,
      username: person.username,
      role,
      grantedAt: this.clock.now().toISOString(),
      grantedBy: { kind: 'user', id: DEMO_USER.id, username: DEMO_USER.username },
      capabilities: [],
    };
    this.store.setTeamMembers([
      ...this.store.teamMembers().filter((existing) => existing.userId !== userId),
      member,
    ]);
    this.recordLog(
      role === 'admin' ? 'admin.appointed' : 'moderator.appointed',
      member,
      reason,
      previous === 'user' ? {} : { previousRole: previous },
    );
    return Promise.resolve(ok(undefined));
  }

  remove(
    userId: string,
    role: AppointableRole,
    reason: string | null,
  ): Promise<Result<void, GatewayError>> {
    const member = this.store.teamMembers().find((existing) => existing.userId === userId);
    if (!member) return Promise.resolve(ok(undefined));
    if (member.role !== role) return Promise.resolve(conflict('HasAnotherTeamRoleException'));
    if (!this.canRemove(member)) return Promise.resolve(forbidden());
    this.store.setTeamMembers(
      this.store.teamMembers().filter((existing) => existing.userId !== userId),
    );
    this.recordLog(role === 'admin' ? 'admin.removed' : 'moderator.removed', member, reason, {});
    return Promise.resolve(ok(undefined));
  }

  grantCapability(
    userId: string,
    capability: Capability,
    expiresAt: string | null,
    reason: string | null,
  ): Promise<Result<void, GatewayError>> {
    const member = this.store.teamMembers().find((existing) => existing.userId === userId);
    if (!this.can('admins.manage')) return Promise.resolve(forbidden());
    if (!member || member.role !== 'admin') {
      return Promise.resolve(conflict('CapabilityForAdminsOnlyException'));
    }
    if (expiresAt !== null && new Date(expiresAt).getTime() <= this.clock.now().getTime()) {
      const code = 'InvalidCapabilityExpiryException';
      return Promise.resolve(err(new BadRequestError(code, code)));
    }
    const current = member.capabilities.find((grant) => grant.name === capability);
    if (current && current.expiresAt === expiresAt) return Promise.resolve(ok(undefined));
    this.replaceMember({
      ...member,
      capabilities: [
        ...member.capabilities.filter((grant) => grant.name !== capability),
        { name: capability, expiresAt },
      ].sort((a, b) => a.name.localeCompare(b.name)),
    });
    this.recordLog('capability.granted', member, reason, {
      capability,
      expiresAt: expiresAt ?? 'none',
    });
    return Promise.resolve(ok(undefined));
  }

  revokeCapability(
    userId: string,
    capability: Capability,
    reason: string | null,
  ): Promise<Result<void, GatewayError>> {
    if (!this.can('admins.manage')) return Promise.resolve(forbidden());
    const member = this.store.teamMembers().find((existing) => existing.userId === userId);
    if (!member?.capabilities.some((grant) => grant.name === capability)) {
      return Promise.resolve(ok(undefined));
    }
    this.replaceMember({
      ...member,
      capabilities: member.capabilities.filter((grant) => grant.name !== capability),
    });
    this.recordLog('capability.revoked', member, reason, { capability });
    return Promise.resolve(ok(undefined));
  }

  private replaceMember(member: DemoTeamMember): void {
    this.store.setTeamMembers(
      this.store
        .teamMembers()
        .map((existing) => (existing.userId === member.userId ? member : existing)),
    );
  }

  private recordLog(
    action: LogAction,
    target: { userId: string; username: string },
    reason: string | null,
    details: Record<string, string>,
  ): void {
    this.store.appendLog({
      id: `team-log-${(this.sequence += 1)}`,
      action,
      actor: { id: DEMO_USER.id, username: DEMO_USER.username, role: this.role },
      target: {
        type: 'user',
        id: target.userId,
        username: target.username,
        parkingId: null,
        parkingName: null,
      },
      reason,
      details,
      createdAt: this.clock.now().toISOString(),
    });
  }
}
