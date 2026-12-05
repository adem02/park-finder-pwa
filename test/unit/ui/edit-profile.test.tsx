// @vitest-environment jsdom
import { cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { CurrentUser, type CurrentUserSnapshot } from '@domain/user/current-user';
import { DEMO_USER } from '@infrastructure/in-memory/in-memory-parking.store';
import { SettingsPage } from '@ui/features/settings/settings-page';
import { sessionKeys } from '@ui/query/query-keys';
import { createTestContainer, renderInApp } from '../../support/render-in-app';

afterEach(cleanup);

const snapshot = (photoUrl: string | null): CurrentUserSnapshot => ({
  id: DEMO_USER.id,
  username: 'jeandupont',
  email: 'jean@example.com',
  photoUrl,
});

const open = (photoUrl: string | null = null) => {
  const { container } = createTestContainer([]);
  const view = renderInApp(
    <SettingsPage user={CurrentUser.fromSnapshot(snapshot(photoUrl))} />,
    container,
  );
  view.queryClient.setQueryData(sessionKeys.current, snapshot(photoUrl));
  return view;
};

const sheet = () => screen.getByRole('dialog', { name: 'Modifier le profil' });

describe('Modifier son profil', () => {
  it('change de pseudo : la session prend le nouveau nom tout de suite', async () => {
    const { queryClient } = open();

    fireEvent.click(await screen.findByRole('button', { name: 'Modifier' }));
    const save = within(sheet()).getByRole('button', { name: 'Enregistrer' });
    // Rien n'a changé : rien à enregistrer.
    expect(save).toBeDisabled();
    fireEvent.change(within(sheet()).getByLabelText('Nom d’utilisateur'), {
      target: { value: '  anonyme51 ' },
    });
    fireEvent.click(save);

    expect(await screen.findByText('Profil mis à jour.')).toBeInTheDocument();
    expect(queryClient.getQueryData<CurrentUserSnapshot>(sessionKeys.current)?.username).toBe(
      'anonyme51',
    );
  });

  it('dit sous le champ qu’un pseudo est déjà pris (sans tenir compte de la casse)', async () => {
    open();

    fireEvent.click(await screen.findByRole('button', { name: 'Modifier' }));
    fireEvent.change(within(sheet()).getByLabelText('Nom d’utilisateur'), {
      target: { value: 'Camille_R' },
    });
    fireEvent.click(within(sheet()).getByRole('button', { name: 'Enregistrer' }));

    expect(
      await within(sheet()).findByText(
        'Ce nom d’utilisateur est déjà pris. Choisissez-en un autre.',
      ),
    ).toBeInTheDocument();
  });

  it('refuse un pseudo trop court sans appeler l’API', async () => {
    open();

    fireEvent.click(await screen.findByRole('button', { name: 'Modifier' }));
    fireEvent.change(within(sheet()).getByLabelText('Nom d’utilisateur'), {
      target: { value: 'ab' },
    });
    fireEvent.click(within(sheet()).getByRole('button', { name: 'Enregistrer' }));

    expect(await within(sheet()).findByText('Au moins 3 caractères.')).toBeInTheDocument();
  });

  it('propose de retirer la photo seulement s’il y en a une, et l’efface de la session', async () => {
    const { queryClient } = open('https://lh3.googleusercontent.com/a/photo');

    fireEvent.click(await screen.findByRole('button', { name: 'Modifier' }));
    fireEvent.click(within(sheet()).getByRole('switch', { name: /Ne plus afficher ma photo/ }));
    fireEvent.click(within(sheet()).getByRole('button', { name: 'Enregistrer' }));

    await waitFor(() =>
      expect(
        queryClient.getQueryData<CurrentUserSnapshot>(sessionKeys.current)?.photoUrl,
      ).toBeNull(),
    );
  });

  it('sans photo, pas d’interrupteur', async () => {
    open(null);

    fireEvent.click(await screen.findByRole('button', { name: 'Modifier' }));

    expect(within(sheet()).queryByRole('switch')).not.toBeInTheDocument();
  });
});
