import {
  ConflictError,
  ForbiddenError,
  NotFoundError,
  type GatewayError,
} from '@application/errors/gateway.errors';
import type { ProblemReportGateway } from '@application/ports/problem-report.gateway';
import { ALREADY_REPORTED_CODE } from '@application/report/report-problem.use-case';
import type { ProblemReport, ProblemReportTarget } from '@domain/report/problem-report';
import { err, ok, type Result } from '@domain/shared/result';
import { DEMO_USER, type InMemoryParkingStore } from './in-memory-parking.store';

/**
 * Reproduit l'API pour DEMO_USER : cible introuvable = 404, son propre contenu = 403, un second
 * signalement de la même cible = 409. Pas de modération en démo : un signalement reste en attente.
 */
export class InMemoryProblemReportGateway implements ProblemReportGateway {
  private readonly pending = new Set<string>();

  constructor(private readonly store: InMemoryParkingStore) {}

  /** Signalements reçus, pour les tests. */
  get filed(): readonly string[] {
    return [...this.pending];
  }

  report(report: ProblemReport): Promise<Result<void, GatewayError>> {
    const author = this.authorOf(report.target);
    if (author === undefined) return Promise.resolve(err(new NotFoundError()));
    if (author === DEMO_USER.id) {
      return Promise.resolve(
        err(new ForbiddenError('Vous ne pouvez pas signaler votre propre contenu.')),
      );
    }

    const key = InMemoryProblemReportGateway.keyOf(report.target);
    if (this.pending.has(key)) {
      return Promise.resolve(
        err(new ConflictError('Vous avez déjà signalé ce contenu.', ALREADY_REPORTED_CODE)),
      );
    }
    this.pending.add(key);
    return Promise.resolve(ok(undefined));
  }

  /** L'id de l'auteur de la cible, ou undefined si elle n'existe pas. */
  private authorOf(target: ProblemReportTarget): string | undefined {
    const record = this.store.find(target.parkingId);
    if (!record) return undefined;

    switch (target.kind) {
      case 'parking':
        return record.addedBy.id;
      case 'comment':
        return record.comments.find((comment) => comment.id === target.commentId)?.author.id;
      case 'photo':
        // En démo, l'id d'une photo est son URL ; myPhotos liste celles de DEMO_USER.
        if (!record.photos.includes(target.photoId)) return undefined;
        return record.myPhotos?.includes(target.photoId) ? DEMO_USER.id : 'community';
    }
  }

  private static keyOf(target: ProblemReportTarget): string {
    switch (target.kind) {
      case 'parking':
        return `parking:${target.parkingId}`;
      case 'comment':
        return `comment:${target.parkingId}:${target.commentId}`;
      case 'photo':
        return `photo:${target.parkingId}:${target.photoId}`;
    }
  }
}
