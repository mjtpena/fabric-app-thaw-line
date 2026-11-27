import type { DataStore } from '@x10/shared/data';
import type { SeedContext } from '@x10/shared/runtime';

import { effectiveAmbientC, stepTemperature, timeConstantSec } from './domain/thermal';
import type { PipeExposure, PipeInsulation, PipeMaterial, Schema } from './model';

function makeRng(seedNum: number): () => number {
  let s = seedNum >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 0xffffffff;
  };
}

function addHoursIso(base: Date, hours: number): string {
  return new Date(base.getTime() + hours * 3600_000).toISOString();
}

export async function seed(store: DataStore<Schema>, ctx: SeedContext): Promise<void> {
  const [admin, tech] = ctx.people;
  const rng = makeRng(10072026);
  const now = new Date(ctx.now);
  now.setMinutes(0, 0, 0);

  const buildingsRepo = store.repo('Building');
  const pipesRepo = store.repo('Pipe');
  const hoursRepo = store.repo('SiteHour');
  const readingsRepo = store.repo('SensorReading');
  const actionsRepo = store.repo('ProtectiveAction');

  // 3 buildings (North Annex is vacant at 5 °C setback)
  const northAnnex = await buildingsRepo.create({
    name: 'North Annex',
    site: 'North Ridge',
    occupied: false,
    setbackC: 5,
    closedForHoliday: false,
    closureReason: null,
    closedBy: null,
    closedAt: null,
    createdBy: admin.sub,
  });

  const foundryEast = await buildingsRepo.create({
    name: 'Foundry East',
    site: 'North Ridge',
    occupied: true,
    setbackC: 7,
    closedForHoliday: false,
    closureReason: null,
    closedBy: null,
    closedAt: null,
    createdBy: admin.sub,
  });

  const riverDepot = await buildingsRepo.create({
    name: 'River Depot',
    site: 'River Valley',
    occupied: false,
    setbackC: 6,
    closedForHoliday: false,
    closureReason: null,
    closedBy: null,
    closedAt: null,
    createdBy: tech.sub,
  });

  // 48-hour forecast per site with a -14 °C night
  const northHours: { hour: string; tempC: number; windKmh: number }[] = [];
  for (let h = 0; h < 48; h++) {
    const iso = addHoursIso(now, h);
    // Diurnal wave dropping to -14 °C around hour 14 and hour 38
    const wave = Math.cos(((h - 2) / 24) * Math.PI * 2);
    const tempNorth = Number((-6.5 + wave * 7.5).toFixed(1)); // range +1.0 to -14.0 °C
    const windNorth = Number((14 + (rng() * 14)).toFixed(1));
    northHours.push({ hour: iso, tempC: tempNorth, windKmh: windNorth });
    await hoursRepo.create({
      site: 'North Ridge',
      hour: iso,
      tempC: tempNorth,
      windKmh: windNorth,
      createdBy: admin.sub,
    });

    const tempValley = Number((-4.5 + wave * 6.5).toFixed(1));
    const windValley = Number((10 + rng() * 10).toFixed(1));
    await hoursRepo.create({
      site: 'River Valley',
      hour: iso,
      tempC: tempValley,
      windKmh: windValley,
      createdBy: tech.sub,
    });
  }

  // 40 pipes across 3 buildings
  const northSpecs: Array<{
    label: string;
    material: PipeMaterial;
    diameterMm: number;
    insulation: PipeInsulation;
    exposure: PipeExposure;
    lengthM: number;
    exposedFraction: number;
    flowing: boolean;
    floor: number;
  }> = [
    // 4 guaranteed burst-risk pipes in vacant North Annex (unprotected)
    { label: 'North Roof Parapet Feed', material: 'copper', diameterMm: 15, insulation: 'none', exposure: 'exterior', lengthM: 11, exposedFraction: 0.9, flowing: false, floor: 3 },
    { label: 'Loading Bay Hose Bib', material: 'copper', diameterMm: 15, insulation: 'none', exposure: 'exterior', lengthM: 8.5, exposedFraction: 0.85, flowing: false, floor: 1 },
    { label: 'West Crawlspace Branch', material: 'steel', diameterMm: 22, insulation: 'none', exposure: 'crawlspace', lengthM: 14, exposedFraction: 0.75, flowing: false, floor: 0 },
    { label: 'Stairwell Wall-Cavity Riser', material: 'copper', diameterMm: 15, insulation: 'none', exposure: 'wall-cavity', lengthM: 9.5, exposedFraction: 0.65, flowing: false, floor: 2 },
    // 2 pipes that will get logged protective actions (drip + drain)
    { label: 'South Loading Dock Line', material: 'copper', diameterMm: 22, insulation: 'none', exposure: 'exterior', lengthM: 10, exposedFraction: 0.8, flowing: false, floor: 1 },
    { label: 'Courtyard Irrigation Main', material: 'pex', diameterMm: 22, insulation: 'none', exposure: 'exterior', lengthM: 16, exposedFraction: 0.95, flowing: false, floor: 0 },
    // Heat-trace and foam insulated pipes
    { label: 'Roof Chiller Makeup', material: 'steel', diameterMm: 28, insulation: 'heat-trace', exposure: 'exterior', lengthM: 18, exposedFraction: 0.9, flowing: false, floor: 3 },
    { label: 'East Cavity Supply', material: 'pex', diameterMm: 22, insulation: 'foam', exposure: 'wall-cavity', lengthM: 12, exposedFraction: 0.5, flowing: false, floor: 2 },
    { label: 'Basement Boiler Return', material: 'steel', diameterMm: 32, insulation: 'foam', exposure: 'crawlspace', lengthM: 15, exposedFraction: 0.4, flowing: true, floor: 0 },
    { label: 'Floor 1 Pantry Cold', material: 'copper', diameterMm: 15, insulation: 'foam', exposure: 'interior', lengthM: 7, exposedFraction: 0.2, flowing: false, floor: 1 },
    { label: 'Floor 2 Restroom Riser', material: 'cpvc', diameterMm: 22, insulation: 'foam', exposure: 'interior', lengthM: 9, exposedFraction: 0.15, flowing: false, floor: 2 },
    { label: 'Floor 3 Lab Feed', material: 'copper', diameterMm: 22, insulation: 'foam', exposure: 'wall-cavity', lengthM: 11, exposedFraction: 0.45, flowing: false, floor: 3 },
    { label: 'Mechanical Core Main', material: 'steel', diameterMm: 40, insulation: 'foam', exposure: 'interior', lengthM: 20, exposedFraction: 0.1, flowing: true, floor: 0 },
    { label: 'Atrium Fountain Return', material: 'cpvc', diameterMm: 22, insulation: 'none', exposure: 'interior', lengthM: 10, exposedFraction: 0.2, flowing: false, floor: 1 },
    { label: 'North Eaves Condensate', material: 'cpvc', diameterMm: 22, insulation: 'foam', exposure: 'crawlspace', lengthM: 13, exposedFraction: 0.6, flowing: false, floor: 3 },
    { label: 'Server Room Glycol Loop', material: 'copper', diameterMm: 28, insulation: 'heat-trace', exposure: 'wall-cavity', lengthM: 14, exposedFraction: 0.5, flowing: true, floor: 2 },
  ];

  const createdNorthPipes = [];
  for (const spec of northSpecs) {
    const p = await pipesRepo.create({
      buildingId: northAnnex.id,
      ...spec,
      calibrationK: 1.0,
      createdBy: admin.sub,
    });
    createdNorthPipes.push(p);
  }

  // 12 pipes in Foundry East (occupied) + 12 pipes in River Depot (vacant) = 40 pipes total
  const materials: PipeMaterial[] = ['copper', 'pex', 'steel', 'cpvc'];
  const insulations: PipeInsulation[] = ['none', 'foam', 'foam', 'heat-trace'];
  const exposures: PipeExposure[] = ['interior', 'wall-cavity', 'crawlspace', 'exterior'];
  const diameters = [15, 22, 28, 32];

  const otherBuildings = [
    { b: foundryEast, prefix: 'Foundry' },
    { b: riverDepot, prefix: 'Depot' },
  ];

  for (const { b, prefix } of otherBuildings) {
    for (let i = 0; i < 12; i++) {
      await pipesRepo.create({
        buildingId: b.id,
        label: `${prefix} Zone ${i + 1} ${i % 2 === 0 ? 'Riser' : 'Branch'}`,
        material: materials[i % materials.length],
        diameterMm: diameters[i % diameters.length],
        insulation: i < 2 ? 'none' : insulations[i % insulations.length],
        exposure: exposures[i % exposures.length],
        lengthM: Number((6 + rng() * 14).toFixed(1)),
        exposedFraction: Number((0.2 + rng() * 0.7).toFixed(2)),
        flowing: i % 4 === 0,
        floor: i % 3,
        calibrationK: 1.0,
        createdBy: tech.sub,
      });
    }
  }

  // 2 protective actions logged on North Annex pipes
  await actionsRepo.create({
    pipeId: createdNorthPipes[4].id, // South Loading Dock Line
    at: addHoursIso(now, -2),
    kind: 'drip',
    note: 'Cracked loading dock tap to steady pencil-thin drip.',
    doneBy: tech.sub,
  });

  await actionsRepo.create({
    pipeId: createdNorthPipes[5].id, // Courtyard Irrigation Main
    at: addHoursIso(now, -4),
    kind: 'drain',
    note: 'Isolated exterior stopcock and blew down irrigation loop.',
    doneBy: admin.sub,
  });

  // Sensor readings for 8 pipes (6 recent + 2 silent > 12h for Today panel)
  for (let idx = 0; idx < 8; idx++) {
    const pipe = createdNorthPipes[idx];
    const trueK = idx % 2 === 0 ? 1.85 : 0.65;
    const trueTau = timeConstantSec({ ...pipe, calibrationK: trueK });
    const silentOffsetHours = idx >= 6 ? -18 : -1;
    let temp = 9.5;

    for (let step = 0; step < 8; step++) {
      const hOffset = silentOffsetHours - (7 - step);
      const iso = addHoursIso(now, hOffset);
      const amb = northHours[Math.min(step, northHours.length - 1)];
      await readingsRepo.create({
        pipeId: pipe.id,
        at: iso,
        surfaceC: Number(temp.toFixed(2)),
      });
      const tEff = effectiveAmbientC(amb.tempC, amb.windKmh, false, northAnnex.setbackC, pipe.exposure);
      temp = stepTemperature(temp, tEff, 3600, trueTau);
    }
  }
}
