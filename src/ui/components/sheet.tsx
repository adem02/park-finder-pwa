import { useEffect, useId, type ReactNode } from 'react';
import { useDragDismiss } from '../hooks/use-drag-dismiss';
import { IconButton } from './icon-button';
import { CloseIcon } from './icons';
import styles from './sheet.module.css';

interface SheetProps {
  open: boolean;
  title: string;
  onClose: () => void;
  children: ReactNode;
  /** Actions du bas (Appliquer…) : posées sur le bord, toujours visibles, hors de la zone qui défile. */
  footer?: ReactNode;
}

/**
 * Feuille du bas, construite sur <dialog> : focus piégé, Échap et toucher le fond la ferment ;
 * on la glisse vers le bas par sa poignée ou son en-tête pour la fermer.
 */
export function Sheet({ open, title, onClose, children, footer }: SheetProps) {
  const { ref: dialogRef, handlers: drag } = useDragDismiss<HTMLDialogElement>(onClose);
  const titleId = useId();

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) dialog.close();
  }, [open, dialogRef]);

  return (
    <dialog
      ref={dialogRef}
      className={styles.sheet}
      aria-labelledby={titleId}
      onClose={onClose}
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div className={styles.grabber} data-sheet-grabber {...drag}>
        <span className={styles.handle} aria-hidden="true" />
        <header className={styles.header}>
          <h2 id={titleId} className={styles.title}>
            {title}
          </h2>
          <IconButton label="Fermer" variant="plain" className={styles.close} onClick={onClose}>
            <CloseIcon width={20} height={20} />
          </IconButton>
        </header>
      </div>
      <div className={styles.body} data-sheet-body>
        {children}
      </div>
      {footer && (
        <div className={styles.footer} data-sheet-footer>
          {footer}
        </div>
      )}
    </dialog>
  );
}
