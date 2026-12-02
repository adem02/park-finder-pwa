// @vitest-environment jsdom
import { cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ServerError } from '@application/errors/gateway.errors';
import type { TeamAccessSnapshot } from '@domain/moderation/moderation';
import { endOfDay } from '@domain/moderation/team-members';
import { err } from '@domain/shared/result';
import { CurrentUser } from '@domain/user/current-user';
import { DEMO_USER, type DemoTeamMember } from '@infrastructure/in-memory/in-memory-parking.store';
import { InMemoryTeamGateway } from '@infrastructure/in-memory/in-memory-team.gateway';
import { ModerationPage } from '@ui/features/moderation/moderation-page';
import { SanctionForm } from '@ui/features/moderation/team-sheets';
import { ProfilePage } from '@ui/features/profile/profile-page';
import { NOW, aComment, aRecord, anAuthor } from '../../support/parking.builder';
import { createTestContainer, renderInApp } from '../../support/render-in-app';

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

/** Grand écran : la console remplace les onglets. */
const onWideScreen = () => {
  vi.stubGlobal(
    'matchMedia',
    vi.fn((media: string) => ({
      matches: true,
      media,
      onchange: null,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      addListener: vi.fn(),
      removeListener: vi.fn(),
      dispatchEvent: vi.fn(),
    })),
  );
};

const daysFromNow = (days: number) => new Date(NOW.getTime() + days * 86_400_000).toISOString();
const dialog = (name: string) => screen.getByRole('dialog', { name });
const REASON = 'Motif (facultatif, gardé au journal)';

const SUPER_ADMIN: TeamAccessSnapshot = {
  role: 'super_admin',
  permissions: ['moderators.manage', 'admins.manage', 'sanctions.long'],
};

/** patron (super-admin, par le workflow), chef (admin nommé par patron), modo (nommé par chef). */
const TEAM: DemoTeamMember[] = [
  {
    userId: 'u-patron',
    username: 'patron',
    role: 'super_admin',
    grantedAt: daysFromNow(-300),
    grantedBy: { kind: 'workflow', login: 'ahmed' },
    capabilities: [],
  },
  {
    userId: 'u-chef',
    username: 'chef',
    role: 'admin',
    grantedAt: daysFromNow(-100),
    grantedBy: { kind: 'user', id: 'u-patron', username: 'patron' },
    capabilities: [{ name: 'moderators.manage', expiresAt: null }],
  },
  {
    userId: 'u-modo',
    username: 'modo',
    role: 'moderator',
    grantedAt: daysFromNow(-10),
    grantedBy: { kind: 'user', id: 'u-chef', username: 'chef' },
    capabilities: [],
  },
];

/** Des contributeurs à trouver : karim, et kader dont la parole est coupée. */
const setup = (access: TeamAccessSnapshot) => {
  const test = createTestContainer([
    aRecord({
      id: 'p1',
      comments: [
        aComment({ id: 'c1', author: anAuthor('karim') }),
        aComment({ id: 'c2', author: anAuthor('kader') }),
      ],
    }),
  ]);
  test.store.setTeamAccess(access);
  test.store.setTeamMembers(TEAM);
  test.store.setSanctionsOf('author-kader', [
    {
      id: 's1',
      type: 'mute',
      reason: 'Insultes',
      startsAt: daysFromNow(-1),
      endsAt: daysFromNow(2),
      inForce: true,
      issuedBy: { id: 'u-patron', username: 'patron', role: 'super_admin' },
      lifted: null,
    },
  ]);
  return test;
};

const openTeamTab = async () => {
  fireEvent.click(await screen.findByRole('tab', { name: 'Équipe' }));
  return screen.findByRole('list', { name: 'Membres de l’équipe' });
};

describe('L’onglet « Équipe » (vrais use cases, store en mémoire)', () => {
  describe('sur téléphone', () => {
    it('le super-admin voit toute l’équipe, qui a nommé qui et quand', async () => {
      const { container } = setup(SUPER_ADMIN);
      renderInApp(<ModerationPage />, container);

      const list = await openTeamTab();

      const cards = within(list).getAllByRole('listitem');
      expect(cards.map((card) => card.querySelector('strong')?.textContent)).toEqual([
        'patron',
        'chef',
        'modo',
      ]);
      expect(cards[0]).toHaveTextContent(/Nommé le .*, par ahmed \(GitHub\)/);
      expect(cards[1]).toHaveTextContent(/, par patron/);
      expect(cards[1]).toHaveTextContent('Capacités : 1 sur 4');
      expect(cards[2]).toHaveTextContent(/, par chef/);
    });

    it('n’apparaît pas pour un admin sans la capacité « Gérer les modérateurs »', async () => {
      const { container } = setup({ role: 'admin', permissions: [] });
      renderInApp(<ModerationPage />, container);

      expect(await screen.findByRole('tab', { name: 'Journal' })).toBeInTheDocument();
      expect(screen.queryByRole('tab', { name: 'Équipe' })).not.toBeInTheDocument();
    });

    it('nomme un modérateur : recherche, rôle proposé par l’API, motif facultatif, journal', async () => {
      const { container, store } = setup(SUPER_ADMIN);
      renderInApp(<ModerationPage />, container);
      await openTeamTab();

      fireEvent.click(screen.getByRole('button', { name: 'Nommer quelqu’un' }));
      const sheet = dialog('Nommer quelqu’un');
      fireEvent.change(within(sheet).getByLabelText('Pseudo'), { target: { value: 'ka' } });

      expect(
        await within(sheet).findByRole('button', { name: 'Nommer admin : karim' }),
      ).toBeInTheDocument();
      // Parole coupée : aucun bouton (D7).
      expect(
        within(sheet).getByText('Parole coupée : impossible de la nommer.'),
      ).toBeInTheDocument();
      expect(within(sheet).queryByRole('button', { name: /kader/ })).not.toBeInTheDocument();

      fireEvent.click(within(sheet).getByRole('button', { name: 'Nommer modérateur : karim' }));
      const confirm = within(sheet).getByRole('button', { name: 'Confirmer' });
      // Motif facultatif ; seul un motif trop long bloque.
      expect(confirm).toBeEnabled();
      fireEvent.change(within(sheet).getByLabelText(REASON), {
        target: { value: 'x'.repeat(501) },
      });
      expect(confirm).toBeDisabled();
      fireEvent.change(within(sheet).getByLabelText(REASON), {
        target: { value: 'Très actif sur Reims' },
      });
      fireEvent.click(confirm);

      expect(await screen.findByText('Modérateur nommé.')).toBeInTheDocument();
      const list = screen.getByRole('list', { name: 'Membres de l’équipe' });
      expect(await within(list).findByText('karim')).toBeInTheDocument();
      expect(store.logEntries()[0]).toMatchObject({
        action: 'moderator.appointed',
        reason: 'Très actif sur Reims',
        target: { type: 'user', username: 'karim' },
      });
    });

    it('un membre de l’équipe trouvé par la recherche n’a rien à recevoir', async () => {
      const { container } = setup(SUPER_ADMIN);
      renderInApp(<ModerationPage />, container);
      await openTeamTab();

      fireEvent.click(screen.getByRole('button', { name: 'Nommer quelqu’un' }));
      const sheet = dialog('Nommer quelqu’un');
      fireEvent.change(within(sheet).getByLabelText('Pseudo'), { target: { value: 'ch' } });

      expect(await within(sheet).findByText('Rien à lui donner.')).toBeInTheDocument();
      expect(within(sheet).queryByRole('button', { name: /chef/ })).not.toBeInTheDocument();
    });

    it('promeut un modérateur admin en une fois', async () => {
      const { container, store } = setup(SUPER_ADMIN);
      renderInApp(<ModerationPage />, container);
      await openTeamTab();

      fireEvent.click(screen.getByRole('button', { name: 'Nommer quelqu’un' }));
      const sheet = dialog('Nommer quelqu’un');
      fireEvent.change(within(sheet).getByLabelText('Pseudo'), { target: { value: 'mo' } });
      expect(
        within(sheet).queryByRole('button', { name: 'Nommer modérateur : modo' }),
      ).not.toBeInTheDocument();
      fireEvent.click(await within(sheet).findByRole('button', { name: 'Nommer admin : modo' }));
      expect(within(sheet).getByText(/aujourd’hui modérateur/)).toBeInTheDocument();
      fireEvent.change(within(sheet).getByLabelText(REASON), { target: { value: 'Fiable' } });
      fireEvent.click(within(sheet).getByRole('button', { name: 'Confirmer' }));

      expect(await screen.findByText('Admin nommé.')).toBeInTheDocument();
      expect(store.logEntries()[0]).toMatchObject({
        action: 'admin.appointed',
        details: { previousRole: 'moderator' },
      });
    });

    it('retire un modérateur sans motif ; le super-admin, lui, ne se retire pas d’ici', async () => {
      const { container, store } = setup(SUPER_ADMIN);
      renderInApp(<ModerationPage />, container);
      await openTeamTab();

      fireEvent.click(screen.getByRole('button', { name: 'Gérer patron' }));
      expect(
        within(dialog('patron')).getByText(
          'Un super-admin se nomme et se retire par le workflow GitHub.',
        ),
      ).toBeInTheDocument();
      fireEvent.click(within(dialog('patron')).getByRole('button', { name: 'Fermer' }));

      fireEvent.click(screen.getByRole('button', { name: 'Gérer modo' }));
      const sheet = dialog('modo');
      fireEvent.click(within(sheet).getByRole('button', { name: 'Retirer le rôle de modérateur' }));

      expect(await screen.findByText('Modérateur retiré.')).toBeInTheDocument();
      const list = screen.getByRole('list', { name: 'Membres de l’équipe' });
      await waitFor(() => expect(within(list).queryByText('modo')).not.toBeInTheDocument());
      expect(store.logEntries()[0]).toMatchObject({
        action: 'moderator.removed',
        reason: null,
      });
    });

    it('l’admin qui a « Gérer les modérateurs » ne voit que les modérateurs, sans capacités', async () => {
      const { container } = setup({
        role: 'admin',
        permissions: ['moderators.manage'],
        capabilities: [{ name: 'moderators.manage', expiresAt: null }],
      });
      renderInApp(<ModerationPage />, container);

      const list = await openTeamTab();

      expect(within(list).getAllByRole('listitem')).toHaveLength(1);
      fireEvent.click(within(list).getByRole('button', { name: 'Gérer modo' }));
      const sheet = dialog('modo');
      expect(within(sheet).queryByRole('form', { name: 'Capacités' })).not.toBeInTheDocument();
      expect(
        within(sheet).getByRole('button', { name: 'Retirer le rôle de modérateur' }),
      ).toBeInTheDocument();
      fireEvent.click(within(sheet).getByRole('button', { name: 'Fermer' }));

      fireEvent.click(screen.getByRole('button', { name: 'Nommer quelqu’un' }));
      const appoint = dialog('Nommer quelqu’un');
      fireEvent.change(within(appoint).getByLabelText('Pseudo'), { target: { value: 'kar' } });
      expect(
        await within(appoint).findByRole('button', { name: 'Nommer modérateur : karim' }),
      ).toBeInTheDocument();
      expect(
        within(appoint).queryByRole('button', { name: 'Nommer admin : karim' }),
      ).not.toBeInTheDocument();
    });
  });

  describe('dans la console', () => {
    const openConsoleTeam = async () => {
      fireEvent.click(await screen.findByRole('button', { name: 'Équipe' }));
      return screen.findByRole('grid', { name: 'Membres de l’équipe' });
    };

    const selectChef = async () => {
      const grid = await openConsoleTeam();
      fireEvent.click(within(grid).getByRole('row', { name: /^chef/ }));
      const aside = screen.getByRole('complementary', { name: 'Détail du membre' });
      return within(aside).getByRole('form', { name: 'Capacités' });
    };

    it('montre le tableau de l’équipe et le détail du membre choisi', async () => {
      onWideScreen();
      const { container } = setup(SUPER_ADMIN);
      renderInApp(<ModerationPage />, container);

      const grid = await openConsoleTeam();

      expect(
        within(grid)
          .getAllByRole('columnheader')
          .map((cell) => cell.textContent),
      ).toEqual(['Personne', 'Rôle', 'Capacités', 'Nommé']);
      expect(within(grid).getAllByRole('row')).toHaveLength(4);
      expect(within(grid).getByRole('row', { name: /^chef/ })).toHaveTextContent(
        /^chefAdmin1 sur 4.*, par patron$/,
      );
      expect(screen.getByRole('button', { name: 'Nommer quelqu’un' })).toHaveTextContent('Nommer…');
      expect(screen.getByRole('complementary', { name: 'Détail du membre' })).toHaveTextContent(
        'Un super-admin se nomme et se retire par le workflow GitHub.',
      );
    });

    it('le détail d’un admin : 4 capacités dont 2 à venir, Enregistrer et Retirer le rôle côte à côte', async () => {
      onWideScreen();
      const { container, store } = setup(SUPER_ADMIN);
      renderInApp(<ModerationPage />, container);

      const form = await selectChef();

      expect(within(form).getAllByRole('checkbox')).toHaveLength(4);
      expect(
        within(form).getByRole('checkbox', {
          name: 'Agir sur les parkings sans validation (à venir)',
        }),
      ).toBeDisabled();
      expect(
        within(form).getByRole('checkbox', { name: 'Voir l’e-mail d’un compte (à venir)' }),
      ).toBeDisabled();
      expect(within(form).getByText('sans fin')).toBeInTheDocument();
      const remove = within(form).getByRole('button', { name: 'Retirer le rôle d’admin' });
      expect(remove).toBeEnabled();
      expect(
        within(form).getByText(
          'Retirer le rôle fait perdre toutes les capacités ; les modérateurs qu’il a nommés restent.',
        ),
      ).toBeInTheDocument();

      fireEvent.change(within(form).getByLabelText(REASON), { target: { value: 'Départ' } });
      fireEvent.click(remove);

      expect(await screen.findByText('Admin retiré.')).toBeInTheDocument();
      expect(store.logEntries()[0]).toMatchObject({ action: 'admin.removed', reason: 'Départ' });
      expect(store.teamMembers().some((member) => member.userId === 'u-chef')).toBe(false);
    });

    it('accorde une capacité jusqu’à une date ; le journal le dit', async () => {
      onWideScreen();
      const { container, store } = setup(SUPER_ADMIN);
      renderInApp(<ModerationPage />, container);

      const form = await selectChef();
      const save = within(form).getByRole('button', { name: 'Enregistrer' });
      fireEvent.change(within(form).getByLabelText(REASON), { target: { value: 'Fêtes' } });
      // Rien n'a changé : rien à enregistrer.
      expect(save).toBeDisabled();

      fireEvent.click(within(form).getByRole('checkbox', { name: /Sanctions longues/ }));
      fireEvent.change(within(form).getByLabelText('Fin de « Sanctions longues »'), {
        target: { value: '2026-12-31' },
      });
      fireEvent.click(save);

      expect(await screen.findByText('Capacités enregistrées.')).toBeInTheDocument();
      expect(
        store.teamMembers().find((member) => member.userId === 'u-chef')?.capabilities,
      ).toEqual([
        { name: 'moderators.manage', expiresAt: null },
        { name: 'sanctions.long', expiresAt: endOfDay('2026-12-31') },
      ]);
      expect(store.logEntries()[0]).toMatchObject({
        action: 'capability.granted',
        reason: 'Fêtes',
        details: { capability: 'sanctions.long', expiresAt: endOfDay('2026-12-31') },
      });

      fireEvent.click(screen.getByRole('button', { name: 'Journal' }));
      expect(await screen.findByText(/Sanctions longues · jusqu’au/)).toBeInTheDocument();
    });

    it('un refus en cours de route dit lequel, et le formulaire repart de l’état réel', async () => {
      onWideScreen();
      const { container, store } = setup(SUPER_ADMIN);
      // Le second appel est refusé (ex. un autre super-admin a agi entre-temps).
      vi.spyOn(InMemoryTeamGateway.prototype, 'grantCapability').mockResolvedValueOnce(
        err(new ServerError(503)),
      );
      renderInApp(<ModerationPage />, container);

      const form = await selectChef();
      fireEvent.click(within(form).getByRole('checkbox', { name: /Gérer les modérateurs/ }));
      fireEvent.click(within(form).getByRole('checkbox', { name: /Sanctions longues/ }));
      fireEvent.change(within(form).getByLabelText(REASON), { target: { value: 'Rotation' } });
      fireEvent.click(within(form).getByRole('button', { name: 'Enregistrer' }));

      expect(await within(form).findByRole('alert')).toHaveTextContent(
        /^« Sanctions longues » n’a pas pu être enregistrée : .* 1 changement déjà enregistré\. Le formulaire montre l’état réel\.$/,
      );
      // Le retrait (premier appel) est passé ; le formulaire montre l'état relu.
      await waitFor(() =>
        expect(
          within(form).getByRole('checkbox', { name: /Gérer les modérateurs/ }),
        ).not.toBeChecked(),
      );
      expect(within(form).getByRole('checkbox', { name: /Sanctions longues/ })).not.toBeChecked();
      expect(
        store.teamMembers().find((member) => member.userId === 'u-chef')?.capabilities,
      ).toEqual([]);
    });

    it('une date de fin passée est bloquée par le champ lui-même', async () => {
      onWideScreen();
      const { container, store } = setup(SUPER_ADMIN);
      renderInApp(<ModerationPage />, container);

      const form = await selectChef();
      fireEvent.click(within(form).getByRole('checkbox', { name: /Sanctions longues/ }));
      const end = within(form).getByLabelText('Fin de « Sanctions longues »');
      expect(end).toHaveAttribute('min', '2026-11-21');
      fireEvent.change(end, { target: { value: '2026-11-01' } });
      fireEvent.change(within(form).getByLabelText(REASON), { target: { value: 'Rotation' } });
      fireEvent.click(within(form).getByRole('button', { name: 'Enregistrer' }));

      expect(end).toBeInvalid();
      expect(store.logEntries()).toEqual([]);
    });
  });
});

describe('Les capacités ailleurs dans l’app', () => {
  it('l’admin voit ses capacités et leur fin dans son Profil', async () => {
    const { container } = setup({
      role: 'admin',
      permissions: ['moderators.manage', 'sanctions.long'],
      capabilities: [
        { name: 'moderators.manage', expiresAt: null },
        { name: 'sanctions.long', expiresAt: endOfDay('2026-12-31') },
      ],
    });
    const me = CurrentUser.fromSnapshot({
      id: DEMO_USER.id,
      username: 'Vous',
      email: 'demo@parkfinder.app',
      photoUrl: null,
    });
    renderInApp(<ProfilePage user={me} />, container);

    const section = await screen.findByRole('region', { name: 'Mes capacités' });
    const items = within(section).getAllByRole('listitem');
    expect(items[0]).toHaveTextContent('Gérer les modérateurs sans fin');
    expect(items[1]).toHaveTextContent(/Sanctions longues jusqu’au .*2026/);
  });

  it('avec « Sanctions longues », l’admin peut couper la parole sans fin', async () => {
    const { container } = setup({ role: 'admin', permissions: ['sanctions.long'] });
    renderInApp(
      <SanctionForm
        person={{ id: 'author-karim', username: 'karim', role: 'user' }}
        onDone={() => undefined}
      />,
      container,
    );

    // Le profil (rôle, permissions) arrive après le premier rendu.
    await waitFor(() => expect(screen.getByRole('radio', { name: 'Sans fin' })).toBeEnabled());
    expect(screen.getByRole('radio', { name: '30 jours' })).toBeEnabled();
  });

  it('sans elle, l’admin s’arrête à 30 jours', async () => {
    const { container } = setup({ role: 'admin', permissions: [] });
    renderInApp(
      <SanctionForm
        person={{ id: 'author-karim', username: 'karim', role: 'user' }}
        onDone={() => undefined}
      />,
      container,
    );

    await waitFor(() => expect(screen.getByRole('radio', { name: '30 jours' })).toBeEnabled());
    expect(screen.getByRole('radio', { name: 'Sans fin' })).toBeDisabled();
  });
});
