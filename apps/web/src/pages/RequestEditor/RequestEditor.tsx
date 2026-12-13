import { useRef } from 'react';
import { useNavigate, useParams, useLocation } from 'react-router-dom';
import { useDispatch } from 'react-redux';
import { initialForm } from '@lab/contracts';
import type { Catalog, RequestForm as Data } from '@lab/contracts';
import {
  api,
  useCatalogQuery,
  useRequestQuery,
  useCreateRequestMutation,
  useUpdateRequestMutation,
  errorMessage,
  errorStatus,
} from '../../services/api';
import type { AppDispatch } from '../../app/store';
import { RequestForm } from '../../components/RequestForm/RequestForm';
import styles from './RequestEditor.module.css';
export function RequestEditor({ edit = false }: { edit?: boolean }) {
  const { id } = useParams();
  return <Editor key={edit ? (id ?? 'missing') : 'new'} edit={edit} id={id} />;
}
function Editor({ edit, id }: { edit: boolean; id?: string }) {
  const nav = useNavigate();
  const location = useLocation();
  const dispatch = useDispatch<AppDispatch>();
  const request = useRequestQuery(id ?? '', {
    skip: !edit || !id,
    refetchOnMountOrArgChange: true,
  });
  const d = request.currentData;
  const c = useCatalogQuery(
    edit && d ? { formVersion: d.formVersion, catalogVersion: d.catalogVersion } : undefined,
    { skip: edit && !d },
  );
  const [create] = useCreateRequestMutation();
  const [update] = useUpdateRequestMutation();
  const key = useRef(crypto.randomUUID());
  const savedId = useRef<string | null>(null);
  const snapshot = useRef<{ form: Data; catalog: Catalog; version: number | null } | null>(null);
  const pending = useRef<string | null>(null);
  if (edit && !id) return <p role="alert">Запит не знайдено.</p>;
  if (!snapshot.current) {
    if (request.error || c.error)
      return (
        <div className={styles.notice} role="alert">
          {errorMessage(request.error ?? c.error)}{' '}
          <button onClick={() => void (request.error ? request.refetch() : c.refetch())}>
            Повторити
          </button>
        </div>
      );
    if (!c.currentData || (edit && (!d || request.isFetching)))
      return (
        <p className={styles.notice} role="status">
          Завантаження…
        </p>
      );
    snapshot.current = {
      form: edit ? d!.form : initialForm(c.currentData),
      catalog: c.currentData,
      version: edit ? d!.version : null,
    };
  }
  const initial = snapshot.current;
  const save = async (form: Data) => {
    const body = JSON.stringify(form);
    if (!edit && pending.current !== null && pending.current !== body)
      throw {
        data: {
          message:
            'Попереднє збереження не підтверджено. Відновіть значення попередньої спроби та повторіть її, щоб не створити дублікат.',
        },
      };
    if (!edit) pending.current = body;
    try {
      const r = edit
        ? await update({ id: id!, expectedVersion: initial.version!, form }).unwrap()
        : await create({
            formVersion: initial.catalog.formVersion,
            catalogVersion: initial.catalog.catalogVersion,
            key: key.current,
            form,
          }).unwrap();
      savedId.current = r.id;
      pending.current = null;
      dispatch(api.util.upsertQueryData('request', r.id, r));
    } catch (error) {
      // Лише явні відмови до запису дозволяють змінити дані перед повтором. За невідомого результату повторюємо той самий ключ та тіло.
      if (!edit && [401, 403, 422].includes(Number(errorStatus(error)))) pending.current = null;
      throw error;
    }
  };
  return (
    <RequestForm
      key={id ?? 'new'}
      catalog={initial.catalog}
      initial={initial.form}
      onSave={save}
      onCancel={() =>
        nav(
          savedId.current
            ? `/requests/${savedId.current}`
            : edit
              ? `/requests/${id}`
              : '/dashboard',
          { state: location.state },
        )
      }
      compareUrl={edit ? `/requests/${id}` : undefined}
    />
  );
}
