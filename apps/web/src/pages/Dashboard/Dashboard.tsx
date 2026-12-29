import { useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { DragDropContext, Droppable } from '@hello-pangea/dnd';
import type { DropResult, DragStart } from '@hello-pangea/dnd';
import { statuses, statusLabels } from '@lab/contracts';
import type { Profile, RequestSummary, Status } from '@lab/contracts';
import { useRequestsQuery, useChangeStatusMutation, errorMessage } from '../../services/api';
import { boardRows, listOptions, withConfirmedStatus } from '../../services/requestLists';
import type { StatusResult } from '../../services/requestLists';
import { RequestCard } from '../../components/RequestCard/RequestCard';
import styles from './Dashboard.module.css';

export function Dashboard({ profile }: { profile: Profile }) {

  const { currentData, isError, error, isFetching, refetch } = useRequestsQuery(
    undefined,
    listOptions,
  );
  const [change] = useChangeStatusMutation();
  const locks = useRef(new Set<string>());
  const [pending, setPending] = useState<Record<string, Status>>({});
  const [confirmed, setConfirmed] = useState<Record<string, StatusResult>>({});
  const [message, setMessage] = useState('');
  const [dragRows, setDragRows] = useState<RequestSummary[] | null>(null);
  const dragged = useRef<RequestSummary | undefined>(undefined);

  const can = profile.permissions.includes('requests.changeStatus');
  const effective = (currentData ?? []).map((r) => withConfirmedStatus(r, confirmed[r.id]));

  const move = async (r: RequestSummary, status: Status) => {
    if (!can || locks.current.size > 0 || r.status === status) return;
    locks.current.add(r.id);
    setMessage('');
    setPending((p) => ({ ...p, [r.id]: status }));
    try {
      const saved = await change({ id: r.id, expectedVersion: r.version, status }).unwrap();
      setConfirmed((p) => ({ ...p, [r.id]: saved }));
    } catch (e) {
      setMessage(errorMessage(e));
    } finally {
      locks.current.delete(r.id);
      setPending((p) => {
        const next = { ...p };
        delete next[r.id];
        return next;
      });
    }
  };
  const start = (e: DragStart) => {
    dragged.current = effective.find((r) => r.id === e.draggableId);
    setDragRows(effective);
  };
  const end = (e: DropResult) => {
    const r = dragged.current;
    dragged.current = undefined;
    setDragRows(null);
    if (
      r &&
      r.id === e.draggableId &&
      e.reason === 'DROP' &&
      e.destination &&
      e.source.droppableId !== e.destination.droppableId &&
      statuses.includes(e.destination.droppableId as Status)
    )
      void move(r, e.destination.droppableId as Status);
  };
  const rows = dragRows ?? effective;
  const saving = Object.keys(pending).length > 0;
  
  return (
    <section>
      <header className={styles.heading}>
        <div>
          <h1>Дошка запитів</h1>
          <p>Стан роботи лабораторії{isFetching ? ' · Оновлення…' : ''}</p>
        </div>
        {profile.permissions.includes('requests.create') && (
          <Link className={styles.primary} to="/requests/new">
            + Новий запит
          </Link>
        )}
      </header>
      {message && (
        <p role="alert" className={styles.error}>
          {message}{' '}
          <button
            onClick={() => {
              setMessage('');
              void refetch();
            }}
          >
            Оновити дошку
          </button>
        </p>
      )}
      {isError && (
        <p role="alert" className={styles.error}>
          {errorMessage(error)} <button onClick={() => void refetch()}>Повторити</button>
        </p>
      )}
      {!currentData ? (
        !isError && <p role="status">Завантаження…</p>
      ) : (
        <DragDropContext onDragStart={start} onDragEnd={end}>
          <div className={styles.board}>
            {statuses.map((s) => {
              const column = boardRows(rows, s, pending, {});
              return (
                <Droppable key={s} droppableId={s} isDropDisabled={!can}>
                  {(provided) => (
                    <section className={styles.column}>
                      <h2>
                        {statusLabels[s]} <span>{column.length}</span>
                      </h2>
                      <div
                        className={styles.cards}
                        ref={provided.innerRef}
                        {...provided.droppableProps}
                      >
                        {column.map((r, index) => (
                          <RequestCard
                            key={r.id}
                            request={r}
                            index={index}
                            draggable={can && !saving}
                            saving={!!pending[r.id]}
                          />
                        ))}
                        {provided.placeholder}
                        {!column.length && <p className={styles.empty}>Немає запитів</p>}
                      </div>
                    </section>
                  )}
                </Droppable>
              );
            })}
          </div>
        </DragDropContext>
      )}
    </section>
  );
}
