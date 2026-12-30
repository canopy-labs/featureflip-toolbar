import type { FeatureflipClient, FeatureflipDevtools } from '@featureflip/browser';
import { createPanel, type ToolbarPosition } from './panel.js';
import { loadOverrides, saveOverrides } from './storage.js';

export type { ToolbarPosition } from './panel.js';

export interface ToolbarOptions {
  /** Where the toolbar sits. Default `'bottom-right'`. */
  position?: ToolbarPosition;
}

/** The first `@featureflip/browser` version with `client.devtools()`. */
const MIN_BROWSER_VERSION = '2.21.0';

const mounted = new WeakSet<FeatureflipDevtools>();
const nothing = () => {};

/** Corner → the places in its stack that are taken, so toolbars for two clients don't cover each other. */
const taken = new Map<ToolbarPosition, Set<number>>();

function takeSlot(position: ToolbarPosition): { slot: number; release: () => void } {
  const slots = taken.get(position) ?? new Set<number>();
  taken.set(position, slots);
  let slot = 0;
  while (slots.has(slot)) slot++;
  slots.add(slot);
  return { slot, release: () => slots.delete(slot) };
}

/**
 * Show the toolbar for a client and apply the overrides saved in this tab.
 * Returns a function that removes the toolbar and restores the real values;
 * the saved overrides stay, so mounting again brings them back.
 *
 * Load it with a conditional `import()` so production builds leave it out.
 */
export function mountToolbar(client: FeatureflipClient, options: ToolbarOptions = {}): () => void {
  if (typeof document === 'undefined') return nothing;
  if (typeof client.devtools !== 'function') {
    console.warn(`[featureflip] the toolbar needs @featureflip/browser ${MIN_BROWSER_VERSION} or newer.`);
    return nothing;
  }
  const devtools = client.devtools();
  // Not a mistake worth a warning: React's StrictMode can hand an effect a closed client.
  if (devtools.closed) return nothing;
  if (mounted.has(devtools)) {
    console.warn('[featureflip] the toolbar is already mounted for this client.');
    return nothing;
  }
  mounted.add(devtools);

  devtools.setOverrides(loadOverrides(devtools.id));

  let active = true;
  const position = options.position ?? 'bottom-right';
  const { slot, release } = takeSlot(position);
  const panel = createPanel(devtools, position, (overrides) => {
    if (!active) return; // removing a focused field can fire its blur handler
    const next = Object.fromEntries(overrides);
    devtools.setOverrides(next);
    saveOverrides(devtools.id, next);
    panel.refresh();
  });

  panel.host.style.setProperty('--slot', String(slot));

  const attach = () => document.body.append(panel.host);
  if (document.body) attach();
  else document.addEventListener('DOMContentLoaded', attach, { once: true });

  const unmount = () => {
    if (!active) return;
    active = false;
    unsubscribe();
    document.removeEventListener('DOMContentLoaded', attach);
    panel.host.remove();
    release();
    mounted.delete(devtools);
    devtools.setOverrides({});
  };
  const unsubscribe = devtools.subscribe(() => (devtools.closed ? unmount() : panel.refresh()));
  return unmount;
}
