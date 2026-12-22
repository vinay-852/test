import type { Paginated, PaginationQuery } from '@approveit/shared';

export function buildPagination({ page, pageSize }: PaginationQuery) {
  return { skip: (page - 1) * pageSize, limit: pageSize };
}

export function paginated<T>(
  items: T[],
  { page, pageSize }: PaginationQuery,
  total: number,
): Paginated<T> {
  return { items, page, pageSize, total };
}
