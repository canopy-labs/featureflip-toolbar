import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { FeatureflipClient } from '@featureflip/browser';
import { mountToolbar } from '../src/index.js';

const STORAGE_KEY = 'featureflip.toolbar';
const FLAGS = {
  'new-checkout': false,
  banner: 'Spring sale',
  limit: 10,
  theme: { color: 'red' },
};

let client: FeatureflipClient;
let unmount: () => void;

const host = () => document.querySelector<HTMLElement>('[data-featureflip-toolbar]');
const root = () => host()!.shadowRoot!;
const $ = <T extends Element = HTMLElement>(sel: string) => root().querySelector<T>(sel)!;
const launcher = () => $<HTMLButtonElement>('.launcher');
const panel = () => $<HTMLElement>('.panel');
const row = (key: string) =>
  [...root().querySelectorAll<HTMLElement>('.row')].find((r) => r.dataset.flag === key)!;
const field = (key: string) => row(key).querySelector<HTMLInputElement | HTMLTextAreaElement>('.field')!;
const toggle = (key: string) => row(key).querySelector<HTMLButtonElement>('[role=switch]')!;
const keys = () =>
  [...root().querySelectorAll<HTMLElement>('.row')].filter((r) => !r.hidden).map((r) => r.dataset.flag);
const press = (el: Element, key: string, init: KeyboardEventInit = {}) =>
  el.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, composed: true, cancelable: true, ...init }));
const type = (key: string, text: string, commit = 'Enter', init: KeyboardEventInit = {}) => {
  const input = field(key);
  input.focus();
  input.value = text;
  input.dispatchEvent(new Event('input', { bubbles: true }));
  press(input, commit, init);
};
const flush = () => Promise.resolve();
const stored = () => JSON.parse(sessionStorage.getItem(STORAGE_KEY) ?? 'null');

function open(c = client) {
  unmount = mountToolbar(c);
  launcher().click();
}

beforeEach(() => {
  sessionStorage.clear();
  client = FeatureflipClient.forTesting(FLAGS);
  unmount = () => {};
});
afterEach(() => {
  unmount();
  client.close();
  vi.restoreAllMocks();
});

describe('overriding', () => {
  it('switches a boolean, shows what the server sent, and resets', () => {
    open();
    expect(toggle('new-checkout').getAttribute('aria-checked')).toBe('false');
    toggle('new-checkout').click();
    expect(client.boolVariation('new-checkout', false)).toBe(true);
    expect(toggle('new-checkout').getAttribute('aria-checked')).toBe('true');
    expect(row('new-checkout').textContent).toContain('server: off');
    expect(launcher().textContent).toContain('1');

    row('new-checkout').querySelector<HTMLButtonElement>('.reset')!.click();
    expect(client.boolVariation('new-checkout', true)).toBe(false);
    expect(row('new-checkout').textContent).not.toContain('server:');
  });

  it('applies text, number and JSON input', () => {
    open();
    type('banner', '');
    type('limit', '0');
    type('theme', '{"color":"blue"}', 'Enter', { ctrlKey: true });
    expect(client.stringVariation('banner', 'd')).toBe('');
    expect(client.numberVariation('limit', 5)).toBe(0);
    expect(client.jsonVariation('theme', {})).toEqual({ color: 'blue' });
  });

  it('plain Enter in a JSON field is a newline, not a commit', () => {
    open();
    type('theme', '{"color":"blue"}');
    expect(client.jsonVariation('theme', {})).toEqual({ color: 'red' });
  });

  it('applies on blur, and leaving an untouched field changes nothing', () => {
    open();
    field('banner').focus();
    field('banner').blur();
    expect(client.flagDetail('banner')?.reason).toBe('test');
    field('banner').focus();
    field('banner').value = 'Sale';
    field('banner').blur();
    expect(client.stringVariation('banner', '')).toBe('Sale');
  });

  it.each([
    ['limit', '', {}],
    ['limit', 'abc', {}],
    ['limit', 'Infinity', {}],
    ['theme', '{oops', { metaKey: true }],
  ])('rejects %s = %j with a message and keeps the text', (key, text, init) => {
    open();
    type(key, text, 'Enter', init);
    expect(client.flagDetail(key)?.reason).toBe('test');
    expect(field(key).getAttribute('aria-invalid')).toBe('true');
    expect(row(key).querySelector('.error')!.textContent).not.toBe('');
    expect(field(key).value).toBe(text);
    type(key, key === 'limit' ? '7' : '{}', 'Enter', { ctrlKey: true });
    expect(field(key).hasAttribute('aria-invalid')).toBe(false);
  });

  it('can set JSON null, and counts it as an override', () => {
    open();
    type('theme', 'null', 'Enter', { ctrlKey: true });
    expect(client.jsonVariation('theme', { d: 1 })).toBeNull();
    expect(row('theme').querySelector('.reset')).not.toBeNull();
    expect(field('theme').value).toBe('null');
  });

  it('clears everything in one click', () => {
    open();
    toggle('new-checkout').click();
    type('limit', '99');
    $<HTMLButtonElement>('.clear').click();
    expect(client.boolVariation('new-checkout', true)).toBe(false);
    expect(client.numberVariation('limit', 0)).toBe(10);
    expect(field('limit').value).toBe('10');
    expect(sessionStorage.getItem(STORAGE_KEY)).toBeNull();
    expect($<HTMLButtonElement>('.clear').disabled).toBe(true);
  });

  it('offers a flag the page read but was not sent, using the type it was read as', async () => {
    open();
    client.boolVariation('unreleased', false);
    await flush();
    expect(row('unreleased').textContent).toContain('not delivered to this browser');
    const choice = () => row('unreleased').querySelector('select')!;
    expect(choice().value).toBe(''); // no server value, and the page's default is unknown
    const choose = (value: string) => {
      choice().value = value;
      choice().dispatchEvent(new Event('change', { bubbles: true }));
    };
    choose('false');
    expect(client.boolVariation('unreleased', true)).toBe(false);
    choose('true');
    expect(client.boolVariation('unreleased', false)).toBe(true);
    choose('');
    expect(client.flagDetail('unreleased')).toBeUndefined();
  });

  it('can set a flag that was not delivered to an empty string, but not just by passing through', async () => {
    open();
    client.stringVariation('unreleased', 'd');
    await flush();
    field('unreleased').focus();
    field('unreleased').blur();
    expect(client.flagDetail('unreleased')).toBeUndefined();
    type('unreleased', '');
    expect(client.stringVariation('unreleased', 'd')).toBe('');
  });

  it('drops an unfinished edit when its flag goes away', async () => {
    open();
    client.devtools().setOverrides({ gone: 'x' });
    await flush();
    const input = field('gone');
    input.focus();
    input.value = 'half typ';
    client.devtools().setOverrides({});
    await flush();
    expect(input.isConnected).toBe(false);
    input.dispatchEvent(new Event('blur')); // Chrome fires this on removal; jsdom does not
    expect(client.flagDetail('gone')).toBeUndefined();
  });

  it.each([{ isComposing: true }, { keyCode: 229 }])('Enter that confirms an IME composition does not apply (%j)', (init) => {
    open();
    type('banner', 'にほん', 'Enter', init);
    expect(client.flagDetail('banner')?.reason).toBe('test');
  });

  it('asks for a type when it cannot be known', async () => {
    open();
    client.flagDetail('mystery');
    await flush();
    const picker = row('mystery').querySelector('select')!;
    picker.value = 'number';
    picker.dispatchEvent(new Event('change', { bubbles: true }));
    type('mystery', '5');
    expect(client.numberVariation('mystery', 0)).toBe(5);
  });
});

describe('storage', () => {
  it('restores overrides on the next mount, before the toolbar is opened', () => {
    open();
    toggle('new-checkout').click();
    unmount();
    expect(client.boolVariation('new-checkout', true)).toBe(false); // unmounted: real values
    unmount = mountToolbar(client);
    expect(client.boolVariation('new-checkout', false)).toBe(true);
  });

  it('stores no client key, and keeps the overrides of other clients', () => {
    sessionStorage.setItem(STORAGE_KEY, JSON.stringify({ version: 1, overrides: { other: { x: 1 } } }));
    open();
    toggle('new-checkout').click();
    expect(stored()).toEqual({
      version: 1,
      overrides: { other: { x: 1 }, [client.devtools().id]: { 'new-checkout': true } },
    });
    expect(sessionStorage.getItem(STORAGE_KEY)).not.toContain('test-key');
  });

  it.each(['{', 'null', '[]', '{"version":2,"overrides":{}}', '{"version":1,"overrides":5}'])(
    'ignores a stored value it did not write: %s',
    (raw) => {
      sessionStorage.setItem(STORAGE_KEY, raw);
      open();
      toggle('new-checkout').click();
      expect(client.boolVariation('new-checkout', false)).toBe(true);
      expect(stored().overrides[client.devtools().id]).toEqual({ 'new-checkout': true });
    },
  );

  it('still overrides when storage is blocked', () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => { throw new Error('blocked'); });
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new Error('blocked'); });
    open();
    toggle('new-checkout').click();
    expect(client.boolVariation('new-checkout', false)).toBe(true);
  });
});

describe('panel', () => {
  it('starts collapsed', () => {
    unmount = mountToolbar(client);
    expect(panel().hidden).toBe(true);
    expect(launcher().getAttribute('aria-expanded')).toBe('false');
  });

  it('lists overridden flags first, then read ones, then the rest', () => {
    const { id } = client.devtools();
    client.numberVariation('limit', 0);
    sessionStorage.setItem(STORAGE_KEY, JSON.stringify({ version: 1, overrides: { [id]: { theme: {} } } }));
    open();
    expect(keys()).toEqual(['theme', 'limit', 'banner', 'new-checkout']);
  });

  it('keeps rows where they are while open, and sorts again on the next open', () => {
    // Otherwise leaving a field by clicking a switch moves the switch from
    // under the pointer between mousedown and mouseup, and the click is lost.
    open();
    const before = keys();
    field('theme').focus();
    field('theme').value = '{}';
    field('theme').blur();
    toggle('new-checkout').click();
    expect(keys()).toEqual(before);
    launcher().click();
    launcher().click();
    expect(keys().slice(0, 2)).toEqual(['new-checkout', 'theme']);
  });

  it('ties an error message to its field', () => {
    open();
    type('limit', 'abc');
    const id = field('limit').getAttribute('aria-describedby')!;
    expect(root().getElementById(id)!.textContent).toBe('Enter a number.');
  });

  it('a click that focuses nothing still leaves Escape working', () => {
    open(); // Safari does not focus a clicked button; the panel takes focus instead
    panel().focus();
    expect(root().activeElement).toBe(panel());
    press(panel(), 'Escape');
    expect(panel().hidden).toBe(true);
  });

  it('filters by key, ignoring case', () => {
    open();
    const filter = $<HTMLInputElement>('.filter');
    filter.value = 'CHECK';
    filter.dispatchEvent(new Event('input', { bubbles: true }));
    expect(keys()).toEqual(['new-checkout']);
    filter.value = 'zzz';
    filter.dispatchEvent(new Event('input', { bubbles: true }));
    expect($('.empty').hidden).toBe(false);
  });

  it('a refresh keeps the field being typed in, its text and its focus', async () => {
    open();
    const input = field('banner');
    input.focus();
    input.value = 'half typ';
    client.boolVariation('new-checkout', false);
    client.devtools().setOverrides({ limit: 3 });
    await flush();
    expect(field('banner')).toBe(input);
    expect(input.value).toBe('half typ');
    expect(root().activeElement).toBe(input);
    expect(field('limit').value).toBe('3');
  });

  it('Escape drops an unfinished edit, closes, and returns focus to the launcher', () => {
    open();
    field('banner').focus();
    field('banner').value = 'half typ';
    press(field('banner'), 'Escape');
    expect(panel().hidden).toBe(true);
    expect(root().activeElement).toBe(launcher());
    expect(client.flagDetail('banner')?.reason).toBe('test');
  });

  it('typing in the panel does not trigger the page\'s own shortcuts', () => {
    open();
    const onKey = vi.fn();
    document.addEventListener('keydown', onKey);
    press(field('banner'), 'k');
    document.removeEventListener('keydown', onKey);
    expect(onKey).not.toHaveBeenCalled();
  });

  it('renders a hostile flag key and value as text', () => {
    const evil = '<img src=x onerror=alert(1)>';
    client.close();
    client = FeatureflipClient.forTesting({ [evil]: evil });
    open();
    expect(root().querySelector('img')).toBeNull();
    expect(row(evil).textContent).toContain(evil);
  });

  it('gives every control an accessible name', () => {
    open();
    for (const el of root().querySelectorAll('button, input, textarea, select')) {
      expect(el.getAttribute('aria-label') || el.textContent?.trim()).toBeTruthy();
    }
  });

  it('can sit on the left', () => {
    unmount = mountToolbar(client, { position: 'bottom-left' });
    expect(host()!.dataset.position).toBe('bottom-left');
  });
});

describe('mounting', () => {
  it('unmount removes the element and is safe to call twice', () => {
    open();
    unmount();
    unmount();
    expect(host()).toBeNull();
  });

  it('a blur caused by the removal itself does not apply the edit', () => {
    open();
    const input = field('banner');
    input.focus();
    input.value = 'half typ';
    unmount();
    input.dispatchEvent(new Event('blur')); // Chrome fires this on removal; jsdom does not
    expect(client.flagDetail('banner')?.reason).toBe('test');
    expect(sessionStorage.getItem(STORAGE_KEY)).toBeNull();
  });

  it('warns on a second mount and leaves the first working', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    open();
    const second = mountToolbar(client);
    expect(warn).toHaveBeenCalledTimes(1);
    second();
    expect(document.querySelectorAll('[data-featureflip-toolbar]')).toHaveLength(1);
  });

  it('gives each client on the page its own spot', () => {
    unmount = mountToolbar(client);
    const other = FeatureflipClient.forTesting({});
    const left = FeatureflipClient.forTesting({});
    const slots = () => [...document.querySelectorAll<HTMLElement>('[data-featureflip-toolbar]')]
      .map((h) => h.style.getPropertyValue('--slot'));
    const unmountOther = mountToolbar(other);
    const unmountLeft = mountToolbar(left, { position: 'bottom-left' });
    expect(slots()).toEqual(['0', '1', '0']);
    unmount();
    unmount = mountToolbar(client);
    expect(slots().sort()).toEqual(['0', '0', '1']);
    unmountOther();
    unmountLeft();
  });

  it('does nothing, quietly, for a closed client', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    client.close();
    mountToolbar(client)();
    expect(host()).toBeNull();
    expect(warn).not.toHaveBeenCalled();
  });

  it('removes itself when the client closes', async () => {
    open();
    client.close();
    await flush();
    expect(host()).toBeNull();
  });

  it('names the version it needs when the browser SDK is too old', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    mountToolbar({} as FeatureflipClient)();
    expect(warn.mock.calls[0][0]).toContain('2.21.0');
    expect(host()).toBeNull();
  });

  it('does nothing without a document', () => {
    vi.stubGlobal('document', undefined);
    try {
      expect(() => mountToolbar(client)()).not.toThrow();
    } finally {
      vi.unstubAllGlobals();
    }
    expect(client.flagDetail('banner')?.reason).toBe('test');
  });
});
