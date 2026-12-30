# @featureflip/toolbar

A developer toolbar for [Featureflip](https://featureflip.io). It lists the flags on the page and lets you override them in your own browser, so you can check a feature without changing its targeting for anyone else.

- Overrides apply only in the current tab. They survive a reload and clear in one click.
- Overridden reads are not counted in your flag's analytics.
- The toolbar makes no network requests and needs no extra credentials.

## Installation

```bash
npm install @featureflip/toolbar
```

It works with `@featureflip/browser` 2.21.0 or newer, on its own or through `@featureflip/react`.

## Usage

Load the toolbar with a conditional `import()`, controlled by a variable you set only for the builds that should have it. Your bundler then drops the import everywhere else, and production ships none of the toolbar's code. Keep the `import()` inside the `if`, as below: some bundlers keep an import that follows an early `return`.

Don't rely on `import.meta.env.DEV` or `NODE_ENV` if you also want the toolbar in preview deployments: those are production builds.

### Browser

```ts
import { FeatureflipClient } from '@featureflip/browser';

const client = FeatureflipClient.get({ clientKey: 'your-client-sdk-key' });

if (import.meta.env.VITE_FEATUREFLIP_TOOLBAR === 'true') {
  const { mountToolbar } = await import('@featureflip/toolbar');
  mountToolbar(client);
}

await client.initialize();
```

Mounting before you render, as here, applies saved overrides from the first read. If you mount later, the page can briefly show the real values after a reload.

### React

```tsx
import { useEffect } from 'react';
import { useFeatureflipClient } from '@featureflip/react';

export function FeatureflipToolbar() {
  const client = useFeatureflipClient();

  useEffect(() => {
    let cancelled = false;
    let unmount: (() => void) | undefined;
    if (import.meta.env.VITE_FEATUREFLIP_TOOLBAR === 'true') {
      void import('@featureflip/toolbar').then(({ mountToolbar }) => {
        if (!cancelled) unmount = mountToolbar(client);
      });
    }
    return () => {
      cancelled = true;
      unmount?.();
    };
  }, [client]);

  return null;
}
```

Render `<FeatureflipToolbar />` anywhere inside your `<FeatureflipProvider>`.

### Next.js

Use the React component above in a file marked `'use client'`, and test `process.env.NEXT_PUBLIC_FEATUREFLIP_TOOLBAR === 'true'` instead. Next.js replaces that variable at build time only if it has a value, so give it one in every build, or production keeps an unused toolbar chunk:

```js
// next.config.js
module.exports = {
  env: {
    NEXT_PUBLIC_FEATUREFLIP_TOOLBAR: process.env.NEXT_PUBLIC_FEATUREFLIP_TOOLBAR ?? 'false',
  },
};
```

## What you can override

The browser receives only the value each flag serves, not its other variations. Boolean flags get a switch. For string, number and JSON flags you type the value: press Enter to apply it, or Ctrl+Enter (Cmd+Enter on a Mac) for JSON.

A flag marked "not delivered to this browser" was read by your code but not sent by Featureflip. Usually it doesn't exist yet or isn't available to client-side SDKs. You can override it too.

## API

### `mountToolbar(client, options?)`

Shows the toolbar and applies the overrides saved in this tab. Returns a function that removes it and restores the real values.

| Option | Type | Default | Description |
|---|---|---|---|
| `position` | `'bottom-right' \| 'bottom-left'` | `'bottom-right'` | Where the toolbar sits. |

If you use [inspectors](https://featureflip.io/docs/guides/analytics-integration/) to forward evaluations, skip events whose `reason` is `override`.

## License

Apache-2.0
