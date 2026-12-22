import type { ApiError } from '@approveit/shared';
import { tokenStore } from './tokenStore';

const BASE_URL = import.meta.env.VITE_API_URL ?? '/api/v1';

export class ApiClientError extends Error {
  constructor(
    readonly status: number,
    readonly code: ApiError['error']['code'],
    message: string,
    readonly details?: unknown,
  ) {
    super(message);
    this.name = 'ApiClientError';
  }

  fieldErrors(): Record<string, string> {
    if (!this.details || typeof this.details !== 'object') return {};
    return Object.fromEntries(
      Object.entries(this.details as Record<string, string[]>).map(([field, messages]) => [
        field,
        messages[0] ?? 'Invalid value',
      ]),
    );
  }
}

let onUnauthorized: (() => void) | null = null;
export const setUnauthorizedHandler = (handler: () => void) => {
  onUnauthorized = handler;
};

interface RequestOptions extends Omit<RequestInit, 'body'> {
  body?: unknown;
}

export async function apiFetch<T>(path: string, { body, headers, ...init }: RequestOptions = {}): Promise<T> {
  const token = tokenStore.get();
  const response = await fetch(`${BASE_URL}${path}`, {
    ...init,
    headers: {
      ...(body === undefined ? {} : { 'Content-Type': 'application/json' }),
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...headers,
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });

  if (response.status === 401) {
    tokenStore.clear();
    onUnauthorized?.();
    throw new ApiClientError(401, 'UNAUTHORIZED', 'Session expired, sign in again');
  }

  if (response.status === 204) return undefined as T;

  const payload = (await response.json().catch(() => null)) as
    | { success: true; data: T }
    | ApiError
    | null;

  if (!response.ok || !payload || payload.success === false) {
    const error = payload && 'error' in payload ? payload.error : undefined;
    throw new ApiClientError(
      response.status,
      error?.code ?? 'INTERNAL',
      error?.message ?? 'Something went wrong',
      error?.details,
    );
  }

  return payload.data;
}
