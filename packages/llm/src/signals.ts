/** Aborts when the caller's signal does or when the time is up, whichever comes first. */
export function withTimeout(signal: AbortSignal | undefined, timeout: AbortSignal): AbortSignal {
  return signal ? AbortSignal.any([signal, timeout]) : timeout;
}
