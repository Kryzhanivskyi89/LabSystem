import { Draggable } from '@hello-pangea/dnd';
import { Link } from 'react-router-dom';
import { formatDate } from '@lab/contracts';
import type { RequestSummary } from '@lab/contracts';
import styles from './RequestCard.module.css';

type Props = {
  request: RequestSummary;
  index: number;
  draggable: boolean;
  saving: boolean;
};

export function RequestCard({ request, index, draggable, saving }: Props) {
  const { id, acceptanceActNumber, acceptanceActDate, customerName, sampleSummary, sampleCode } =
    request;
  const act = `Акт № ${acceptanceActNumber ?? '—'}, від ${formatDate(acceptanceActDate)}`;

  return (
    <Draggable draggableId={id} index={index} isDragDisabled={!draggable}>
      {(provided, snapshot) => (
        <article
          className={`${styles.card} ${snapshot.isDragging ? styles.dragging : ''}`}
          ref={provided.innerRef}
          {...provided.draggableProps}
          aria-busy={saving}
        >
          <Link className={styles.link} to={`/requests/${id}`}>
            <span className={styles.act}>{act}</span>
            <strong title={customerName}>{customerName}</strong>
            <span className={styles.samples} title={sampleSummary}>
              {sampleSummary}
            </span>
            <span className={styles.code} title={sampleCode}>
              {sampleCode}
            </span>
          </Link>
          {provided.dragHandleProps && (
            <span
              className={styles.handle}
              {...provided.dragHandleProps}
              aria-label={`Перемістити запит. ${act}, ${customerName}`}
              title="Перетягнути в іншу колонку"
            >
              <svg
                width="16"
                height="20"
                viewBox="0 0 16 20"
                fill="currentColor"
                aria-hidden="true"
              >
                {[4, 10, 16].map((y) => (
                  <g key={y}>
                    <circle cx="5" cy={y} r="1.6" />
                    <circle cx="11" cy={y} r="1.6" />
                  </g>
                ))}
              </svg>
            </span>
          )}
          {saving && (
            <small role="status" className={styles.saving}>
              Зберігаємо…
            </small>
          )}
        </article>
      )}
    </Draggable>
  );
}
