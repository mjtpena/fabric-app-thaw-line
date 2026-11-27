/**
 * App configuration. No React imports here: tools/seed-fabric.mjs loads this file in Node to export seed rows.
 */
import type { Persona } from '@x10/shared/identity';
import type { AppConfig } from '@x10/shared/runtime';

import { defs, type Schema } from './model';
import { seed } from './seed';

export const personas: Persona[] = [
  { sub: 'demo-admin', name: 'Maren Lindqvist', email: 'maren@example.com', isAdmin: true, role: 'Facilities Manager' },
  { sub: 'demo-tech', name: 'Devon Brooks', email: 'devon@example.com', isAdmin: false, role: 'Facilities Technician' },
];

export const config: AppConfig<Schema> = {
  appId: 'thaw-line',
  title: 'Thaw Line',
  tagline: 'Frozen-pipe risk & holiday closure',
  accent: 'frost',
  logoPaths: [
    'M4 16h10a3 3 0 0 0 3-3V5',
    'M17 5h3',
    'M7 16v3',
    'M12 10l2-2m0 0l2 2m-2-2v5',
  ],
  defs,
  personas,
  seed,
  nav: [
    { to: '/', label: 'Blueprint', end: true },
    { to: '/stopcock', label: 'Stopcock' },
    { to: '/lagging', label: 'Lagging log' },
    { to: '/thermowell', label: 'Thermowell' },
    { to: '/frost-watch', label: 'Frost watch' },
    { to: '/closure', label: 'Closure sheet' },
    { to: '/about', label: 'About' },
  ],
};
