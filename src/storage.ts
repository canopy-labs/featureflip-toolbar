/** One key for every client on the page; each client's overrides sit under its own id. */
export const STORAGE_KEY = 'featureflip.toolbar';

interface Stored {
  version: 1;
  overrides: Record<string, Record<string, unknown>>;
}

function isObject(v: unknown): v is Record<string, unknown> {
  return v !== null && typeof v === 'object' && !Array.isArray(v);
}

function read(): Stored {
  try {
    const parsed: unknown = JSON.parse(sessionStorage.getItem(STORAGE_KEY) ?? 'null');
    if (isObject(parsed) && parsed.version === 1 && isObject(parsed.overrides)) {
      return parsed as unknown as Stored;
    }
  } catch {
    // Storage is blocked, or holds something this version did not write.
  }
  return { version: 1, overrides: {} };
}

/** The overrides saved in this tab for one client; empty when there are none. */
export function loadOverrides(id: string): Record<string, unknown> {
  const saved = read().overrides[id];
  return isObject(saved) ? saved : {};
}

/**
 * Save one client's overrides for this tab. When storage is blocked or full
 * they still apply, but last only until the page reloads.
 */
export function saveOverrides(id: string, overrides: Record<string, unknown>): void {
  const stored = read();
  if (Object.keys(overrides).length > 0) stored.overrides[id] = overrides;
  else delete stored.overrides[id];
  try {
    if (Object.keys(stored.overrides).length > 0) {
      sessionStorage.setItem(STORAGE_KEY, JSON.stringify(stored));
    } else {
      sessionStorage.removeItem(STORAGE_KEY);
    }
  } catch {
    // See above: the overrides are already applied in memory.
  }
}
