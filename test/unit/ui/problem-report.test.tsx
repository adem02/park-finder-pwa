// @vitest-environment jsdom
import { cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { DEMO_USER } from '@infrastructure/in-memory/in-memory-parking.store';
import { ParkingCommentsPage } from '@ui/features/parking/parking-comments-page';
import { ParkingDetailsPage } from '@ui/features/parking/parking-details-page';
import { aComment, aRecord } from '../../support/parking.builder';
import { createTestContainer, renderInApp } from '../../support/render-in-app';

afterEach(cleanup);

/** Le parking d'un autre (camille_r), vu par l'utilisateur connecté (DEMO_USER). */
const renderDetails = (record = aRecord({ id: 'p1' })) => {
  const { container, problemReports } = createTestContainer([record]);
  renderInApp(<ParkingDetailsPage parkingId={record.id} />, container);
  return { problemReports };
};

const openSheet = () => screen.getByRole('dialog', { name: 'Signaler un problème' });

describe('Signaler un problème (vrais use cases, store en mémoire)', () => {
  describe('sur un parking', () => {
    it('transmet le motif choisi et remercie, sans rien changer d’autre à l’écran', async () => {
      const { problemReports } = renderDetails();

      fireEvent.click(await screen.findByRole('button', { name: 'Signaler un problème' }));
      const sheet = openSheet();
      expect(within(sheet).getByText('Quel est le problème avec ce parking ?')).toBeInTheDocument();
      const send = within(sheet).getByRole('button', { name: 'Envoyer' });
      expect(send).toBeDisabled();

      fireEvent.click(within(sheet).getByRole('radio', { name: 'Devenu payant' }));
      fireEvent.click(send);

      expect(await screen.findByText('Merci, c’est transmis.')).toBeInTheDocument();
      expect(problemReports.filed).toEqual(['parking:p1']);
    });

    it('ne propose que les motifs d’un parking', async () => {
      renderDetails();

      fireEvent.click(await screen.findByRole('button', { name: 'Signaler un problème' }));

      const reasons = within(openSheet())
        .getAllByRole('radio')
        .map((radio) => radio.closest('label')?.textContent);
      expect(reasons).toEqual([
        'Devenu payant',
        'Accès privé ou réservé',
        'N’existe pas ou introuvable',
        'Informations fausses (places, position)',
        'Dangereux',
        'Autre',
      ]);
    });

    it('exige une précision pour « Autre » avant d’envoyer', async () => {
      const { problemReports } = renderDetails();

      fireEvent.click(await screen.findByRole('button', { name: 'Signaler un problème' }));
      const sheet = openSheet();
      fireEvent.click(within(sheet).getByRole('radio', { name: 'Autre' }));
      const send = within(sheet).getByRole('button', { name: 'Envoyer' });
      expect(send).toBeDisabled();

      fireEvent.change(within(sheet).getByLabelText('Précisez le problème'), {
        target: { value: 'Une barrière a été posée à l’entrée.' },
      });
      fireEvent.click(send);

      expect(await screen.findByText('Merci, c’est transmis.')).toBeInTheDocument();
      expect(problemReports.filed).toEqual(['parking:p1']);
    });

    it('dit franchement que c’était déjà signalé la seconde fois', async () => {
      renderDetails();

      for (let attempt = 0; attempt < 2; attempt += 1) {
        fireEvent.click(await screen.findByRole('button', { name: 'Signaler un problème' }));
        const sheet = openSheet();
        fireEvent.click(within(sheet).getByRole('radio', { name: 'Dangereux' }));
        fireEvent.click(within(sheet).getByRole('button', { name: 'Envoyer' }));
        await waitFor(() => expect(within(sheet).queryByRole('radio')).toBeNull());
      }

      expect(
        await screen.findByText('Vous l’avez déjà signalé, l’équipe va regarder.'),
      ).toBeInTheDocument();
    });

    it('ne propose pas de signaler son propre parking', async () => {
      renderDetails(aRecord({ id: 'p1', addedBy: DEMO_USER }));

      expect(
        await screen.findByRole('button', { name: 'Supprimer ce parking' }),
      ).toBeInTheDocument();
      expect(screen.queryByRole('button', { name: 'Signaler un problème' })).toBeNull();
    });
  });

  describe('sur un commentaire', () => {
    it('met un drapeau sur le commentaire d’autrui, pas sur le sien, et transmet', async () => {
      const { problemReports } = renderDetails(
        aRecord({
          id: 'p1',
          comments: [
            aComment({ id: 'c-other', content: 'Garez-vous ici.' }),
            aComment({ id: 'c-mine', content: 'Mon avis.', author: DEMO_USER }),
          ],
        }),
      );

      const flag = await screen.findByRole('button', {
        name: 'Signaler un problème avec le commentaire de camille_r',
      });
      expect(screen.queryByRole('button', { name: /commentaire de Vous/ })).toBeNull();

      fireEvent.click(flag);
      const sheet = openSheet();
      expect(
        within(sheet).getByText('Quel est le problème avec ce commentaire ?'),
      ).toBeInTheDocument();
      fireEvent.click(within(sheet).getByRole('radio', { name: 'Publicité ou hors sujet' }));
      fireEvent.click(within(sheet).getByRole('button', { name: 'Envoyer' }));

      expect(await screen.findByText('Merci, c’est transmis.')).toBeInTheDocument();
      expect(problemReports.filed).toEqual(['comment:p1:c-other']);
    });

    it('propose aussi le drapeau sur la page de tous les commentaires', async () => {
      const { container, problemReports } = createTestContainer([
        aRecord({ id: 'p1', comments: [aComment({ id: 'c-other' })] }),
      ]);
      renderInApp(<ParkingCommentsPage parkingId="p1" />, container);

      fireEvent.click(
        await screen.findByRole('button', {
          name: 'Signaler un problème avec le commentaire de camille_r',
        }),
      );
      const sheet = openSheet();
      fireEvent.click(within(sheet).getByRole('radio', { name: 'Propos ou image déplacés' }));
      fireEvent.click(within(sheet).getByRole('button', { name: 'Envoyer' }));

      expect(await screen.findByText('Merci, c’est transmis.')).toBeInTheDocument();
      expect(problemReports.filed).toEqual(['comment:p1:c-other']);
    });
  });

  describe('sur une photo', () => {
    it('met un drapeau sur la photo d’autrui ; la sienne garde « Retirer ma photo »', async () => {
      const { problemReports } = renderDetails(
        aRecord({
          id: 'p1',
          photos: ['https://cdn/a.jpg', 'https://cdn/mine.jpg'],
          myPhotos: ['https://cdn/mine.jpg'],
        }),
      );

      const flag = await screen.findByRole('button', {
        name: 'Signaler un problème avec la photo 1',
      });
      expect(
        screen.queryByRole('button', { name: 'Signaler un problème avec la photo 2' }),
      ).toBeNull();
      expect(screen.getByRole('button', { name: 'Retirer ma photo' })).toBeInTheDocument();

      fireEvent.click(flag);
      const sheet = openSheet();
      fireEvent.click(
        within(sheet).getByRole('radio', { name: 'Données personnelles (plaque, visage, nom)' }),
      );
      fireEvent.click(within(sheet).getByRole('button', { name: 'Envoyer' }));

      expect(await screen.findByText('Merci, c’est transmis.')).toBeInTheDocument();
      expect(problemReports.filed).toEqual(['photo:p1:https://cdn/a.jpg']);
    });
  });
});
