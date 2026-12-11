const UNAUTHORIZED = 'aether:unauthorized'

export function emitUnauthorized(): void {
  window.dispatchEvent(new Event(UNAUTHORIZED))
}

export function onUnauthorized(handler: () => void): () => void {
  window.addEventListener(UNAUTHORIZED, handler)
  return () => window.removeEventListener(UNAUTHORIZED, handler)
}
