import type { RequestSummary, SearchFilter, Status } from '@lab/contracts';
export type RegistryFilters = { q: string; status: Status | ''; year: string; indicatorId: string };
export const emptyFilters = (): RegistryFilters => ({
  q: '',
  status: '',
  year: '',
  indicatorId: '',
});
export function toSearchFilter(draft: RegistryFilters): SearchFilter {
  const q = draft.q.trim();
  const year = Number(draft.year);
  return {
    ...(q ? { q } : {}),
    ...(draft.status ? { status: draft.status } : {}),
    ...(/^\d{4}$/.test(draft.year) && year >= 1 ? { year } : {}),
    ...(draft.indicatorId ? { indicatorId: draft.indicatorId } : {}),
  };
}
export type StatusResult = Pick<RequestSummary, 'id' | 'status' | 'version' | 'updatedAt'>;
export function withConfirmedStatus(
  row: RequestSummary,
  result: StatusResult | undefined,
): RequestSummary {
  return result && result.id === row.id && result.version > row.version
    ? { ...row, ...result }
    : row;
}
export function boardRows(
  rows: readonly RequestSummary[],
  status: Status,
  pending: Readonly<Record<string, Status>>,
  confirmed: Readonly<Record<string, StatusResult>>,
): RequestSummary[] {
  return rows
    .map((r) => withConfirmedStatus(r, confirmed[r.id]))
    .filter((r) => (pending[r.id] ?? r.status) === status);
}
export const listOptions = {
  pollingInterval: 30000,
  skipPollingIfUnfocused: true,
  refetchOnFocus: true,
  refetchOnMountOrArgChange: true,
};
