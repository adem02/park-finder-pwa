const LEAVE_MS = 200;

/**
 * Retire l'écran de démarrage de index.html (docs/specs/2026-12-05-demarrage-design.md) : un fondu,
 * puis il quitte la page. Sans effet s'il est déjà parti ou en train de partir.
 */
export function hideSplash(): void {
  const splash = document.getElementById('splash');
  if (!splash || splash.classList.contains('splash--leaving')) return;
  // Son style colore aussi <html> : à retirer avec lui, sinon ce fond bleu apparaîtrait sous les
  // pages plus hautes que l'écran (le fond de <html> l'emporte sur celui de <body>).
  const remove = () => {
    splash.remove();
    document.getElementById('splash-style')?.remove();
  };
  if (globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches) {
    remove();
    return;
  }
  splash.classList.add('splash--leaving');
  setTimeout(remove, LEAVE_MS);
}
