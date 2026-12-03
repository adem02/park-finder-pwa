// @vitest-environment jsdom
import { cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import type { TeamRole } from '@domain/moderation/moderation';
import type { PendingReportView, SanctionHistoryItem, TeamDecision } from '@domain/moderation/team';
import { CurrentUser } from '@domain/user/current-user';
import {
  DEMO_USER,
  type DemoParkingRecord,
} from '@infrastructure/in-memory/in-memory-parking.store';
import { ModerationPage } from '@ui/features/moderation/moderation-page';
import { ParkingCommentsPage } from '@ui/features/parking/parking-comments-page';
import { ParkingDetailsPage } from '@ui/features/parking/parking-details-page';
import { ProfilePage } from '@ui/features/profile/profile-page';
import { NOW, aComment, aRecord, anAuthor } from '../../support/parking.builder';
import { createTestContainer, renderInApp } from '../../support/render-in-app';

afterEach(cleanup);

const troll = anAuthor('troll');
const inHours = (hours: number) => new Date(NOW.getTime() + hours * 3_600_000).toISOString();

const report = (
  id: string,
  reporter: string,
  reason: PendingReportView['reason'] = 'spam',
): PendingReportView => ({
  id,
  reason,
  details: null,
  reportedAt: inHours(-2),
  reporter: { id: `author-${reporter}`, username: reporter, isSystem: false },
});

/** Un parking de camille_r, avec un commentaire de troll signalé deux fois. */
const reportedComment = (overrides: Partial<DemoParkingRecord> = {}) =>
  aRecord({
    id: 'p1',
    name: 'Parking Erlon',
    comments: [aComment({ id: 'c1', author: troll, content: 'Achetez ici' })],
    pendingReports: { 'comment:c1': [report('r1', 'voisin'), report('r2', 'marie')] },
    ...overrides,
  });

const hiddenBy = (role: TeamRole): TeamDecision => ({
  state: 'hidden',
  reason: 'spam',
  note: null,
  decidedAt: inHours(-1),
  decidedBy: { id: `author-chef-${role}`, username: `chef-${role}`, role },
});

const setup = (role: TeamRole, records: readonly DemoParkingRecord[]) => {
  const test = createTestContainer(records);
  test.store.setTeamAccess({ role, permissions: [] });
  return test;
};

const dialog = (name: string) => screen.getByRole('dialog', { name });

describe('Les écrans de l’équipe (vrais use cases, store en mémoire)', () => {
  describe('sur la fiche, pour un modérateur', () => {
    it('marque un commentaire signalé et montre qui l’a signalé, et pourquoi', async () => {
      const { container } = setup('moderator', [reportedComment()]);
      renderInApp(<ParkingDetailsPage parkingId="p1" />, container);

      expect(await screen.findByText('Signalé 2 fois')).toBeInTheDocument();
      fireEvent.click(screen.getByRole('button', { name: 'Modérer le commentaire de troll' }));

      const menu = dialog('Modérer ce commentaire');
      expect(within(menu).getByText('Par troll (utilisateur)')).toBeInTheDocument();
      const reports = within(menu).getByRole('list', { name: 'Signalements en attente' });
      expect(
        within(reports)
          .getAllByRole('listitem')
          .map((item) => item.textContent),
      ).toEqual(['Publicité ou hors sujet · voisin', 'Publicité ou hors sujet · marie']);
      // Un membre de l'équipe agit : il ne « signale » pas.
      expect(
        screen.queryByRole('button', { name: /Signaler un problème avec le commentaire/ }),
      ).toBeNull();
    });

    it('masque un commentaire avec un motif : la décision et son auteur s’affichent, la marque disparaît', async () => {
      const { container } = setup('moderator', [reportedComment()]);
      renderInApp(<ParkingDetailsPage parkingId="p1" />, container);

      fireEvent.click(
        await screen.findByRole('button', { name: 'Modérer le commentaire de troll' }),
      );
      fireEvent.click(
        within(dialog('Modérer ce commentaire')).getByRole('button', { name: 'Masquer' }),
      );
      const form = dialog('Masquer');
      const submit = within(form).getByRole('button', { name: 'Masquer' });
      expect(submit).toBeDisabled();
      expect(within(form).getByText('L’auteur verra le motif et la note.')).toBeInTheDocument();

      fireEvent.click(within(form).getByRole('radio', { name: 'Publicité ou hors sujet' }));
      fireEvent.click(submit);

      expect(await screen.findByText('Commentaire masqué.')).toBeInTheDocument();
      expect(
        await screen.findByText(/Masqué : publicité ou hors sujet · par Vous \(modérateur\)/),
      ).toBeInTheDocument();
      await waitFor(() => expect(screen.queryByText('Signalé 2 fois')).toBeNull());
    });

    it('exige une note avec le motif « Autre »', async () => {
      const { container } = setup('moderator', [reportedComment()]);
      renderInApp(<ParkingDetailsPage parkingId="p1" />, container);

      fireEvent.click(
        await screen.findByRole('button', { name: 'Modérer le commentaire de troll' }),
      );
      fireEvent.click(
        within(dialog('Modérer ce commentaire')).getByRole('button', { name: 'Masquer' }),
      );
      const form = dialog('Masquer');
      fireEvent.click(within(form).getByRole('radio', { name: 'Autre' }));
      const submit = within(form).getByRole('button', { name: 'Masquer' });
      expect(submit).toBeDisabled();

      fireEvent.change(within(form).getByLabelText('Note (obligatoire)'), {
        target: { value: 'Lien vers un site de paris' },
      });
      expect(submit).toBeEnabled();
    });

    it('ne laisse pas défaire la décision d’un rang supérieur (règle 10), mais laisse sanctionner l’auteur', async () => {
      const { container } = setup('moderator', [
        reportedComment({
          pendingReports: {},
          comments: [
            aComment({
              id: 'c1',
              author: troll,
              moderation: { reason: 'spam', note: null },
            }),
          ],
          teamDecisions: { 'comment:c1': hiddenBy('admin') },
        }),
      ]);
      renderInApp(<ParkingDetailsPage parkingId="p1" />, container);

      fireEvent.click(
        await screen.findByRole('button', { name: 'Modérer le commentaire de troll' }),
      );
      const menu = dialog('Modérer ce commentaire');
      expect(within(menu).getByText(/par chef-admin \(admin\)/)).toBeInTheDocument();
      expect(within(menu).queryByRole('button', { name: 'Restaurer' })).toBeNull();
      expect(within(menu).getByText(/vous ne pouvez pas la défaire/)).toBeInTheDocument();
      expect(within(menu).getByRole('button', { name: 'Sanctionner troll' })).toBeInTheDocument();
    });

    it('ne propose rien sur son propre commentaire', async () => {
      const { container } = setup('moderator', [
        aRecord({ id: 'p1', comments: [aComment({ id: 'mine', author: DEMO_USER })] }),
      ]);
      renderInApp(<ParkingDetailsPage parkingId="p1" />, container);

      expect(await screen.findByText('Accès facile, bien éclairé le soir.')).toBeInTheDocument();
      await screen.findByRole('button', { name: 'Modérer' });
      expect(screen.queryByRole('button', { name: /Modérer le commentaire/ })).toBeNull();
      expect(
        screen.queryByRole('button', { name: /Signaler un problème avec le commentaire/ }),
      ).toBeNull();
    });

    it('marque un parking « à vérifier » : le bandeau public apparaît', async () => {
      const { container } = setup('moderator', [aRecord({ id: 'p1' })]);
      renderInApp(<ParkingDetailsPage parkingId="p1" />, container);

      fireEvent.click(await screen.findByRole('button', { name: 'Modérer' }));
      fireEvent.click(
        within(dialog('Modérer ce parking')).getByRole('button', {
          name: 'Marquer « à vérifier »',
        }),
      );
      const form = dialog('Marquer « à vérifier »');
      expect(
        within(form).getByText(
          'Le motif et la note s’afficheront à tous dans le bandeau du parking.',
        ),
      ).toBeInTheDocument();
      fireEvent.click(within(form).getByRole('radio', { name: 'Devenu payant' }));
      fireEvent.click(within(form).getByRole('button', { name: 'Marquer « à vérifier »' }));

      expect(await screen.findByText('Parking marqué « à vérifier ».')).toBeInTheDocument();
      expect(await screen.findByRole('note', { name: 'Parking à vérifier' })).toBeInTheDocument();
    });

    it('coupe la parole dans la limite de son rang, puis refuse une deuxième parole coupée', async () => {
      const { container } = setup('moderator', [reportedComment()]);
      renderInApp(<ParkingDetailsPage parkingId="p1" />, container);

      const openSanction = async () => {
        fireEvent.click(
          await screen.findByRole('button', { name: 'Modérer le commentaire de troll' }),
        );
        fireEvent.click(
          within(dialog('Modérer ce commentaire')).getByRole('button', {
            name: 'Sanctionner troll',
          }),
        );
        return dialog('Sanctionner troll');
      };

      let form = await openSanction();
      expect(within(form).getByRole('radio', { name: '24 h' })).toBeEnabled();
      expect(within(form).getByRole('radio', { name: '7 jours' })).toBeEnabled();
      expect(within(form).getByRole('radio', { name: '30 jours' })).toBeDisabled();
      expect(within(form).getByRole('radio', { name: 'Sans fin' })).toBeDisabled();
      const submit = within(form).getByRole('button', { name: 'Couper la parole' });
      expect(submit).toBeDisabled();

      fireEvent.change(within(form).getByLabelText('Motif (la personne le lira)'), {
        target: { value: 'Publicités répétées' },
      });
      fireEvent.click(submit);
      expect(await screen.findByText('Parole coupée.')).toBeInTheDocument();

      form = await openSanction();
      expect(await within(form).findByLabelText('Sanctions récentes')).toHaveTextContent(
        /Parole coupée le .*\(en cours\) · par Vous/,
      );
      fireEvent.change(within(form).getByLabelText('Motif (la personne le lira)'), {
        target: { value: 'Encore' },
      });
      fireEvent.click(within(form).getByRole('button', { name: 'Couper la parole' }));
      expect(await within(form).findByRole('alert')).toHaveTextContent(
        'La parole de cette personne est déjà coupée.',
      );
    });
  });

  describe('pour un admin', () => {
    it('restaure le commentaire masqué par un modérateur', async () => {
      const { container } = setup('admin', [
        reportedComment({
          pendingReports: {},
          comments: [
            aComment({ id: 'c1', author: troll, moderation: { reason: 'spam', note: null } }),
          ],
          teamDecisions: { 'comment:c1': hiddenBy('moderator') },
        }),
      ]);
      renderInApp(<ParkingCommentsPage parkingId="p1" />, container);

      fireEvent.click(
        await screen.findByRole('button', { name: 'Modérer le commentaire de troll' }),
      );
      fireEvent.click(
        within(dialog('Modérer ce commentaire')).getByRole('button', { name: 'Restaurer' }),
      );

      expect(await screen.findByText('Commentaire restauré.')).toBeInTheDocument();
      await waitFor(() => expect(screen.queryByText(/Masqué : /)).toBeNull());
    });
  });

  describe('pour un utilisateur', () => {
    it('ne montre ni marque ni action de l’équipe, seulement le drapeau', async () => {
      const { container } = setup('user', [reportedComment()]);
      renderInApp(<ParkingDetailsPage parkingId="p1" />, container);

      expect(
        await screen.findByRole('button', {
          name: 'Signaler un problème avec le commentaire de troll',
        }),
      ).toBeInTheDocument();
      expect(screen.queryByText('Signalé 2 fois')).toBeNull();
      expect(screen.queryByRole('button', { name: /Modérer/ })).toBeNull();
    });
  });

  describe('le bouton « Modération » du profil', () => {
    const me = CurrentUser.fromSnapshot({
      id: DEMO_USER.id,
      username: 'Vous',
      email: null,
      photoUrl: null,
    });

    it('apparaît pour un admin, avec le nombre de signalements en attente', async () => {
      const { container } = setup('admin', [reportedComment()]);
      renderInApp(<ProfilePage user={me} />, container);

      const link = await screen.findByRole('link', { name: /Modération/ });
      expect(link).toHaveTextContent('2 signalements en attente');
    });

    it('n’apparaît pas pour un modérateur, qui agit depuis les fiches', async () => {
      const { container } = setup('moderator', [reportedComment()]);
      renderInApp(<ProfilePage user={me} />, container);

      await screen.findByText('Progression');
      expect(screen.queryByRole('link', { name: /Modération/ })).toBeNull();
    });
  });

  describe('la vue Modération', () => {
    it('liste les signalements en attente et les classe sans suite', async () => {
      const { container } = setup('admin', [reportedComment()]);
      renderInApp(<ModerationPage />, container);

      const card = (await screen.findByText('Achetez ici')).closest('li') as HTMLElement;
      expect(card).toHaveTextContent('Commentaire · Parking Erlon');
      expect(card).toHaveTextContent('Par troll (utilisateur)');
      expect(within(card).getByRole('link', { name: 'Ouvrir la fiche' })).toBeInTheDocument();

      fireEvent.click(within(card).getByRole('button', { name: 'Classer' }));

      expect(await screen.findByText('Signalements classés sans suite.')).toBeInTheDocument();
      expect(await screen.findByText('Aucun signalement en attente.')).toBeInTheDocument();
    });

    it('masque depuis la file : la carte quitte la file', async () => {
      const { container } = setup('admin', [reportedComment()]);
      renderInApp(<ModerationPage />, container);

      const card = (await screen.findByText('Achetez ici')).closest('li') as HTMLElement;
      fireEvent.click(within(card).getByRole('button', { name: 'Masquer' }));
      const form = dialog('Masquer');
      fireEvent.click(within(form).getByRole('radio', { name: 'Publicité ou hors sujet' }));
      fireEvent.click(within(form).getByRole('button', { name: 'Masquer' }));

      expect(await screen.findByText('Commentaire masqué.')).toBeInTheDocument();
      expect(await screen.findByText('Aucun signalement en attente.')).toBeInTheDocument();
    });

    it('liste les paroles coupées et ne laisse lever que celles d’un rang inférieur', async () => {
      const { container, store } = setup('admin', [reportedComment()]);
      const mute = (id: string, role: TeamRole): SanctionHistoryItem => ({
        id,
        type: 'mute',
        reason: `Motif ${id}`,
        startsAt: inHours(-1),
        endsAt: inHours(24),
        inForce: true,
        issuedBy: { id: `author-${role}`, username: `chef-${role}`, role },
        lifted: null,
      });
      store.setSanctionsOf(troll.id, [mute('m1', 'moderator')]);
      store.setSanctionsOf('author-camille_r', [mute('m2', 'super_admin')]);
      renderInApp(<ModerationPage />, container);

      fireEvent.click(await screen.findByRole('tab', { name: 'Sanctions en cours' }));
      const byModerator = (await screen.findByText('« Motif m1 »')).closest('li') as HTMLElement;
      const bySuperAdmin = screen.getByText('« Motif m2 »').closest('li') as HTMLElement;
      expect(bySuperAdmin).toHaveTextContent('Décidée par un rang égal ou supérieur au vôtre.');
      expect(within(bySuperAdmin).queryByRole('button', { name: 'Lever' })).toBeNull();

      fireEvent.click(within(byModerator).getByRole('button', { name: 'Lever' }));

      expect(await screen.findByText('Sanction levée.')).toBeInTheDocument();
      await waitFor(() => expect(screen.queryByText('« Motif m1 »')).toBeNull());
    });

    it('est réservée aux admins : un modérateur n’y voit rien', async () => {
      const { container } = setup('moderator', [reportedComment()]);
      renderInApp(<ModerationPage />, container);

      expect(
        await screen.findByText('Cette vue est réservée aux administrateurs.'),
      ).toBeInTheDocument();
      expect(screen.queryByRole('tab')).toBeNull();
    });
  });
});
