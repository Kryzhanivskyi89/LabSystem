import { createApi, fetchBaseQuery } from '@reduxjs/toolkit/query/react';
import type { BaseQueryFn, FetchArgs, FetchBaseQueryError } from '@reduxjs/toolkit/query';
import {
  catalogSchema,
  detailsSchema,
  summaryListSchema,
  statusResultSchema,
  exportBundleSchema,
} from '@lab/contracts';
import type {
  Catalog,
  RequestDetails,
  RequestForm,
  RequestSummary,
  SearchFilter,
  Status,
  ExportRequest,
} from '@lab/contracts';
import { healthSchema, profileSchema, csrfSchema, userSummarySchema } from '@lab/contracts';
import type { Health, Profile, UserSummary, UserPatch } from '@lab/contracts';

const transport = fetchBaseQuery({ baseUrl: '/api', credentials: 'same-origin' });
const baseQuery: BaseQueryFn<string | FetchArgs, unknown, FetchBaseQueryError> = async (
  args,
  api,
  extra,
) => {
  const request = typeof args === 'string' ? { url: args } : args;
  if (['GET', 'HEAD', 'OPTIONS'].includes((request.method ?? 'GET').toUpperCase()))
    return transport(request, api, extra);
  // Токен CSRF існує лише у локальній змінній; не записуємо в Redux.
  const bootstrap = await transport({ url: '/auth/csrf', cache: 'no-store' }, api, extra);
  if (bootstrap.error) return { error: bootstrap.error };
  const parsed = csrfSchema.safeParse(bootstrap.data);
  if (!parsed.success)
    return { error: { status: 'CUSTOM_ERROR', error: 'Некоректна відповідь захисту запиту.' } };
  const headers = new Headers();
  if (request.headers instanceof Headers) request.headers.forEach((v, k) => headers.set(k, v));
  else if (Array.isArray(request.headers)) {
    for (const pair of request.headers) if (pair.length === 2) headers.set(pair[0]!, pair[1]!);
  } else
    for (const [k, v] of Object.entries(request.headers ?? {}))
      if (v !== undefined) headers.set(k, v);
  headers.set('X-CSRF-Token', parsed.data.csrfToken);
  return transport({ ...request, headers }, api, extra);
};
// RTK Query передає аргументи mutation у Redux actions. Передаємо лише одноразовий ключ,
// пароль залишається у пам’яті форми/транспорту і видаляється до HTTP-запиту.
const credentials = new Map<string, { login?: string; password: string }>();
export function stageCredential(password: string, login?: string) {
  const key = crypto.randomUUID();
  credentials.set(key, { login, password });
  return key;
}
export function discardCredential(key: string) {
  credentials.delete(key);
}
function takeCredential(key: string) {
  const value = credentials.get(key);
  credentials.delete(key);
  return value;
}
const missingCredential = { status: 'CUSTOM_ERROR' as const, error: 'Повторіть введення пароля.' };
export const api = createApi({
  reducerPath: 'api',
  baseQuery,
  tagTypes: ['Profile', 'Users', 'Requests'],
  endpoints: (builder) => ({
    exportRequests: builder.mutation<number, ExportRequest>({
      async queryFn(body, _api, _extra, query) {
        const response = await query({ url: '/admin/requests/export', method: 'POST', body });
        if (response.error) return { error: response.error };
        const parsed = exportBundleSchema.safeParse(response.data);
        if (!parsed.success)
          return { error: { status: 'CUSTOM_ERROR', error: 'Некоректний файл експорту.' } };
        const url = URL.createObjectURL(
          new Blob([JSON.stringify(parsed.data, null, 2)], {
            type: 'application/json;charset=utf-8',
          }),
        );
        const a = document.createElement('a');
        a.href = url;
        a.download = `lab-requests-${parsed.data.exportedAt.slice(0, 10)}.json`;
        document.body.append(a);
        a.click();
        a.remove();
        setTimeout(() => URL.revokeObjectURL(url), 30000);
        return { data: parsed.data.count };
      },
    }),
    catalog: builder.query<Catalog, { formVersion: string; catalogVersion: string } | void>({
      query: (params) => ({ url: '/catalog', params: params || undefined }),
      transformResponse: (r: unknown) => catalogSchema.parse(r),
    }),
    requests: builder.query<RequestSummary[], void>({
      query: () => '/requests',
      transformResponse: (r: unknown) => summaryListSchema.parse(r),
      providesTags: ['Requests'],
    }),
    searchRequests: builder.query<RequestSummary[], SearchFilter>({
      query: (body) => ({ url: '/requests/search', method: 'POST', body }),
      transformResponse: (r: unknown) => summaryListSchema.parse(r),
      providesTags: ['Requests'],
    }),
    changeStatus: builder.mutation<
      Pick<RequestSummary, 'id' | 'status' | 'version' | 'updatedAt'>,
      { id: string; expectedVersion: number; status: Status }
    >({
      query: ({ id, ...body }) => ({ url: `/requests/${id}/status`, method: 'PATCH', body }),
      transformResponse: (r: unknown) => statusResultSchema.parse(r),
      invalidatesTags: () => ['Requests'],
    }),
    request: builder.query<RequestDetails, string>({
      query: (id) => `/requests/${id}`,
      transformResponse: (r: unknown) => detailsSchema.parse(r),
      providesTags: ['Requests'],
    }),
    createRequest: builder.mutation<
      RequestDetails,
      { formVersion: string; catalogVersion: string; form: RequestForm; key: string }
    >({
      query: ({ key, ...body }) => ({
        url: '/requests',
        method: 'POST',
        body,
        headers: { 'Idempotency-Key': key },
      }),
      transformResponse: (r: unknown) => detailsSchema.parse(r),
      invalidatesTags: (result) => (result ? ['Requests'] : []),
    }),
    updateRequest: builder.mutation<
      RequestDetails,
      { id: string; expectedVersion: number; form: RequestForm }
    >({
      query: ({ id, ...body }) => ({ url: `/requests/${id}`, method: 'PUT', body }),
      transformResponse: (r: unknown) => detailsSchema.parse(r),
      invalidatesTags: (result) => (result ? ['Requests'] : []),
    }),
    health: builder.query<Health, void>({
      query: () => ({
        url: '/health',
        validateStatus: (r) => r.status === 200 || r.status === 503,
      }),
      transformResponse: (r: unknown) => healthSchema.parse(r),
    }),
    me: builder.query<Profile, void>({
      query: () => ({ url: '/auth/me', cache: 'no-store' }),
      transformResponse: (r: unknown) => profileSchema.parse(r),
      providesTags: ['Profile'],
    }),
    login: builder.mutation<Profile, string>({
      async queryFn(key, _api, _extra, query) {
        const value = takeCredential(key);
        if (!value || value.login === undefined) return { error: missingCredential };
        const result = await query({
          url: '/auth/login',
          method: 'POST',
          body: { login: value.login, password: value.password },
        });
        if (result.error) return { error: result.error };
        const parsed = profileSchema.safeParse(result.data);
        return parsed.success
          ? { data: parsed.data }
          : { error: { status: 'CUSTOM_ERROR', error: 'Некоректна відповідь профілю.' } };
      },
      invalidatesTags: (result) => (result ? ['Profile'] : []),
    }),
    logout: builder.mutation<void, void>({
      query: () => ({ url: '/auth/logout', method: 'POST' }),
      transformResponse: () => undefined,
    }),
    users: builder.query<UserSummary[], void>({
      query: () => ({ url: '/admin/users', cache: 'no-store' }),
      transformResponse: (r: unknown) => userSummarySchema.array().parse(r),
      providesTags: ['Users'],
    }),
    updateUser: builder.mutation<UserSummary, { id: string; changes: UserPatch }>({
      query: ({ id, changes }) => ({ url: `/admin/users/${id}`, method: 'PATCH', body: changes }),
      transformResponse: (r: unknown) => userSummarySchema.parse(r),
      invalidatesTags: (result) => (result ? ['Users'] : []),
    }),
    changePassword: builder.mutation<void, { id: string; key: string }>({
      async queryFn({ id, key }, _api, _extra, query) {
        const value = takeCredential(key);
        if (!value) return { error: missingCredential };
        const result = await query({
          url: `/admin/users/${id}/password`,
          method: 'PUT',
          body: { password: value.password },
        });
        return result.error ? { error: result.error } : { data: undefined };
      },
    }),
  }),
});
export function errorMessage(error: unknown): string {
  if (
    typeof error === 'object' &&
    error !== null &&
    'data' in error &&
    typeof error.data === 'object' &&
    error.data !== null &&
    'message' in error.data &&
    typeof error.data.message === 'string'
  )
    return error.data.message;
  return 'Не вдалося виконати запит. Перевірте з’єднання та повторіть спробу.';
}
export function errorStatus(error: unknown) {
  return typeof error === 'object' && error !== null && 'status' in error
    ? error.status
    : undefined;
}
export const {
  useHealthQuery,
  useMeQuery,
  useLoginMutation,
  useLogoutMutation,
  useUsersQuery,
  useUpdateUserMutation,
  useChangePasswordMutation,
  useCatalogQuery,
  useRequestQuery,
  useCreateRequestMutation,
  useUpdateRequestMutation,
  useRequestsQuery,
  useSearchRequestsQuery,
  useChangeStatusMutation,
  useExportRequestsMutation,
} = api;
