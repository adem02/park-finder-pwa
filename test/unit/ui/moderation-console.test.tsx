// @vitest-environment jsdom
import { cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { ModerationLogEntry } from '@domain/moderation/log';
import type { TeamRole } from '@domain/moderation/moderation';
import type { PendingReportView } from '@domain/moderation/team';
import type { DemoParkingRecord } from '@infrastructure/in-memory/in-memory-parking.store';
import { ModerationPage } from '@ui/features/moderation/moderation-page';
import { NOW, aComment, aRecord, anAuthor } from '../../support/parking.builder';
import { createTestContainer, renderInApp } from '../../support/render-in-app';

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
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

const troll = anAuthor('troll');
const voisin = anAuthor('voisin');
const hoursAgo = (hours: number) => new Date(NOW.getTime() - hours * 3_600_000).toISOString();

const report = (id: string, hours: number): PendingReportView => ({
  id,
  reason: 'spam',
  details: null,
  reportedAt: hoursAgo(hours),
  reporter: { id: 'author-marie', username: 'marie', isSystem: false },
});

/** Deux commentaires signalés : celui de troll (le plus ancien), puis celui de voisin. */
const twoReported = (): DemoParkingRecord =>
  aRecord({
    id: 'p1',
    name: 'Parking Erlon',
    comments: [
      aComment({ id: 'c1', author: troll, content: 'Achetez ici' }),
      aComment({ id: 'c2', author: voisin, content: 'Hors sujet total' }),
    ],
    pendingReports: {
      'comment:c1': [report('r1', 5), report('r2', 4)],
      'comment:c2': [report('r3', 2)],
    },
  });

const setup = (role: TeamRole, records: readonly DemoParkingRecord[] = [twoReported()]) => {
  const test = createTestContainer(records);
  test.store.setTeamAccess({ role, permissions: [] });
  return test;
};

const entry = (overrides: Partial<ModerationLogEntry> & Pick<ModerationLogEntry, 'id'>) =>
  ({
    action: 'comment.hidden',
    actor: { id: 'author-modo', username: 'modo', role: 'moderator' },
    target: {
      type: 'comment',
      id: 'c9',
      username: null,
      parkingId: 'p1',
      parkingName: 'Parking Erlon',
    },
    reason: null,
    details: {},
    createdAt: hoursAgo(10),
    ...overrides,
  }) satisfies ModerationLogEntry;

/** Un journal déjà rempli : un masquage par modo, une parole coupée à troll par chef. */
const seedLog = (store: ReturnType<typeof setup>['store']) => {
  store.appendLog(entry({ id: 'log-1', details: { reasonCode: 'spam', closedReports: '1' } }));
  store.appendLog(
    entry({
      id: 'log-2',
      action: 'user.muted',
      actor: { id: 'author-chef', username: 'chef', role: 'admin' },
      target: { type: 'user', id: troll.id, username: 'troll', parkingId: null, parkingName: null },
      reason: 'Publicités répétées',
      details: { endsAt: 'none' },
      createdAt: hoursAgo(5),
    }),
  );
  store.appendLog(
    entry({
      id: 'log-3',
      action: 'super_admin.granted',
      actor: { id: 'github:ahmed', username: null, role: 'workflow' },
      target: {
        type: 'user',
        id: 'author-chef',
        username: 'chef',
        parkingId: null,
        parkingName: null,
      },
      createdAt: hoursAgo(1),
    }),
  );
};

describe('Le journal et la console de modération', () => {
  describe('sur téléphone', () => {
    it('inscrit au journal ce que l’on vient de faire, avec le motif et les signalements clos', async () => {
      const { container } = setup('admin');
      renderInApp(<ModerationPage />, container);

      const card = (await screen.findByText('Achetez ici')).closest('li') as HTMLElement;
      fireEvent.click(within(card).getByRole('button', { name: 'Masquer' }));
      const form = screen.getByRole('dialog', { name: 'Masquer' });
      fireEvent.click(within(form).getByRole('radio', { name: 'Publicité ou hors sujet' }));
      fireEvent.click(within(form).getByRole('button', { name: 'Masquer' }));
      await screen.findByText('Commentaire masqué.');

      fireEvent.click(screen.getByRole('tab', { name: 'Journal' }));

      const logEntry = (await screen.findByRole('list', { name: 'Journal' })).querySelector(
        'li',
      ) as HTMLElement;
      expect(logEntry).toHaveTextContent('Commentaire masqué');
      expect(logEntry).toHaveTextContent('Par Vous (admin) · sur commentaire · Parking Erlon');
      expect(logEntry).toHaveTextContent('Publicité ou hors sujet · 2 signalements clos');
      // Le journal ne montre jamais le texte du contenu.
      expect(logEntry).not.toHaveTextContent('Achetez ici');
    });

    it('montre le workflow GitHub et la durée d’une parole coupée', async () => {
      const { container, store } = setup('admin');
      seedLog(store);
      renderInApp(<ModerationPage />, container);

      fireEvent.click(await screen.findByRole('tab', { name: 'Journal' }));

      const items = within(await screen.findByRole('list', { name: 'Journal' })).getAllByRole(
        'listitem',
      );
      expect(items.map((item) => item.querySelector('strong')?.textContent)).toEqual([
        'Super-admin nommé',
        'Parole coupée',
        'Commentaire masqué',
      ]);
      expect(items[0]).toHaveTextContent('Par ahmed (GitHub) (workflow) · sur chef');
      expect(items[1]).toHaveTextContent('« Publicités répétées » · sans fin');
    });

    it('filtre par action, et par personne d’un clic sur son nom', async () => {
      const { container, store } = setup('admin');
      seedLog(store);
      renderInApp(<ModerationPage />, container);
      fireEvent.click(await screen.findByRole('tab', { name: 'Journal' }));
      const entries = async () =>
        within(await screen.findByRole('list', { name: 'Journal' }))
          .getAllByRole('listitem')
          .map((item) => item.querySelector('strong')?.textContent);

      fireEvent.change(screen.getByLabelText('Action'), { target: { value: 'user.muted' } });
      await waitFor(async () => expect(await entries()).toEqual(['Parole coupée']));

      fireEvent.change(screen.getByLabelText('Action'), { target: { value: '' } });
      fireEvent.click(
        (
          await screen.findAllByRole('button', { name: 'Voir les entrées de chef' })
        )[0] as HTMLElement,
      );

      expect(await screen.findByText('Entrées de chef')).toBeInTheDocument();
      // chef a agi (parole coupée) et a été visé (nommé super-admin).
      await waitFor(async () =>
        expect(await entries()).toEqual(['Super-admin nommé', 'Parole coupée']),
      );

      fireEvent.click(screen.getByRole('button', { name: 'Retirer le filtre sur la personne' }));
      await waitFor(async () => expect(await entries()).toHaveLength(3));
    });
  });

  describe('sur grand écran', () => {
    it('ouvre la console : barre latérale avec le compteur, file en tableau et détail', async () => {
      onWideScreen();
      const { container } = setup('admin');
      renderInApp(<ModerationPage />, container);

      const nav = await screen.findByRole('navigation', { name: 'Console de modération' });
      expect(
        await within(nav).findByRole('button', { name: 'Signalements 3 en attente' }),
      ).toBeInTheDocument();
      expect(screen.queryByRole('tablist')).toBeNull();

      const grid = await screen.findByRole('grid', { name: 'Signalements en attente' });
      const rows = within(grid).getAllByRole('row').slice(1);
      expect(rows).toHaveLength(2);
      expect(rows[0]).toHaveAttribute('aria-selected', 'true');
      const detail = screen.getByRole('complementary', { name: 'Détail du signalement' });
      expect(detail).toHaveTextContent('Achetez ici');
      expect(detail).toHaveTextContent('Par troll (utilisateur)');
    });

    it('change de ligne aux flèches, et passe à la suivante une fois la première classée', async () => {
      onWideScreen();
      const { container } = setup('admin');
      renderInApp(<ModerationPage />, container);

      const grid = await screen.findByRole('grid', { name: 'Signalements en attente' });
      const [first, second] = within(grid).getAllByRole('row').slice(1);
      fireEvent.keyDown(first as HTMLElement, { key: 'ArrowDown' });

      expect(second).toHaveAttribute('aria-selected', 'true');
      expect(second).toHaveFocus();
      const detail = screen.getByRole('complementary', { name: 'Détail du signalement' });
      expect(detail).toHaveTextContent('Hors sujet total');

      fireEvent.keyDown(second as HTMLElement, { key: 'ArrowUp' });
      expect(first).toHaveAttribute('aria-selected', 'true');

      fireEvent.click(within(detail).getByRole('button', { name: 'Classer' }));

      await screen.findByText('Signalements classés sans suite.');
      await waitFor(() =>
        expect(
          screen.getByRole('complementary', { name: 'Détail du signalement' }),
        ).toHaveTextContent('Hors sujet total'),
      );
    });

    it('montre le journal en tableau et les sanctions en cours', async () => {
      onWideScreen();
      const { container, store } = setup('admin');
      seedLog(store);
      renderInApp(<ModerationPage />, container);
      const nav = await screen.findByRole('navigation', { name: 'Console de modération' });

      fireEvent.click(within(nav).getByRole('button', { name: 'Journal' }));
      const table = await screen.findByRole('table', { name: 'Journal' });
      expect(within(table).getAllByRole('row')).toHaveLength(4);
      expect(within(nav).getByRole('button', { name: 'Journal' })).toHaveAttribute(
        'aria-current',
        'page',
      );

      fireEvent.click(within(nav).getByRole('button', { name: 'Sanctions en cours' }));
      expect(await screen.findByText('Aucune parole coupée en ce moment.')).toBeInTheDocument();
    });

    it('reste fermée à un modérateur, même sur grand écran', async () => {
      onWideScreen();
      const { container } = setup('moderator');
      renderInApp(<ModerationPage />, container);

      expect(
        await screen.findByText('Cette vue est réservée aux administrateurs.'),
      ).toBeInTheDocument();
      expect(screen.queryByRole('navigation', { name: 'Console de modération' })).toBeNull();
    });
  });
});
