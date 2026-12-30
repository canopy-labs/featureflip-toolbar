import type { DevtoolsFlag, FlagReadType } from '@featureflip/browser';
import { el } from './dom.js';

export interface RowActions {
  override(key: string, value: unknown): void;
  reset(key: string): void;
}

/** One flag in the panel. Updated in place, so a refresh never replaces a field someone is using. */
export interface Row {
  readonly element: HTMLLIElement;
  update(flag: DevtoolsFlag): void;
  /** Throw away an edit that has not been applied. */
  discardEdit(): void;
  /** Take the row out of the page, dropping any edit in progress. */
  remove(): void;
}

interface Control {
  element: HTMLElement;
  /** Show `value` (undefined when the flag has none). `force` also replaces an unapplied edit. */
  show(value: unknown, force: boolean): void;
  /** Take the control out of the page. Removing a focused field can fire its blur handler, which must not apply the edit. */
  remove(): void;
}

function typeOfValue(value: unknown): FlagReadType {
  const type = typeof value;
  return type === 'boolean' || type === 'string' || type === 'number' ? type : 'json';
}

/** The type to edit a flag as, or undefined when nothing says what it is. */
function editType(flag: DevtoolsFlag): FlagReadType | undefined {
  if (flag.server !== undefined) return typeOfValue(flag.server.value);
  if (flag.readAs !== undefined) return flag.readAs;
  return flag.override === undefined ? undefined : typeOfValue(flag.override.value);
}

function describe(value: unknown): string {
  if (typeof value === 'boolean') return value ? 'on' : 'off';
  const json = JSON.stringify(value) ?? String(value);
  return json.length > 60 ? `${json.slice(0, 60)}…` : json;
}

type Parsed = { value: unknown } | { error: string };

const FIELD_TYPES: Record<
  Exclude<FlagReadType, 'boolean'>,
  { format(value: unknown): string; parse(text: string): Parsed }
> = {
  string: { format: String, parse: (text) => ({ value: text }) },
  number: {
    format: String,
    parse: (text) => {
      const value = Number(text);
      return text.trim() !== '' && Number.isFinite(value) ? { value } : { error: 'Enter a number.' };
    },
  },
  json: {
    format: (value) => JSON.stringify(value, null, 2) ?? '',
    parse: (text) => {
      try {
        return { value: JSON.parse(text) as unknown };
      } catch {
        return { error: 'Enter valid JSON.' };
      }
    },
  },
};

function createSwitch(key: string, apply: (value: unknown) => void): Control {
  const button = el('button', '', '', { type: 'button', role: 'switch', 'aria-label': key, 'aria-checked': 'false' });
  button.addEventListener('click', () => apply(button.getAttribute('aria-checked') !== 'true'));
  return {
    element: button,
    show: (value) => button.setAttribute('aria-checked', String(value === true)),
    remove: () => button.remove(),
  };
}

/**
 * For a boolean flag that was not delivered. The page is serving its own
 * default, which the toolbar can't know, so a switch would show a guess.
 */
function createBooleanChoice(key: string, apply: (value: unknown) => void, reset: () => void): Control {
  const select = createSelect(key, [['', 'Not set'], ['true', 'On'], ['false', 'Off']]);
  select.addEventListener('change', () => (select.value === '' ? reset() : apply(select.value === 'true')));
  return {
    element: select,
    show: (value) => {
      select.value = typeof value === 'boolean' ? String(value) : '';
    },
    remove: () => select.remove(),
  };
}

function createSelect(label: string, options: Array<[value: string, text: string]>): HTMLSelectElement {
  const select = el('select', '', '', { 'aria-label': label });
  for (const [value, text] of options) select.append(el('option', '', text, { value }));
  return select;
}

function createField(
  key: string,
  type: Exclude<FlagReadType, 'boolean'>,
  apply: (value: unknown) => void,
  error: HTMLElement,
): Control {
  const { format, parse } = FIELD_TYPES[type];
  const input = type === 'json'
    ? el('textarea', 'field', '', { 'aria-label': `${key} (JSON, Ctrl+Enter to apply)`, title: 'Ctrl+Enter or ⌘+Enter to apply', spellcheck: 'false' })
    : el('input', 'field', '', { type: 'text', 'aria-label': key, ...(type === 'number' ? { inputmode: 'decimal' } : {}) });
  /** The text last shown for the flag's value; anything else in the field is an unapplied edit. */
  let shown = '';
  let hasValue = false;
  let removed = false;
  input.setAttribute('aria-describedby', error.id);

  const setError = (message: string) => {
    if (message) input.setAttribute('aria-invalid', 'true');
    else input.removeAttribute('aria-invalid');
    error.textContent = message;
  };

  const commit = (confirmed: boolean) => {
    if (removed) return;
    // Enter on an empty field is how a flag without a value is set to ''.
    if (input.value === shown && (hasValue || !confirmed)) return setError('');
    const parsed = parse(input.value);
    if ('error' in parsed) return setError(parsed.error);
    setError('');
    shown = input.value;
    apply(parsed.value);
  };

  input.addEventListener('blur', () => commit(false));
  input.addEventListener('keydown', (event) => {
    const e = event as KeyboardEvent;
    // Safari reports the Enter that confirms an IME composition only through keyCode 229.
    if (e.key !== 'Enter' || e.isComposing || e.keyCode === 229 || (type === 'json' && !e.ctrlKey && !e.metaKey)) return;
    e.preventDefault();
    commit(true);
  });

  return {
    element: input,
    show(value, force) {
      hasValue = value !== undefined;
      const text = value === undefined ? '' : format(value);
      if (!force && input.value !== shown) return;
      if (force) setError('');
      // Setting an unchanged value would still move the caret.
      if (input.value !== text) input.value = text;
      shown = text;
    },
    remove() {
      removed = true;
      input.remove();
    },
  };
}

function createPicker(key: string, pick: (type: FlagReadType) => void): Control {
  const select = createSelect(`Type of ${key}`, [
    ['', 'Choose type…'], ['boolean', 'Boolean'], ['string', 'String'], ['number', 'Number'], ['json', 'JSON'],
  ]);
  select.addEventListener('change', () => {
    if (select.value) pick(select.value as FlagReadType);
  });
  return { element: select, show: () => {}, remove: () => select.remove() };
}

let rowCount = 0;

export function createRow(initial: DevtoolsFlag, actions: RowActions): Row {
  const { key } = initial;
  const element = el('li', 'row');
  element.dataset.flag = key;
  const main = el('div', 'main');
  main.append(el('span', 'key', key));
  const meta = el('div', 'meta');
  const status = el('span');
  const error = el('p', 'error', '', { role: 'status', id: `error-${++rowCount}` });
  element.append(main, meta, error);
  meta.append(status);

  let flag = initial;
  let picked: FlagReadType | undefined;
  let controlType: FlagReadType | 'undelivered-boolean' | 'unknown' | undefined;
  let control: Control | undefined;
  let reset: HTMLButtonElement | undefined;

  const apply = (value: unknown) => actions.override(key, value);

  const syncControl = () => {
    const base = editType(flag) ?? picked ?? 'unknown';
    const type = base === 'boolean' && flag.server === undefined ? 'undelivered-boolean' : base;
    if (type === controlType) return;
    controlType = type;
    error.textContent = '';
    control?.remove();
    if (type === 'unknown') {
      control = createPicker(key, (choice) => {
        picked = choice;
        update(flag);
        control?.element.focus();
      });
    } else if (type === 'undelivered-boolean') {
      control = createBooleanChoice(key, apply, () => actions.reset(key));
    } else if (type === 'boolean') {
      control = createSwitch(key, apply);
    } else {
      control = createField(key, type, apply, error);
    }
    main.append(control.element);
  };

  const effective = () => (flag.override ?? flag.server)?.value;

  function update(next: DevtoolsFlag): void {
    flag = next;
    syncControl();
    control!.show(effective(), false);

    const { server, override } = flag;
    element.classList.toggle('overridden', override !== undefined);
    if (override === undefined) {
      status.textContent = server === undefined ? 'not delivered to this browser' : server.reason;
    } else {
      status.textContent = `overridden · ${server === undefined ? 'not delivered to this browser' : `server: ${describe(server.value)}`}`;
    }

    if (override !== undefined && reset === undefined) {
      reset = el('button', 'reset', 'Reset', { type: 'button', 'aria-label': `Reset ${key}` });
      reset.addEventListener('click', () => {
        actions.reset(key);
        control!.show(effective(), true);
        control!.element.focus(); // the button that had focus is gone
      });
      meta.append(reset);
    } else if (override === undefined) {
      reset?.remove();
      reset = undefined;
    }
  }

  update(initial);
  return {
    element,
    update,
    discardEdit: () => control!.show(effective(), true),
    remove() {
      control!.remove();
      element.remove();
    },
  };
}
