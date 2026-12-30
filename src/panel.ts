import type { DevtoolsFlag, FeatureflipDevtools } from '@featureflip/browser';
import { el } from './dom.js';
import { createRow, type Row } from './row.js';
import { STYLES } from './styles.js';

export type ToolbarPosition = 'bottom-right' | 'bottom-left';

export interface Panel {
  readonly host: HTMLElement;
  refresh(): void;
}

/** Overridden flags first, then the ones this page reads, then the rest. */
function compareFlags(a: DevtoolsFlag, b: DevtoolsFlag): number {
  const rank = (f: DevtoolsFlag) => (f.override !== undefined ? 0 : f.read ? 1 : 2);
  return rank(a) - rank(b) || (a.key < b.key ? -1 : 1);
}

function applyStyles(root: ShadowRoot): void {
  try {
    // Unlike a <style> element, this is not blocked by a strict style-src policy.
    const sheet = new CSSStyleSheet();
    sheet.replaceSync(STYLES);
    root.adoptedStyleSheets = [sheet];
  } catch {
    root.append(el('style', '', STYLES));
  }
}

export function createPanel(
  devtools: FeatureflipDevtools,
  position: ToolbarPosition,
  setOverrides: (overrides: Map<string, unknown>) => void,
): Panel {
  const host = el('div', '', '', { 'data-featureflip-toolbar': '', 'data-position': position });
  const root = host.attachShadow({ mode: 'open' });
  applyStyles(root);

  const panel = el('section', 'panel', '', { 'aria-label': 'Featureflip toolbar', tabindex: '-1' });
  panel.hidden = true;
  const head = el('div', 'head');
  const title = el('div', 'title');
  const clear = el('button', 'plain clear', 'Clear all', { type: 'button' });
  const close = el('button', 'plain close', '✕', { type: 'button', 'aria-label': 'Close' });
  title.append(el('strong', '', 'Featureflip'), clear, close);
  const filter = el('input', 'filter', '', { type: 'search', placeholder: 'Filter flags…', 'aria-label': 'Filter flags' });
  head.append(title, el('p', 'note', 'Overrides apply only in this tab.'), filter);
  const list = el('ul', 'list');
  const empty = el('p', 'empty');
  panel.append(head, list, empty);

  const launcher = el('button', 'launcher', '', { type: 'button', 'aria-expanded': 'false' });
  root.append(panel, launcher);

  const rows = new Map<string, Row>();

  const currentOverrides = () =>
    new Map(devtools.flags().flatMap((f) => (f.override ? [[f.key, f.override.value] as const] : [])));
  const actions = {
    override(key: string, value: unknown) {
      setOverrides(currentOverrides().set(key, value));
    },
    reset(key: string) {
      const overrides = currentOverrides();
      overrides.delete(key);
      setOverrides(overrides);
    },
  };

  /**
   * `sort` puts the rows back in order. Only opening the panel and filtering do
   * that: a row that moves while someone uses the list takes focus with it, and
   * slips out from under the pointer in the middle of a click.
   */
  function refresh(sort = false): void {
    const flags = devtools.flags().sort(compareFlags);
    const overridden = flags.filter((f) => f.override !== undefined).length;
    launcher.textContent = overridden === 0 ? '⚑ Flags' : `⚑ ${overridden} override${overridden === 1 ? '' : 's'}`;
    launcher.classList.toggle('active', overridden > 0);
    clear.disabled = overridden === 0;
    if (panel.hidden) return;

    const current = new Set(flags.map((f) => f.key));
    for (const [key, row] of rows) {
      if (current.has(key)) continue;
      row.remove();
      rows.delete(key);
    }

    const query = filter.value.trim().toLowerCase();
    let visible = 0;
    for (const flag of flags) {
      let row = rows.get(flag.key);
      if (row === undefined) {
        row = createRow(flag, actions);
        rows.set(flag.key, row);
        list.append(row.element);
      } else {
        row.update(flag);
        if (sort) list.append(row.element);
      }
      row.element.hidden = !flag.key.toLowerCase().includes(query);
      if (!row.element.hidden) visible++;
    }
    empty.hidden = visible > 0;
    empty.textContent = flags.length === 0 ? 'No flags have reached this browser yet.' : 'No flags match.';
  }

  function setOpen(open: boolean): void {
    panel.hidden = !open;
    launcher.setAttribute('aria-expanded', String(open));
    refresh(open);
    (open ? filter : launcher).focus();
  }

  launcher.addEventListener('click', () => setOpen(Boolean(panel.hidden)));
  close.addEventListener('click', () => setOpen(false));
  filter.addEventListener('input', () => refresh(true));
  clear.addEventListener('click', () => {
    setOverrides(new Map());
    for (const row of rows.values()) row.discardEdit();
    filter.focus(); // the button is disabled now, which would drop focus
  });
  panel.addEventListener('keydown', (event) => {
    if (event.key !== 'Escape' || event.isComposing) return;
    for (const row of rows.values()) row.discardEdit(); // or closing would apply it, on blur
    setOpen(false);
  });
  // The page sees these as coming from a plain <div>, so its own shortcut
  // handlers would not know that someone is typing.
  for (const type of ['keydown', 'keyup', 'keypress'] as const) {
    root.addEventListener(type, (event) => event.stopPropagation());
  }

  refresh();
  return { host, refresh: () => refresh() };
}
