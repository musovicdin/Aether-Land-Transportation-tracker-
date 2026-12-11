export const DEFAULT_PAGE_SIZE = 25;
export const MAX_PAGE_SIZE = 100;

export type PageMeta = {
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
};

export type Paginated<T> = {
  data: T[];
  meta: PageMeta;
};

export function paginationOffset(page: number, pageSize: number): number {
  return (page - 1) * pageSize;
}

export function pageMeta(total: number, page: number, pageSize: number): PageMeta {
  return {
    total,
    page,
    pageSize,
    totalPages: Math.max(1, Math.ceil(total / pageSize)),
  };
}
