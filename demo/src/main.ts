import { createElement as h, StrictMode, useEffect } from 'react';
import { createRoot } from 'react-dom/client';
import { FeatureflipProvider, useFeatureFlag, useFeatureflipClient } from '@featureflip/react';

/** The mounting pattern from the README. */
function Toolbar() {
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

function Page() {
  const checkout = useFeatureFlag('new-checkout', false);
  const banner = useFeatureFlag('banner-text', 'Welcome');
  return h('main', null,
    h('h1', null, banner),
    h('p', { id: 'checkout' }, checkout ? 'New checkout' : 'Old checkout'));
}

createRoot(document.getElementById('app')!).render(
  h(StrictMode, null,
    h(FeatureflipProvider, {
      clientKey: import.meta.env.VITE_FEATUREFLIP_CLIENT_KEY ?? 'your-client-sdk-key',
      baseUrl: import.meta.env.VITE_FEATUREFLIP_BASE_URL,
      context: { user_id: 'demo-user' },
      children: [h(Page, { key: 'page' }), h(Toolbar, { key: 'toolbar' })],
    })),
);
