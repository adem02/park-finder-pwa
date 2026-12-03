import { useState } from 'react';
import type { CurrentUser } from '@domain/user/current-user';
import { Button } from '../../components/button';
import { Sheet } from '../../components/sheet';
import { Switch } from '../../components/switch';
import { TextField } from '../../components/text-field';
import { fieldErrors, formError } from '../auth/messages';
import { useEditProfile } from './use-edit-profile';
import styles from './profile.module.css';

/**
 * Modifier son profil (decisions.md, 2026-12-02) : le pseudo, et ne plus afficher la photo Google,
 * pour qu'une personne connectée avec Google puisse rester anonyme.
 */
export function EditProfile({ user }: { user: CurrentUser }) {
  const [open, setOpen] = useState(false);

  return (
    <>
      <Button variant="secondary" size="sm" onClick={() => setOpen(true)}>
        Modifier
      </Button>
      <Sheet open={open} title="Modifier le profil" onClose={() => setOpen(false)}>
        {open && <EditProfileForm user={user} onDone={() => setOpen(false)} />}
      </Sheet>
    </>
  );
}

function EditProfileForm({ user, onDone }: { user: CurrentUser; onDone: () => void }) {
  const [username, setUsername] = useState(user.username);
  const [removePhoto, setRemovePhoto] = useState(false);
  const edit = useEditProfile();
  const changed = username.trim() !== user.username || removePhoto;
  const errors = fieldErrors(edit.error);

  return (
    <form
      className={styles.editForm}
      onSubmit={(event) => {
        event.preventDefault();
        edit.mutate(
          {
            ...(username.trim() !== user.username && { username }),
            ...(removePhoto && { removePhoto: true }),
          },
          { onSuccess: onDone },
        );
      }}
    >
      <TextField
        label="Nom d’utilisateur"
        autoComplete="username"
        autoCapitalize="none"
        value={username}
        onChange={(event) => setUsername(event.target.value)}
        error={errors.username ?? null}
        hint="Visible des autres : sur vos commentaires et au classement."
      />
      {user.photoUrl && (
        <Switch
          label="Ne plus afficher ma photo"
          hint="La photo de votre compte Google est effacée ; votre initiale la remplace."
          checked={removePhoto}
          onChange={setRemovePhoto}
        />
      )}
      {formError(edit.error) && (
        <p className={styles.error} role="alert">
          {formError(edit.error)}
        </p>
      )}
      <Button type="submit" block loading={edit.isPending} disabled={!changed}>
        Enregistrer
      </Button>
    </form>
  );
}
