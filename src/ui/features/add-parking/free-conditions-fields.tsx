import { useId } from 'react';
import {
  FREE_FIRST_MINUTES,
  FREE_WINDOWS_MAX,
  MAX_STAY_MINUTES,
  TOTALLY_FREE,
  WEEK_DAYS,
  type FreeConditions,
  type FreeWindow,
  type WeekDay,
} from '@domain/parking/free-conditions';
import { Button } from '../../components/button';
import { ChoiceChips } from '../../components/choice-chips';
import { Stepper } from '../../components/stepper';
import { Switch } from '../../components/switch';
import styles from './add-parking.module.css';

const DAYS: Record<WeekDay, { short: string; long: string }> = {
  mo: { short: 'L', long: 'lundi' },
  tu: { short: 'M', long: 'mardi' },
  we: { short: 'M', long: 'mercredi' },
  th: { short: 'J', long: 'jeudi' },
  fr: { short: 'V', long: 'vendredi' },
  sa: { short: 'S', long: 'samedi' },
  su: { short: 'D', long: 'dimanche' },
};

/** Un nouveau créneau : le midi en semaine, le cas le plus courant (stationnement en rue). */
const NEW_WINDOW: FreeWindow = {
  days: ['mo', 'tu', 'we', 'th', 'fr', 'sa'],
  from: '12:00',
  to: '14:00',
};

const PRICING_OPTIONS = [
  { value: 'free', label: 'Totalement gratuit' },
  { value: 'partial', label: 'Partiellement gratuit' },
] as const;

interface FreeConditionsFieldsProps {
  value: FreeConditions;
  error: string | null;
  onChange: (value: FreeConditions) => void;
}

/**
 * Gratuité (decisions.md, 2026-12-02) : totalement gratuit, ou partiellement gratuit avec des
 * conditions structurées et combinables (créneaux, premières minutes, durée max avec disque).
 */
export function FreeConditionsFields({ value, error, onChange }: FreeConditionsFieldsProps) {
  const patch = (changes: Partial<FreeConditions>) => onChange({ ...value, ...changes });
  const setWindow = (index: number, window: FreeWindow) =>
    patch({ freeWindows: value.freeWindows.map((item, i) => (i === index ? window : item)) });

  return (
    <div className={styles.freeConditions}>
      <ChoiceChips
        legend="Gratuité"
        options={PRICING_OPTIONS}
        value={value.pricing}
        onChange={(pricing) =>
          onChange(pricing === 'free' ? TOTALLY_FREE : { ...value, pricing: 'partial' })
        }
      />

      {value.pricing === 'partial' && (
        <>
          <fieldset className={styles.conditionGroup}>
            <legend className={styles.conditionTitle}>Créneaux gratuits</legend>
            {value.freeWindows.map((window, index) => (
              <WindowEditor
                key={index}
                index={index}
                window={window}
                onChange={(next) => setWindow(index, next)}
                onRemove={() =>
                  patch({ freeWindows: value.freeWindows.filter((_, i) => i !== index) })
                }
              />
            ))}
            {value.freeWindows.length < FREE_WINDOWS_MAX && (
              <Button
                variant="secondary"
                onClick={() => patch({ freeWindows: [...value.freeWindows, NEW_WINDOW] })}
              >
                + Ajouter un créneau
              </Button>
            )}
          </fieldset>

          <div className={styles.conditionGroup}>
            <Switch
              label="Premières minutes gratuites"
              hint="Puis payant, ex. 30 min dans un parking à barrières"
              checked={value.freeFirstMinutes !== null}
              onChange={(on) => patch({ freeFirstMinutes: on ? 30 : null })}
            />
            {value.freeFirstMinutes !== null && (
              <Stepper
                label="Minutes gratuites"
                value={value.freeFirstMinutes}
                min={FREE_FIRST_MINUTES.min}
                max={FREE_FIRST_MINUTES.max}
                step={5}
                decrementLabel="5 minutes de moins"
                incrementLabel="5 minutes de plus"
                onChange={(minutes) => patch({ freeFirstMinutes: minutes })}
              />
            )}
          </div>

          <div className={styles.conditionGroup}>
            <Switch
              label="Durée maximale"
              hint="Gratuit mais limité, ex. 2 h en zone bleue"
              checked={value.maxStayMinutes !== null}
              onChange={(on) =>
                patch({ maxStayMinutes: on ? 120 : null, discRequired: on && value.discRequired })
              }
            />
            {value.maxStayMinutes !== null && (
              <>
                <Stepper
                  label="Durée maximale (minutes)"
                  value={value.maxStayMinutes}
                  min={MAX_STAY_MINUTES.min}
                  max={MAX_STAY_MINUTES.max}
                  step={15}
                  decrementLabel="15 minutes de moins"
                  incrementLabel="15 minutes de plus"
                  onChange={(minutes) => patch({ maxStayMinutes: minutes })}
                />
                <Switch
                  label="Disque exigé"
                  hint="Disque bleu de stationnement"
                  checked={value.discRequired}
                  onChange={(discRequired) => patch({ discRequired })}
                />
              </>
            )}
          </div>

          {error && (
            <p className={styles.fieldError} role="alert">
              {error}
            </p>
          )}
        </>
      )}
    </div>
  );
}

function WindowEditor({
  index,
  window,
  onChange,
  onRemove,
}: {
  index: number;
  window: FreeWindow;
  onChange: (window: FreeWindow) => void;
  onRemove: () => void;
}) {
  const fromId = useId();
  const toId = useId();
  const toggle = (day: WeekDay) =>
    onChange({
      ...window,
      days: window.days.includes(day)
        ? window.days.filter((item) => item !== day)
        : WEEK_DAYS.filter((item) => item === day || window.days.includes(item)),
    });

  return (
    <div className={styles.window} role="group" aria-label={`Créneau ${index + 1}`}>
      <div className={styles.days}>
        {WEEK_DAYS.map((day) => (
          <button
            key={day}
            type="button"
            className={styles.day}
            aria-label={DAYS[day].long}
            aria-pressed={window.days.includes(day)}
            onClick={() => toggle(day)}
          >
            {DAYS[day].short}
          </button>
        ))}
      </div>
      <div className={styles.hours}>
        <label htmlFor={fromId}>De</label>
        <input
          id={fromId}
          type="time"
          className={styles.time}
          value={window.from}
          onChange={(event) => onChange({ ...window, from: event.target.value })}
        />
        <label htmlFor={toId}>à</label>
        <input
          id={toId}
          type="time"
          className={styles.time}
          value={window.to}
          onChange={(event) => onChange({ ...window, to: event.target.value })}
        />
        <Button variant="ghost" size="sm" onClick={onRemove}>
          Retirer
        </Button>
      </div>
    </div>
  );
}
