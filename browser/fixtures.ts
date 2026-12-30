import { test as base, type BrowserContext, type Locator, type Page } from '@playwright/test';

export { expect } from '@playwright/test';

/** The Evaluation API as every tab of one test sees it. */
export interface MockApi {
  /** What the server sends. Change it and connected tabs get it with their next stream snapshot. */
  flags: Record<string, unknown>;
  /** Hold back the nth evaluate response (from 1). */
  evaluateDelay: (nth: number) => number;
}

async function mockApi(context: BrowserContext): Promise<MockApi> {
  const api: MockApi = {
    flags: { 'new-checkout': false, 'banner-text': 'Spring sale', limit: 10, theme: { color: 'red' } },
    evaluateDelay: () => 0,
  };
  const flags = () =>
    Object.fromEntries(
      Object.entries(api.flags).map(([key, value]) => [key, { value, variation: 'v', reason: 'fallthrough' }]),
    );

  let evaluations = 0;
  await context.route('**/api/v1/client/evaluate', async (route) => {
    const delay = api.evaluateDelay(++evaluations);
    if (delay > 0) await new Promise((resolve) => setTimeout(resolve, delay));
    await route.fulfill({ json: { flags: flags() } });
  });
  // The response ends after one snapshot, so the SDK reconnects about once a second and
  // each test also runs with updates arriving while it uses the toolbar.
  await context.route('**/api/v1/client/stream?*', (route) =>
    route.fulfill({
      contentType: 'text/event-stream',
      body: `event: flags-updated\ndata: ${JSON.stringify({ full: true, flags: flags() })}\n\n`,
    }),
  );
  await context.route('**/api/v1/client/events', (route) => route.fulfill({ status: 202 }));
  return api;
}

/** The toolbar in one tab. Playwright's locators reach into its open shadow root. */
export function toolbar(page: Page) {
  const host = page.locator('[data-featureflip-toolbar]');
  const row = (key: string): Locator => host.locator(`.row[data-flag="${key}"]`);
  return {
    host,
    launcher: host.locator('.launcher'),
    panel: host.locator('.panel'),
    filter: host.getByLabel('Filter flags'),
    clear: host.getByRole('button', { name: 'Clear all' }),
    row,
    toggle: (key: string) => row(key).getByRole('switch'),
    field: (key: string) => row(key).locator('.field'),
    reset: (key: string) => row(key).getByRole('button', { name: `Reset ${key}` }),
    async open() {
      await host.locator('.launcher').click();
    },
  };
}

export const test = base.extend<{ api: MockApi }>({
  api: [async ({ context }, use) => use(await mockApi(context)), { auto: true }],
});
