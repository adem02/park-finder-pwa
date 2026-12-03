import { useId, useState } from 'react';
import {
  PROBLEM_DETAILS_MAX_LENGTH,
  ProblemReport,
  type ProblemReason,
  type ProblemReportTarget,
} from '@domain/report/problem-report';
import { Button } from '../../components/button';
import { ChoiceChips } from '../../components/choice-chips';
import { Sheet } from '../../components/sheet';
import { PROBLEM_QUESTION, PROBLEM_REASON_LABELS } from './problem-report-labels';
import { problemReportErrorMessage, useReportProblem } from './use-report-problem';
import styles from './problem-report.module.css';

interface ProblemReportSheetProps {
  /** Ce qu'on signale ; null : feuille fermée. */
  target: ProblemReportTarget | null;
  onClose: () => void;
}

/** « Signaler un problème » : un motif selon le contenu, une précision (obligatoire pour « Autre »). */
export function ProblemReportSheet({ target, onClose }: ProblemReportSheetProps) {
  return (
    <Sheet open={target !== null} title="Signaler un problème" onClose={onClose}>
      {target && <ProblemReportForm target={target} onDone={onClose} />}
    </Sheet>
  );
}

function ProblemReportForm({
  target,
  onDone,
}: {
  target: ProblemReportTarget;
  onDone: () => void;
}) {
  const [reason, setReason] = useState<ProblemReason | null>(null);
  const [details, setDetails] = useState('');
  const report = useReportProblem();
  const detailsId = useId();

  const length = details.trim().length;
  const isOver = length > PROBLEM_DETAILS_MAX_LENGTH;
  const detailsRequired = reason === 'other';
  const canSubmit = reason !== null && !isOver && (!detailsRequired || length > 0);
  const options = ProblemReport.reasonsFor(target.kind).map((value) => ({
    value,
    label: PROBLEM_REASON_LABELS[value],
  }));

  return (
    <form
      className={styles.form}
      onSubmit={(event) => {
        event.preventDefault();
        if (reason === null) return;
        report.mutate({ target, reason, details }, { onSuccess: onDone });
      }}
    >
      <ChoiceChips
        legend={PROBLEM_QUESTION[target.kind]}
        options={options}
        value={reason}
        onChange={setReason}
      />

      <label htmlFor={detailsId} className={styles.label}>
        {detailsRequired ? 'Précisez le problème' : 'Précision (facultatif)'}
      </label>
      <textarea
        id={detailsId}
        className={styles.textarea}
        value={details}
        rows={3}
        required={detailsRequired}
        onChange={(event) => setDetails(event.target.value)}
      />
      <p
        className={[styles.counter, isOver ? styles.counterOver : ''].join(' ')}
        aria-live="polite"
      >
        {length} / {PROBLEM_DETAILS_MAX_LENGTH}
      </p>

      {report.isError && (
        <p className={styles.error} role="alert">
          {problemReportErrorMessage(report.error)}
        </p>
      )}

      <Button type="submit" block loading={report.isPending} disabled={!canSubmit}>
        Envoyer
      </Button>
      <p className={styles.hint}>L’auteur ne saura pas qui l’a signalé.</p>
    </form>
  );
}
