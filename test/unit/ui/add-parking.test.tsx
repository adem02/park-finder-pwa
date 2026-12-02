// @vitest-environment jsdom
import { cleanup, fireEvent, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { AddParkingSuccess } from '@ui/features/add-parking/add-parking-success';
import { DetailsStep } from '@ui/features/add-parking/details-step';
import { FreeConditionsFields } from '@ui/features/add-parking/free-conditions-fields';
import { TOTALLY_FREE, type FreeConditions } from '@domain/parking/free-conditions';
import { useState } from 'react';
import { PhotosStep } from '@ui/features/add-parking/photos-step';
import { usePhotoDraft } from '@ui/features/add-parking/use-add-parking';
import { createTestContainer, renderInApp } from '../../support/render-in-app';

afterEach(cleanup);

function PhotosHarness() {
  const draft = usePhotoDraft();
  return <PhotosStep draft={draft} />;
}

const file = (name: string) => new File(['image'], name, { type: 'image/jpeg' });

/** Le routeur de test rend l'écran de façon asynchrone : on attend le champ avant de l'utiliser. */
const choose = async (...files: File[]) =>
  fireEvent.change(await screen.findByLabelText('Choisir des photos'), { target: { files } });

describe('Étape photos', () => {
  it('affiche les photos préparées et permet d’en retirer une', async () => {
    const { container } = createTestContainer([]);
    renderInApp(<PhotosHarness />, container);

    await choose(file('entree.jpg'), file('places.jpg'));

    const list = screen.getByRole('list', { name: 'Photos ajoutées' });
    expect(await within(list).findByRole('img', { name: 'Photo 2' })).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Retirer la photo 1' }));

    expect(within(list).getAllByRole('img')).toHaveLength(1);
  });

  it('limite à 3 photos et le dit', async () => {
    const { container } = createTestContainer([]);
    renderInApp(<PhotosHarness />, container);

    await choose(file('1.jpg'), file('2.jpg'), file('3.jpg'), file('4.jpg'));

    expect(await screen.findByText('3 photos maximum : 1 non ajoutée.')).toBeInTheDocument();
    expect(screen.queryByLabelText('Choisir des photos')).not.toBeInTheDocument();
  });

  it('signale une image illisible sans bloquer les autres', async () => {
    const { container } = createTestContainer([]);
    renderInApp(<PhotosHarness />, container);

    await choose(file('notes.txt'), file('entree.jpg'));

    expect(await screen.findByText(/Format non pris en charge/)).toBeInTheDocument();
    expect(await screen.findByRole('img', { name: 'Photo 2' })).toBeInTheDocument();
  });
});

describe('Succès de l’ajout', () => {
  it('annonce les points gagnés et mène au parking créé', async () => {
    const { container } = createTestContainer([]);
    renderInApp(<AddParkingSuccess parkingId="p-new" />, container);

    expect(await screen.findByRole('heading', { name: 'Parking ajouté !' })).toBeInTheDocument();
    expect(screen.getByText('+20 points')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Voir le parking' })).toHaveAttribute(
      'href',
      '/parking/p-new',
    );
  });
});

describe('Étape informations', () => {
  it.each([
    ['parking', 'Nom du parking', 'Nombre total de places'],
    ['street', 'Nom de la rue', 'Nombre de places'],
  ] as const)('pour « %s », les libellés suivent le type', async (kind, nameLabel, spotsLabel) => {
    const { container } = createTestContainer([]);
    renderInApp(
      <DetailsStep
        kind={kind}
        name=""
        totalSpots={6}
        nameError={null}
        spotsError={null}
        freeConditions={TOTALLY_FREE}
        conditionsError={null}
        onFreeConditionsChange={() => undefined}
        onNameChange={() => undefined}
        onTotalSpotsChange={() => undefined}
      />,
      container,
    );

    expect(await screen.findByLabelText(nameLabel)).toBeInTheDocument();
    expect(screen.getByText(spotsLabel)).toBeInTheDocument();
  });
});

/** La saisie des conditions, avec son état (comme dans l'assistant). */
function ConditionsHarness({ onChange }: { onChange: (value: FreeConditions) => void }) {
  const [value, setValue] = useState<FreeConditions>(TOTALLY_FREE);
  return (
    <FreeConditionsFields
      value={value}
      error={null}
      onChange={(next) => {
        setValue(next);
        onChange(next);
      }}
    />
  );
}

describe('Gratuité partielle', () => {
  it('ne montre aucune condition tant que le lieu est totalement gratuit', async () => {
    const { container } = createTestContainer([]);
    renderInApp(<ConditionsHarness onChange={() => undefined} />, container);

    expect(await screen.findByRole('radio', { name: 'Totalement gratuit' })).toBeChecked();
    expect(screen.queryByText('Créneaux gratuits')).not.toBeInTheDocument();
  });

  it('combine un créneau, des minutes gratuites et une durée max avec disque', async () => {
    let last: FreeConditions = TOTALLY_FREE;
    const { container } = createTestContainer([]);
    renderInApp(<ConditionsHarness onChange={(value) => (last = value)} />, container);

    fireEvent.click(await screen.findByRole('radio', { name: 'Partiellement gratuit' }));
    fireEvent.click(screen.getByRole('button', { name: '+ Ajouter un créneau' }));
    const window = screen.getByRole('group', { name: 'Créneau 1' });
    // Par défaut lun-sam 12 h-14 h : on ajoute le dimanche, on finit à 14 h 30.
    fireEvent.click(within(window).getByRole('button', { name: 'dimanche' }));
    fireEvent.change(within(window).getByLabelText('à'), { target: { value: '14:30' } });
    fireEvent.click(screen.getByRole('switch', { name: /Premières minutes gratuites/ }));
    fireEvent.click(screen.getByRole('switch', { name: /Durée maximale/ }));
    fireEvent.click(screen.getByRole('switch', { name: /Disque exigé/ }));

    expect(last).toEqual({
      pricing: 'partial',
      freeFirstMinutes: 30,
      maxStayMinutes: 120,
      discRequired: true,
      freeWindows: [
        { days: ['mo', 'tu', 'we', 'th', 'fr', 'sa', 'su'], from: '12:00', to: '14:30' },
      ],
    });
  });

  it('limite à 3 créneaux, et revenir à « totalement gratuit » efface tout', async () => {
    let last: FreeConditions = TOTALLY_FREE;
    const { container } = createTestContainer([]);
    renderInApp(<ConditionsHarness onChange={(value) => (last = value)} />, container);

    fireEvent.click(await screen.findByRole('radio', { name: 'Partiellement gratuit' }));
    for (let i = 0; i < 3; i += 1) {
      fireEvent.click(screen.getByRole('button', { name: '+ Ajouter un créneau' }));
    }
    expect(screen.queryByRole('button', { name: '+ Ajouter un créneau' })).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('radio', { name: 'Totalement gratuit' }));
    expect(last).toEqual(TOTALLY_FREE);
  });
});
