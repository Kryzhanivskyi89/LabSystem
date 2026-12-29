import { useEffect, useRef, useState } from 'react';
import { useForm } from 'react-hook-form';
import type { FieldPath } from 'react-hook-form';
import { useBlocker } from 'react-router-dom';
import { formSchema, reviewLabels, formatDate, requestTitle } from '@lab/contracts';
import type { Catalog, RequestForm as Data } from '@lab/contracts';
import { errorMessage, errorStatus } from '../../services/api';
import { IndicatorTable } from './IndicatorTable';
import { WarningAnswers } from './WarningAnswers';
import styles from './RequestForm.module.css';
import { toDraft, toData } from './formValues';
import type { Draft } from './formValues';

const purposes = [
  'Біологічних, фізико-хімічних та екологічних випробувань',
  'Біологічних та фізико-хімічних випробувань',
  'Біологічних та екологічних випробувань',
  'Біологічних випробувань',
  'Екологічних випробувань',
  'Фізико-хімічних випробувань',
  'Мікробіологічних випробувань',
];

export function RequestForm({
  catalog,
  initial,
  onSave,
  onCancel,
  readOnly = false,
  compareUrl,
}: {
  catalog: Catalog;
  initial: Data;
  onSave?: (data: Data) => Promise<void>;
  onCancel?: () => void;
  readOnly?: boolean;
  compareUrl?: string;
}) {
  const {
    control,
    register,
    getValues,
    watch,
    setValue,
    handleSubmit,
    formState: { isDirty, isSubmitting },
    reset,
  } = useForm<Draft>({ defaultValues: toDraft(initial) });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [message, setMessage] = useState('');
  const [conflict, setConflict] = useState(false);
  const saved = useRef(false);
  const saving = useRef(false);
  const formRef = useRef<HTMLFormElement>(null);
  const blocker = useBlocker(() => !readOnly && isDirty && !saved.current);
  useEffect(() => {
    if (blocker.state === 'blocked') {
      if (window.confirm('Залишити сторінку без збереження змін?')) blocker.proceed();
      else blocker.reset();
    }
  }, [blocker]);
  useEffect(() => {
    const warn = (e: BeforeUnloadEvent) => {
      if (isDirty && !saved.current && !readOnly) {
        e.preventDefault();
        e.returnValue = '';
      }
    };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [isDirty, readOnly]);
  const actNumber = watch('acceptanceAct.number');
  const t = catalog.template;
  const focus = (path: string) => {
    requestAnimationFrame(() => {
      const el = formRef.current?.querySelector<HTMLElement>(`[name="${CSS.escape(path)}"]`);
      if (el) {
        el.scrollIntoView({ block: 'center' });
        el.focus();
      } else formRef.current?.querySelector<HTMLElement>('[role="alert"]')?.focus();
    });
  };
  // Після спроби збереження прибираємо застарілі помилки виправлених полів.
  function recheckField(event: React.FormEvent<HTMLFormElement>) {
    const field = event.target;
    if (
      !(
        field instanceof HTMLInputElement ||
        field instanceof HTMLTextAreaElement ||
        field instanceof HTMLSelectElement
      )
    )
      return;
    const name = field.name;
    if (!errors[name]) return;
    const result = formSchema.safeParse(toData(getValues()));
    if (!result.success && result.error.issues.some((issue) => issue.path.join('.') === name))
      return;
    const remaining = { ...errors };
    delete remaining[name];
    setErrors(remaining);
    if (Object.keys(remaining).length === 0) setMessage('');
  }

  const submit = handleSubmit(async (draft) => {
    setMessage('');
    setErrors({});
    setConflict(false);
    const p = formSchema.safeParse(toData(draft));
    if (!p.success) {
      const next: Record<string, string> = {};
      for (const e of p.error.issues)
        next[e.path.join('.')] =
          e.code === 'invalid_type' || e.code === 'invalid_value' || e.code === 'too_small'
            ? 'Перевірте значення поля.'
            : e.message;
      setErrors(next);
      setMessage('Перевірте позначені поля.');
      focus(Object.keys(next)[0] ?? '');
      return;
    }
    try {
      await onSave?.(p.data);
      saved.current = true;
      reset(draft);
    } catch (e) {
      saved.current = false;
      setMessage(errorMessage(e));
      setConflict(
        errorStatus(e) === 409 &&
          !!compareUrl &&
          typeof e === 'object' &&
          e !== null &&
          'data' in e &&
          typeof e.data === 'object' &&
          e.data !== null &&
          'code' in e.data &&
          e.data.code === 'VERSION_CONFLICT',
      );
      if (
        typeof e === 'object' &&
        e !== null &&
        'data' in e &&
        typeof e.data === 'object' &&
        e.data !== null &&
        'fieldErrors' in e.data
      ) {
        const fe = e.data.fieldErrors as Record<string, string[]>;
        setErrors(Object.fromEntries(Object.entries(fe).map(([k, v]) => [k, v.join(' ')])));
        focus(Object.keys(fe)[0] ?? '');
      }
    }
  });
  // Позначаємо успішне збереження перед переходом з форми лише після відповіді сервера.
  const submitWithNavigation = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (readOnly || saving.current) return;
    saving.current = true;
    try {
      await submit(e);
      if (saved.current) onCancel?.();
    } finally {
      saving.current = false;
    }
  };
  function input(
    name: FieldPath<Draft>,
    label: string,
    {
      required = false,
      type = 'text',
      numeric = false,
      autoComplete,
    }: {
      required?: boolean;
      type?: 'text' | 'date' | 'tel' | 'email';
      numeric?: boolean;
      autoComplete?: string;
    } = {},
  ) {
    const v = readOnly ? watch(name) : undefined;
    return (
      <label className={styles.field}>
        {label}
        {required ? ' *' : ''}
        {readOnly ? (
          <span className={styles.value}>
            {type === 'date' ? formatDate(String(v ?? '')) : String(v ?? '')}
          </span>
        ) : (
          <input
            {...register(name)}
            type={type}
            inputMode={numeric ? 'decimal' : undefined}
            autoComplete={autoComplete}
            aria-required={required}
            aria-invalid={!!errors[name]}
            aria-describedby={errors[name] ? name + '-error' : undefined}
            readOnly={isSubmitting}
          />
        )}
        {errors[name] && (
          <small id={name + '-error'} className={styles.error}>
            {errors[name]}
          </small>
        )}
      </label>
    );
  }
  function bool(name: FieldPath<Draft>, label: string) {
    const checked = watch(name) === true;
    return (
      <label className={styles.check}>
        <input
          type="checkbox"
          name={name}
          disabled={readOnly || isSubmitting}
          checked={checked}
          onChange={(e) => setValue(name, e.target.checked, { shouldDirty: true })}
        />
        <span>{label} *</span>
        <strong>{checked ? 'Так' : 'Ні'}</strong>
      </label>
    );
  }
  return (
    <form
      ref={formRef}
      className={styles.form}
      aria-busy={isSubmitting}
      noValidate
      onSubmit={submitWithNavigation}
      onChange={recheckField}
    >
      <header className={styles.title}>
        <div>{t.code}</div>
        <h1>{requestTitle(t.title, actNumber)}</h1>
        <p>{t.subtitle}</p>
      </header>
      {!readOnly && (
        <nav className={styles.sections} aria-label="Розділи форми">
          {[
            ['general', 'Реквізити'],
            ['indicators', 'Показники'],
            ['review', 'Аналіз'],
            ['warnings', 'Попередження'],
          ].map(([id, label]) => (
            <button
              type="button"
              key={id}
              onClick={() => document.getElementById(id!)?.scrollIntoView({ behavior: 'smooth' })}
            >
              {label}
            </button>
          ))}
        </nav>
      )}
      <section id="general" className={styles.panel}>
        <h2>Реквізити та зразки</h2>
        <div className={styles.fields}>
          {input('customer.name', 'Назва замовника', { required: true })}
          {input('customer.address', 'Адреса', { autoComplete: 'street-address' })}
          <div className={styles.pair}>
            {input('customer.phoneFax', 'Телефон / факс', { type: 'tel', autoComplete: 'tel' })}
            {input('customer.email', 'E-mail', { type: 'email', autoComplete: 'email' })}
          </div>
          {input('sampleList', 'Перелік зразків', { required: true })}
          <div className={styles.pair}>
            {input('quantity.value', 'Кількість зразку', { required: true, numeric: true })}
            <label className={styles.field}>
              Одиниці виміру *
              {readOnly ? (
                <span>{watch('quantity.unit')}</span>
              ) : (
                <select
                  {...register('quantity.unit')}
                  disabled={isSubmitting}
                  aria-required="true"
                  aria-invalid={!!errors['quantity.unit']}
                >
                  <option value="">Оберіть одиницю</option>
                  {t.quantityUnits.map((u) => (
                    <option key={u}>{u}</option>
                  ))}
                </select>
              )}
              {errors['quantity.unit'] && (
                <small className={styles.error}>{errors['quantity.unit']}</small>
              )}
            </label>
          </div>
          <div className={styles.pair}>
            {input('acceptanceAct.number', 'Акт приймання зразків (проб)')}
            {input('acceptanceAct.date', 'Дата прийому зразків', { required: true, type: 'date' })}
          </div>
          <fieldset disabled={readOnly || isSubmitting}>
            <legend>Упаковка опломбована *</legend>
            {[true, false].map((v) => (
              <label key={String(v)} className={styles.radio}>
                <input
                  type="radio"
                  name="packaging.sealed"
                  checked={watch('packaging.sealed') === v}
                  onChange={() => setValue('packaging.sealed', v, { shouldDirty: true })}
                />
                {v ? 'Так' : 'Ні'}
              </label>
            ))}
          </fieldset>
          <fieldset disabled={readOnly || isSubmitting}>
            <legend>Вид пакування *</legend>
            {t.packaging.map(({ value: v, label }) => (
              <label className={styles.radio} key={v}>
                <input
                  type="radio"
                  name="packaging.type"
                  checked={watch('packaging.type') === v}
                  onChange={() => setValue('packaging.type', v, { shouldDirty: true })}
                />
                {label}
              </label>
            ))}
          </fieldset>
          <label className={styles.field}>
            Зразки надані для *
            {readOnly ? (
              <span className={styles.value}>{watch('purpose')}</span>
            ) : (
              <select
                {...register('purpose')}
                disabled={isSubmitting}
                aria-required="true"
                aria-invalid={!!errors.purpose}
                aria-describedby={errors.purpose ? 'purpose-error' : undefined}
              >
                <option value="">Оберіть вид випробувань</option>
                {initial.purpose && !purposes.includes(initial.purpose) && (
                  <option value={initial.purpose}>{initial.purpose}</option>
                )}
                {purposes.map((purpose) => (
                  <option key={purpose} value={purpose}>
                    {purpose}
                  </option>
                ))}
              </select>
            )}
            {errors.purpose && (
              <small id="purpose-error" className={styles.error}>
                {errors.purpose}
              </small>
            )}
          </label>
          {input('objectsText', 'Культури / об’єкти', { required: true })}
          {input('sampleCode', 'Код зразків', { required: true })}
        </div>
      </section>
      <section id="indicators" className={styles.panel}>
        <h2>{t.indicatorHeading}</h2>
        <IndicatorTable
          catalog={catalog}
          control={control}
          setValue={setValue}
          readOnly={readOnly}
          saving={isSubmitting}
        />
      </section>
      <section id="review" className={styles.panel}>
        <h2>{t.reviewHeading}</h2>
        {(Object.keys(reviewLabels) as (keyof typeof reviewLabels)[]).map((k) => (
          <div key={k}>
            {k === 'agreedWithCustomer' && (
              <div className={styles.pair}>
                {input('review.testingDate', 'Дата проведення досліджень', { type: 'date' })}
                {input('review.resultsDueDate', 'Дата надання результатів досліджень', {
                  type: 'date',
                })}
              </div>
            )}
            {bool(`review.${k}`, reviewLabels[k])}
          </div>
        ))}
      </section>
      <section id="warnings" className={styles.panel}>
        <h2>{t.warningsHeading}</h2>
        <WarningAnswers
          texts={t.warnings}
          control={control}
          setValue={setValue}
          disabled={readOnly || isSubmitting}
        />
        <label className={styles.field}>
          {t.otherLabel}
          {readOnly ? (
            <span className={styles.value}>{watch('warnings.other')}</span>
          ) : (
            <textarea
              rows={4}
              {...register('warnings.other')}
              readOnly={isSubmitting}
              aria-invalid={!!errors['warnings.other']}
            />
          )}
        </label>
        {errors['warnings.other'] && (
          <small className={styles.error}>{errors['warnings.other']}</small>
        )}
        {input('requestDate', 'Дата складання запиту', { required: true, type: 'date' })}
        <div className={styles.signatures}>
          <div>
            {t.signatures.map((line) => (
              <p key={line}>{line}</p>
            ))}
          </div>
          <img src={t.qr} alt="QR-код бланка" width={110} height={110} />
        </div>
      </section>
      {!readOnly && (
        <div className={styles.actions}>
          {message && (
            <p role="alert" tabIndex={-1} className={styles.error}>
              {message}{' '}
              {conflict && compareUrl && (
                <a href={compareUrl} target="_blank" rel="noreferrer">
                  Відкрити актуальну версію в іншій вкладці
                </a>
              )}
            </p>
          )}
          <button type="button" disabled={isSubmitting} onClick={onCancel}>
            Скасувати
          </button>
          <button className={styles.primary} disabled={isSubmitting} type="submit">
            {isSubmitting ? 'Збереження…' : 'Зберегти'}
          </button>
        </div>
      )}
    </form>
  );
}
