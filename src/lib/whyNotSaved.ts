export const NOT_SAVED = 'That change was not saved, so it was undone. Check your connection, then try again.'

/** The database explains a reached limit itself. Anything else is most likely the connection. */
export function whyNotSaved(error: unknown, otherwise: string): string {
  const { code, message } = (error ?? {}) as { code?: unknown; message?: unknown }
  return code === 'LIMIT' && typeof message === 'string' ? message : otherwise
}
