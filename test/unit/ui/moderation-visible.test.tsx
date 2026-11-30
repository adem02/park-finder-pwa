// @vitest-environment jsdom
import { cleanup, screen, within } from '@testing-library/react';
import { useState } from 'react';
import { afterEach, describe, expect, it } from 'vitest';
import { CurrentUser } from '@domain/user/current-user';
import { ParkingFilters } from '@domain/search/parking-filters';
import { DEMO_USER } from '@infrastructure/in-memory/in-memory-parking.store';
import { ParkingCommentsPage } from '@ui/features/parking/parking-comments-page';
import { ParkingDetailsPage } from '@ui/features/parking/parking-details-page';
import { ProfilePage } from '@ui/features/profile/profile-page';
import { ListPage } from '@ui/features/search/list-page';
import { NOW, aComment, aRecord } from '../../support/parking.builder';
import { createTestContainer, renderInApp } from '../../support/render-in-app';

afterEach(cleanup);

const inHours = (hours: number) => new Date(NOW.getTime() + hours * 3_600_000).toISOString();

const muted = {
  sanctions: [
    {
      id: 'ref-42',
      type: 'mute' as const,
      reason: 'Insultes répétées',
      startsAt: inHours(-1),
      endsAt: inHours(24),
    },
  ],
  decisions: [],
};

describe('La modération telle que la voient les utilisateurs', () => {
  it('montre à tous le bandeau « à vérifier » avec le motif et la note', async () => {
    const { container } = createTestContainer([
      aRecord({
        id: 'p1',
        verification: { reason: 'paying', note: 'Panneau payant posé', since: NOW.toISOString() },
      }),
    ]);
    renderInApp(<ParkingDetailsPage parkingId="p1" />, container);

    const banner = await screen.findByRole('note', { name: 'Parking à vérifier' });
    expect(within(banner).getByText('À vérifier : devenu payant')).toBeInTheDocument();
    expect(within(banner).getByText('Panneau payant posé')).toBeInTheDocument();
  });

  it('montre une pastille « À vérifier » dans la liste', async () => {
    const { container } = createTestContainer([
      aRecord({
        id: 'p1',
        name: 'Parking douteux',
        verification: { reason: 'paying', note: null, since: NOW.toISOString() },
      }),
    ]);
    function List() {
      const [filters, setFilters] = useState(ParkingFilters.DEFAULT);
      return <ListPage filters={filters} onFiltersChange={setFilters} />;
    }
    renderInApp(<List />, container);

    const row = await screen.findByRole('link', { name: /Parking douteux/ });
    expect(within(row).getByText('À vérifier')).toBeInTheDocument();
  });

  it('montre à l’auteur son commentaire et sa photo masqués, avec le motif', async () => {
    const { container } = createTestContainer([
      aRecord({
        id: 'p1',
        photos: ['https://cdn/mine.jpg'],
        myPhotos: ['https://cdn/mine.jpg'],
        photoModeration: { 'https://cdn/mine.jpg': { reason: 'personal_data', note: null } },
        comments: [
          aComment({
            id: 'c-mine',
            author: DEMO_USER,
            content: 'Mon commentaire',
            moderation: { reason: 'spam', note: 'Lien publicitaire' },
          }),
        ],
      }),
    ]);
    renderInApp(<ParkingDetailsPage parkingId="p1" />, container);

    expect(
      await screen.findByText(
        'Masqué par la modération : publicité ou hors sujet (Lien publicitaire). Visible seulement par vous et l’équipe.',
      ),
    ).toBeInTheDocument();
    expect(screen.getByText(/Masquée par la modération/)).toBeInTheDocument();
  });

  it('remplace le champ de commentaire par le motif, la fin et le recours quand la parole est coupée', async () => {
    const { container, store } = createTestContainer([aRecord({ id: 'p1' })]);
    store.setModeration(muted);
    renderInApp(<ParkingCommentsPage parkingId="p1" />, container);

    const notice = (await screen.findByText(/Vous ne pouvez plus commenter/)).closest(
      '[role="status"]',
    ) as HTMLElement;
    expect(
      within(notice).getByText(/Vous ne pouvez plus commenter ni publier de photo jusqu’au/),
    ).toBeInTheDocument();
    expect(within(notice).getByText('Motif : Insultes répétées')).toBeInTheDocument();
    expect(within(notice).getByText('ref-42')).toBeInTheDocument();
    expect(screen.queryByRole('textbox', { name: 'Votre commentaire' })).toBeNull();
  });

  it('empêche d’ajouter des photos à une fiche quand la parole est coupée', async () => {
    const { container, store } = createTestContainer([aRecord({ id: 'p1' })]);
    store.setModeration(muted);
    renderInApp(<ParkingDetailsPage parkingId="p1" />, container);

    expect(await screen.findByText(/Ajout de photos impossible/)).toBeInTheDocument();
  });

  it('montre l’encart « Modération » du profil : sanction, référence, décision sur son contenu', async () => {
    const { container, store } = createTestContainer([aRecord({ id: 'p1', addedBy: DEMO_USER })]);
    store.setModeration({
      ...muted,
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
    });
    const me = CurrentUser.fromSnapshot({
      id: DEMO_USER.id,
      username: 'Vous',
      email: null,
      photoUrl: null,
    });
    renderInApp(<ProfilePage user={me} />, container);

    const panel = await screen.findByRole('region', { name: 'Modération' });
    expect(within(panel).getByText(/Parole coupée jusqu’au/)).toBeInTheDocument();
    expect(within(panel).getByText('ref-42')).toBeInTheDocument();
    expect(within(panel).getByText('Commentaire masqué')).toBeInTheDocument();
    expect(within(panel).getByRole('link', { name: 'Voir le parking' })).toHaveAttribute(
      'href',
      '/parking/p1',
    );
  });

  it('n’affiche aucun encart « Modération » quand il n’y a rien', async () => {
    const { container } = createTestContainer([aRecord({ id: 'p1', addedBy: DEMO_USER })]);
    const me = CurrentUser.fromSnapshot({
      id: DEMO_USER.id,
      username: 'Vous',
      email: null,
      photoUrl: null,
    });
    renderInApp(<ProfilePage user={me} />, container);

    expect(await screen.findByRole('region', { name: 'Mes contributions' })).toBeInTheDocument();
    expect(screen.queryByRole('region', { name: 'Modération' })).toBeNull();
  });
});
