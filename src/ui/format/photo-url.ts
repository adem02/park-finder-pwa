/**
 * La bonne taille de photo pour l'écran (audit Slow 4G, lot 1) : les photos sont stockées en
 * 1 200 px, la liste les affiche en 72 px. Cloudinary sait servir une variante à la volée
 * (format et qualité choisis pour le navigateur) ; les autres adresses (démo, aperçus locaux)
 * sont rendues telles quelles.
 */
const CLOUDINARY_UPLOAD = /^(https:\/\/res\.cloudinary\.com\/[^/]+\/image\/upload\/)(.+)$/;

const VARIANTS = {
  /** Vignette de la liste : 72 px, en double pour les écrans haute densité. */
  thumbnail: 'c_fill,w_144,h_144,f_auto,q_auto',
  /** Carrousel de la fiche : assez pour la largeur d'un téléphone en haute densité. */
  large: 'c_limit,w_800,f_auto,q_auto',
} as const;

export type PhotoVariant = keyof typeof VARIANTS;

export function photoUrl(url: string, variant: PhotoVariant): string {
  const match = CLOUDINARY_UPLOAD.exec(url);
  return match ? `${match[1]}${VARIANTS[variant]}/${match[2]}` : url;
}
