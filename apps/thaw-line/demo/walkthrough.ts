import type { DemoScript } from '@x10/shared/demo';

export const script: DemoScript = {
  title: 'Thaw Line — Frozen-Pipe Risk',
  scenes: [
    {
      id: 'step-1',
      say: ['When offices close for the holiday and thermostats drop to five degrees, pipes quietly freeze before anyone returns.'],
      run: async (h) => {
        const page = h.page;
        await h.goto('/');
        await page.waitForSelector('[data-testid="plumbing-blueprint-svg"]');
      },
    },
    {
      id: 'step-2',
      say: ['Thaw Line models every pipe run in a building on an isometric blueprint, showing frost creeping from exposed ends.'],
      run: async (h) => {
      },
    },
    {
      id: 'step-3',
      say: ['Switch to the Ice fraction lens to see which runs cross sixty percent ice and enter burst risk.'],
      run: async (h) => {
        const page = h.page;
        await h.click(page.getByRole('radiogroup', { name: 'Lens' }).getByRole('radio', { name: /Ice fraction/ }));
      },
    },
    {
      id: 'step-4',
      say: ['The Today panel ranks pipes reaching burst risk, occupied buildings, and silent sensors.'],
      run: async (h) => {
        const page = h.page;
        await h.click(page.getByRole('button', { name: /North Roof Parapet Feed reaches burst risk/ }));
      },
    },
    {
      id: 'step-5',
      say: ['Preview a trickle drip or heat trace right on the blueprint before logging the field action.'],
      run: async (h) => {
        const page = h.page;
        await h.click(page.getByRole('button', { name: 'heat-trace' }));
      },
    },
    {
      id: 'step-6',
      say: ['Switch between Manager and Technician views with a single click.'],
      run: async (h) => {
        const page = h.page;
        await h.click(page.getByRole('radio', { name: 'Technician' }));
      },
    },
    {
      id: 'step-7',
      say: ['In Thermowell, golden-section calibration fits each pipe loss factor directly to surface sensor readings.'],
      run: async (h) => {
        const page = h.page;
        await h.goto('/thermowell');
        await h.click(page.getByRole('button', { name: 'Fit k' }).first());
      },
    },
    {
      id: 'step-8',
      say: ['On the Closure sheet, signing off a building with unprotected burst-risk pipes is blocked without an admin reason of thirty characters or more.'],
      run: async (h) => {
        const page = h.page;
        await h.goto('/closure');
        await h.click(page.getByRole('button', { name: /Sign off building/ }));
      },
    },
  ],
};
