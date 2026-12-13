import { useState } from 'react';
import { useWatch } from 'react-hook-form';
import type { Control, UseFormSetValue } from 'react-hook-form';
import type { Catalog } from '@lab/contracts';
import type { Draft } from './formValues';
import styles from './IndicatorTable.module.css';

type Props = {
  catalog: Catalog;
  control: Control<Draft>;
  setValue: UseFormSetValue<Draft>;
  readOnly: boolean;
  saving: boolean;
};

type Column = 'selected' | 'inScope' | 'outOfScope';
type Item = Catalog['items'][number];

export function IndicatorTable({ catalog, control, setValue, readOnly, saving }: Props) {
  const [filter, setFilter] = useState('');
  const [selectedOnly, setSelectedOnly] = useState(false);
  const marks = useWatch({ control, name: 'indicators' });
  const { columns, note } = catalog.template;
  const query = filter.trim().toLocaleLowerCase('uk');
  // Індекс береться з повного документа, навіть коли частину рядків приховано.
  const indexes = new Map(marks.map((mark, index) => [mark.indicatorId, index]));

  function row(item: Item) {
    const index = indexes.get(item.indicatorId);
    if (index === undefined) return null;
    const mark = marks[index];
    if (!mark || (selectedOnly && !mark.selected)) return null;
    if (!item.name.toLocaleLowerCase('uk').includes(query)) return null;

    const checkbox = (column: Column, label: string) => {
      const name = `indicators.${index}.${column}` as const;
      return (
        <input
          type="checkbox"
          name={name}
          aria-label={`${label}: ${item.name}, ${item.indicatorId}`}
          checked={mark[column] === true}
          disabled={readOnly || saving}
          onChange={(event) => setValue(name, event.target.checked, { shouldDirty: true })}
        />
      );
    };

    return (
      <tr key={item.indicatorId}>
        <td>{checkbox('selected', 'Вибрати показник')}</td>
        <td>{item.name}</td>
        <td>{checkbox('inScope', 'Згідно НД в СА')}</td>
        <td>{item.method}</td>
        <td>
          {checkbox('outOfScope', 'НД не в СА')}
          {item.outside && <small>{item.outside}</small>}
        </td>
        <td>{item.unit}</td>
      </tr>
    );
  }

  return (
    <>
      <p>
        Вибрано: {marks.filter((mark) => mark.selected === true).length} / {marks.length}
      </p>
      {!readOnly && (
        <div className={styles.tools}>
          <input
            type="search"
            aria-label="Пошук показників"
            placeholder="Назва показника"
            value={filter}
            onChange={(event) => setFilter(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === 'Enter') event.preventDefault();
            }}
          />
          <label>
            <input
              type="checkbox"
              checked={selectedOnly}
              onChange={(event) => setSelectedOnly(event.target.checked)}
            />{' '}
            Лише вибрані
          </label>
        </div>
      )}
      {catalog.groups.map((group) => (
        <details key={group.name} open className={styles.group}>
          <summary>{group.name}</summary>
          <div className={styles.scroll}>
            <table aria-label={group.name}>
              <thead>
                <tr>
                  {columns.map((column, i) => (
                    <th scope="col" key={i}>
                      {column}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>{group.items.map(row)}</tbody>
            </table>
          </div>
        </details>
      ))}
      <p className={styles.note}>{note}</p>
    </>
  );
}
