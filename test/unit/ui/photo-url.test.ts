import { describe, expect, it } from 'vitest';
import { photoUrl } from '@ui/format/photo-url';

const STORED = 'https://res.cloudinary.com/placegratos/image/upload/v1733000000/parkings/abc.jpg';

describe('photoUrl : la bonne taille selon l’écran', () => {
  it('demande à Cloudinary une vignette de 144 px (format et qualité choisis pour le navigateur)', () => {
    expect(photoUrl(STORED, 'thumbnail')).toBe(
      'https://res.cloudinary.com/placegratos/image/upload/c_fill,w_144,h_144,f_auto,q_auto/v1733000000/parkings/abc.jpg',
    );
  });

  it('demande 800 px au plus pour le carrousel', () => {
    expect(photoUrl(STORED, 'large')).toBe(
      'https://res.cloudinary.com/placegratos/image/upload/c_limit,w_800,f_auto,q_auto/v1733000000/parkings/abc.jpg',
    );
  });

  it.each([
    'https://picsum.photos/seed/placegratos-1/800/600',
    'blob:http://localhost:5190/1234',
    'https://example.com/res.cloudinary.com/image/upload/x.jpg',
  ])('laisse telle quelle une adresse qui n’est pas Cloudinary : %s', (url) => {
    expect(photoUrl(url, 'thumbnail')).toBe(url);
  });
});
