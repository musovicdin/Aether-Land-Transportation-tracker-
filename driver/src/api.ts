import { emitUnauthorized } from './lib/sessionEvents'

const BASE = import.meta.env.DEV ? '' : (import.meta.env.VITE_API_URL ?? '')

type ApiResponse<T> = { data: T; error?: never } | { data?: never; error: string }

export class ApiError extends Error {
  readonly status: number

  constructor(status: number, message: string) {
    super(message)
    this.name = 'ApiError'
    this.status = status
  }
}

export async function api<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(`${BASE}${path}`, {
    credentials: 'include',
    ...init,
    headers: { 'Content-Type': 'application/json', ...init?.headers },
  })

  const body =
    response.status === 204 ? null : ((await response.json()) as ApiResponse<T> & { error?: string })

  if (!response.ok) {
    if (response.status === 401 && !path.includes('/auth/login')) emitUnauthorized()

    throw new ApiError(
      response.status,
      body?.error ?? `${init?.method ?? 'GET'} ${path} failed: ${response.status}`,
    )
  }

  return (body as ApiResponse<T>)?.data as T
}
