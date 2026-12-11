const UNAUTHORIZED = 'aether:unauthorized'

export function emitUnauthorized(): void {
  window.dispatchEvent(new Event(UNAUTHORIZED))
}

export function onUnauthorized(listener: () => void): () => void {
  window.addEventListener(UNAUTHORIZED, listener)
  return () => window.removeEventListener(UNAUTHORIZED, listener)
}
