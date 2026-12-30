import { expect, test, toolbar } from './fixtures';

test('an override applies to this tab, survives a reload, and resets', async ({ page, context }) => {
  await page.goto('/');
  const bar = toolbar(page);
  await expect(page.locator('#checkout')).toHaveText('Old checkout');

  await bar.open();
  await expect(bar.filter).toBeFocused();
  await bar.toggle('new-checkout').click();
  await expect(page.locator('#checkout')).toHaveText('New checkout');
  await expect(bar.launcher).toHaveText('⚑ 1 override');

  const other = await context.newPage();
  await other.goto('/');
  await expect(other.locator('h1')).toHaveText('Spring sale'); // the server's flags are in
  await expect(other.locator('#checkout')).toHaveText('Old checkout');
  await expect(toolbar(other).launcher).toHaveText('⚑ Flags');

  await page.reload();
  await expect(page.locator('#checkout')).toHaveText('New checkout');
  await expect(bar.launcher).toHaveText('⚑ 1 override');

  await bar.open();
  await bar.reset('new-checkout').click();
  await expect(page.locator('#checkout')).toHaveText('Old checkout');
  await expect(bar.toggle('new-checkout')).toBeFocused();
  await page.reload();
  await expect(page.locator('h1')).toHaveText('Spring sale');
  await expect(page.locator('#checkout')).toHaveText('Old checkout');
});

// Leaving a field applies it, between the press and the release of the click that left it.
// The list once re-sorted at that moment, so the release landed on another row.
test('clicking a switch straight after typing in a field does both', async ({ page }) => {
  await page.goto('/');
  const bar = toolbar(page);
  await bar.open();
  await bar.field('theme').fill('{"color":"blue"}');
  await bar.toggle('new-checkout').click();

  await expect(bar.toggle('new-checkout')).toHaveAttribute('aria-checked', 'true');
  await expect(page.locator('#checkout')).toHaveText('New checkout');
  await expect(bar.row('theme')).toContainText('overridden');
  await expect(bar.launcher).toHaveText('⚑ 2 overrides');
});

test('works from the keyboard, and Escape drops an unfinished edit', async ({ page }) => {
  await page.goto('/');
  const bar = toolbar(page);
  await bar.launcher.focus();
  await page.keyboard.press('Enter');
  await expect(bar.filter).toBeFocused();

  await bar.field('banner-text').fill('Hello');
  await page.keyboard.press('Enter');
  await expect(page.locator('h1')).toHaveText('Hello');

  await bar.field('banner-text').fill('Half-typed');
  await page.keyboard.press('Escape');
  await expect(bar.panel).toBeHidden();
  await expect(bar.launcher).toBeFocused();
  await expect(page.locator('h1')).toHaveText('Hello');

  await page.keyboard.press('Enter');
  await expect(bar.field('banner-text')).toHaveValue('Hello');
  await bar.clear.click();
  await expect(page.locator('h1')).toHaveText('Spring sale');
  await expect(bar.filter).toBeFocused();
});

test('server updates reach the page but not an override or a field in use', async ({ page, api }) => {
  await page.goto('/');
  const bar = toolbar(page);
  await bar.open();
  await bar.toggle('new-checkout').click();
  await bar.field('limit').fill('99');

  api.flags = { ...api.flags, 'new-checkout': false, 'banner-text': 'Summer sale', limit: 20 };
  await expect(page.locator('h1')).toHaveText('Summer sale');
  await expect(page.locator('#checkout')).toHaveText('New checkout');
  await expect(bar.field('limit')).toHaveValue('99');
  await expect(bar.field('limit')).toBeFocused();
});

// StrictMode closes the first client while its request is running. When that one was answered
// first, the provider took it as ready and the page stayed on its defaults.
test('StrictMode gets the server values and one toolbar', async ({ page, api }) => {
  // Never answer the stream: any event from it can re-render the page, which hides the bug.
  await page.route('**/api/v1/client/stream?*', () => {});
  api.flags['new-checkout'] = true;
  api.evaluateDelay = (nth) => (nth === 1 ? 0 : 500);
  await page.goto('/');
  await expect(page.locator('#checkout')).toHaveText('New checkout');
  await expect(page.locator('h1')).toHaveText('Spring sale');
  await expect(toolbar(page).host).toHaveCount(1);
});

test("the page's CSS cannot move, hide or restyle it", async ({ page }) => {
  await page.goto('/');
  const bar = toolbar(page);
  await expect(bar.launcher).toBeVisible();
  const before = await bar.launcher.boundingBox();

  await page.addStyleTag({
    content: `
      div, body > div { position: static; display: none; inset: 0; transform: scale(3); opacity: 0; font: 40px serif; }
      button { font-size: 60px; padding: 50px; }
      #app { display: block; opacity: 1; transform: none; }
    `,
  });
  await expect(page.locator('h1')).toHaveCSS('font-size', '80px'); // the page's rules are in effect
  await expect(bar.launcher).toBeVisible();
  await expect(bar.host).toHaveCSS('opacity', '1');
  expect(await bar.launcher.boundingBox()).toEqual(before);
  await bar.open();
  await expect(bar.panel).toBeInViewport({ ratio: 1 });
});

test('is styled under a strict content security policy, without violations', async ({ page }) => {
  await page.route('/', async (route) => {
    const response = await route.fetch();
    await route.fulfill({
      response,
      headers: { ...response.headers(), 'content-security-policy': "default-src 'self'" },
    });
  });
  await page.addInitScript(() => {
    const violations: string[] = [];
    Object.assign(window, { violations });
    document.addEventListener('securitypolicyviolation', (e) => violations.push(e.effectiveDirective));
  });
  const violations = () => page.evaluate(() => (window as unknown as { violations: string[] }).violations);

  await page.goto('/');
  const bar = toolbar(page);
  await bar.open();
  await bar.toggle('new-checkout').click();
  await expect(page.locator('#checkout')).toHaveText('New checkout');
  await expect(bar.host).toHaveCSS('position', 'fixed');
  await expect(bar.panel).toHaveCSS('border-radius', '10px');
  expect(await violations()).toEqual([]);

  // The policy was on: it blocks the <style> the toolbar avoids using.
  await page.evaluate(() => document.head.append(Object.assign(document.createElement('style'), { textContent: 'p{}' })));
  await expect.poll(violations).toHaveLength(1);
});
