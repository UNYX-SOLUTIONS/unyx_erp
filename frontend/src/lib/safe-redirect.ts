export function toSafeInternalPath(value: string | null | undefined): string | null {
  if (!value || typeof window === 'undefined') {
    return null;
  }
  try {
    const url = new URL(value, window.location.origin);
    if (url.origin !== window.location.origin) {
      return null;
    }
    return `${url.pathname}${url.search}${url.hash}`;
  } catch {
    return null;
  }
}
