import { useWatch } from 'react-hook-form';
import type { Control, UseFormSetValue } from 'react-hook-form';
import type { Draft } from './formValues';
import styles from './WarningAnswers.module.css';

type Props = {
  texts: Record<string, string>;
  control: Control<Draft>;
  setValue: UseFormSetValue<Draft>;
  disabled: boolean;
};

const warningNumbers = [1, 2, 3, 4, 5] as const;

export function WarningAnswers({ texts, control, setValue, disabled }: Props) {
  const answers = useWatch({ control, name: 'warnings' });

  return warningNumbers.map((number) => {
    const key = `w${number}` as const;
    const name = `warnings.${key}` as const;
    const label = `Відповідь на попередження ${number}`;

    function select(value: boolean) {
      setValue(name, value, { shouldDirty: true });
    }

    return (
      <div key={number} className={styles.warning}>
        <p id={key}>
          {number}. {texts[number]}
        </p>
        {number === 2 || number === 5 ? (
          <label className={styles.check}>
            <input
              type="checkbox"
              name={name}
              checked={answers[key]}
              disabled={disabled}
              aria-describedby={key}
              onChange={(event) => select(event.target.checked)}
            />
            <span>{label} *</span>
            <strong>{answers[key] ? 'Так' : 'Ні'}</strong>
          </label>
        ) : (
          <div
            className={styles.options}
            role="radiogroup"
            aria-label={label}
            aria-describedby={key}
          >
            {[true, false].map((value) => (
              <label key={String(value)}>
                <input
                  type="radio"
                  name={name}
                  value={String(value)}
                  checked={answers[key] === value}
                  disabled={disabled}
                  onChange={() => select(value)}
                />
                {value ? 'Так' : 'Ні'}
              </label>
            ))}
          </div>
        )}
      </div>
    );
  });
}
