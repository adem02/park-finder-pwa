// @vitest-environment jsdom
import { cleanup, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { CurrentUser } from '@domain/user/current-user';
import { DEMO_USER } from '@infrastructure/in-memory/in-memory-parking.store';
import { ParkingCommentsPage } from '@ui/features/parking/parking-comments-page';
import { ParkingDetailsPage } from '@ui/features/parking/parking-details-page';
import { ProfilePage } from '@ui/features/profile/profile-page';
import { aComment, aRecord } from '../../support/parking.builder';
import { createTestContainer, renderInApp } from '../../support/render-in-app';

afterEach(cleanup);

const me = CurrentUser.fromSnapshot({
  id: DEMO_USER.id,
  username: 'Vous',
  email: 'demo@parkfinder.app',
  photoUrl: null,
});

describe('Skeletons pendant le chargement', () => {
  it.each([
    ['le profil', 'Chargement du profil', () => <ProfilePage user={me} />],
    ['la fiche', 'Chargement du parking', () => <ParkingDetailsPage parkingId="p1" />],
    [
      'les commentaires',
      'Chargement des commentaires',
      () => <ParkingCommentsPage parkingId="p1" />,
    ],
  ])('%s montre sa forme, annoncée une fois, puis le contenu', async (_label, name, ui) => {
    const { container } = createTestContainer([
      aRecord({ id: 'p1', name: 'Parking Erlon', comments: [aComment({ id: 'c1' })] }),
    ]);
    renderInApp(ui(), container);

    const skeleton = await screen.findByRole('status', { name });
    expect(skeleton).toHaveAttribute('aria-busy', 'true');
    // Les blocs eux-mêmes sont décoratifs : rien d'autre n'est lu.
    expect(skeleton.querySelectorAll('[aria-hidden="true"]').length).toBeGreaterThan(1);

    await waitFor(() => expect(screen.queryByRole('status', { name })).not.toBeInTheDocument());
  });
});
