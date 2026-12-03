import { useEffect, useState } from 'react';

const isVisible = () =>
  typeof document === 'undefined' || document.visibilityState !== 'hidden';

/** Vrai quand l'app est à l'écran ; faux en arrière-plan (onglet caché, téléphone verrouillé). */
export function useDocumentVisible(): boolean {
  const [visible, setVisible] = useState(isVisible);

  useEffect(() => {
    const update = () => setVisible(isVisible());
    document.addEventListener('visibilitychange', update);
    return () => document.removeEventListener('visibilitychange', update);
  }, []);

  return visible;
}
