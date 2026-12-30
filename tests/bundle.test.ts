// @vitest-environment node
import { afterEach, describe, expect, it, vi } from 'vitest';
import { resolve } from 'path';
import { build, type Rolldown } from 'vite';

// The README promises that an app built without the variable ships none of the
// toolbar. Build the demo, which mounts it the documented way, and look.

const demo = resolve(__dirname, '../demo');
/** Strings only the toolbar's own source contains. They survive minification. */
const MARKERS = ['data-featureflip-toolbar', 'featureflip.toolbar', 'Overrides apply only in this tab.'];

async function buildDemo(toolbar: string | undefined): Promise<string> {
  vi.stubEnv('VITE_FEATUREFLIP_TOOLBAR', toolbar);
  const result = (await build({
    root: demo,
    configFile: resolve(demo, 'vite.config.ts'),
    logLevel: 'silent',
    mode: 'production',
    build: { write: false },
  })) as Rolldown.RolldownOutput;
  return result.output.map((o) => (o.type === 'chunk' ? o.code : String(o.source))).join('\n');
}

describe('a production build', () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it.each([undefined, 'false'])('has no trace of the toolbar when the variable is %s', async (value) => {
    const output = await buildDemo(value);
    expect(output).toContain('Old checkout'); // it did build the app
    for (const marker of MARKERS) expect(output).not.toContain(marker);
  }, 60_000);

  it('has the toolbar when the variable is true', async () => {
    const output = await buildDemo('true');
    for (const marker of MARKERS) expect(output).toContain(marker);
  }, 60_000);
});
