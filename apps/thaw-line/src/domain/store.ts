import type { DataStore } from '@x10/shared/data';

import { RuleError } from './errors';

import {
  limits,
  type Building,
  type Pipe,
  type PipeExposure,
  type PipeInsulation,
  type PipeMaterial,
  type ProtectiveAction,
  type ProtectiveActionKind,
  type Schema,
  type SensorReading,
  type SiteHour,
} from '../model';
import { fitCalibrationK, simulatePipe, validateBuildingClosure, type CalibrationFit } from './thermal';

export interface WorkspaceData {
  buildings: Building[];
  pipes: Pipe[];
  siteHours: SiteHour[];
  readings: SensorReading[];
  actions: ProtectiveAction[];
}

export async function loadWorkspace(store: DataStore<Schema>): Promise<WorkspaceData> {
  const [buildings, pipes, siteHours, readings, actions] = await Promise.all([
    store.repo('Building').list({ limit: 100 }),
    store.repo('Pipe').list({ limit: 500 }),
    store.repo('SiteHour').list({ limit: 500 }),
    store.repo('SensorReading').list({ limit: 1000 }),
    store.repo('ProtectiveAction').list({ limit: 500 }),
  ]);

  buildings.sort((a, b) => a.name.localeCompare(b.name));
  pipes.sort((a, b) => a.floor - b.floor || a.label.localeCompare(b.label));
  siteHours.sort((a, b) => a.hour.localeCompare(b.hour));
  readings.sort((a, b) => a.at.localeCompare(b.at));
  actions.sort((a, b) => b.at.localeCompare(a.at));

  return { buildings, pipes, siteHours, readings, actions };
}

export async function updateBuildingMode(
  store: DataStore<Schema>,
  buildingId: string,
  patch: { occupied?: boolean; setbackC?: number },
): Promise<Building> {
  return store.repo('Building').update(buildingId, patch);
}

export async function closeBuildingForHoliday(
  store: DataStore<Schema>,
  buildingId: string,
  actorSub: string,
  isAdmin: boolean,
  reason: string,
): Promise<Building> {
  const data = await loadWorkspace(store);
  const building = data.buildings.find((b) => b.id === buildingId);
  if (!building) throw new RuleError('Building not found.');

  const bPipes = data.pipes.filter((p) => p.buildingId === buildingId);
  const bHours = data.siteHours.filter((h) => h.site === building.site);
  const forecasts = bPipes.map((p) => simulatePipe(p, building, bHours, data.actions));

  validateBuildingClosure(forecasts, isAdmin, reason);

  return store.repo('Building').update(buildingId, {
    closedForHoliday: true,
    occupied: false,
    closureReason: reason.trim() || null,
    closedBy: actorSub,
    closedAt: new Date().toISOString(),
  });
}

export async function createPipe(
  store: DataStore<Schema>,
  input: {
    buildingId: string;
    label: string;
    material: PipeMaterial;
    diameterMm: number;
    insulation: PipeInsulation;
    exposure: PipeExposure;
    lengthM: number;
    exposedFraction: number;
    flowing: boolean;
    floor: number;
    createdBy: string;
  },
): Promise<Pipe> {
  const label = input.label.trim();
  if (label.length < limits.pipeLabel.min || label.length > limits.pipeLabel.max) {
    throw new RuleError(`Pipe label must be ${limits.pipeLabel.min}–${limits.pipeLabel.max} characters.`);
  }
  return store.repo('Pipe').create({
    ...input,
    label,
    calibrationK: 1,
  });
}

export async function updatePipeInsulation(
  store: DataStore<Schema>,
  pipeId: string,
  insulation: PipeInsulation,
): Promise<Pipe> {
  return store.repo('Pipe').update(pipeId, { insulation });
}

export async function logProtectiveAction(
  store: DataStore<Schema>,
  input: {
    pipeId: string;
    kind: ProtectiveActionKind;
    note?: string;
    doneBy: string;
  },
): Promise<ProtectiveAction> {
  const note = input.note?.trim() || null;
  if (note && note.length > limits.actionNote.max) {
    throw new RuleError(`Note must be at most ${limits.actionNote.max} characters.`);
  }
  return store.repo('ProtectiveAction').create({
    pipeId: input.pipeId,
    at: new Date().toISOString(),
    kind: input.kind,
    note,
    doneBy: input.doneBy,
  });
}

export async function addSensorReading(
  store: DataStore<Schema>,
  input: { pipeId: string; surfaceC: number; at?: string },
): Promise<SensorReading> {
  return store.repo('SensorReading').create({
    pipeId: input.pipeId,
    at: input.at ?? new Date().toISOString(),
    surfaceC: input.surfaceC,
  });
}

export async function calibratePipe(
  store: DataStore<Schema>,
  pipeId: string,
): Promise<{ pipe: Pipe; fit: CalibrationFit }> {
  const data = await loadWorkspace(store);
  const pipe = data.pipes.find((p) => p.id === pipeId);
  if (!pipe) throw new RuleError('Pipe not found.');
  const building = data.buildings.find((b) => b.id === pipe.buildingId);
  if (!building) throw new RuleError('Building not found.');

  const bHours = data.siteHours.filter((h) => h.site === building.site);
  const fit = fitCalibrationK(pipe, building, data.readings, bHours);
  const updated = await store.repo('Pipe').update(pipeId, { calibrationK: fit.k });
  return { pipe: updated, fit };
}

export async function addSiteHour(
  store: DataStore<Schema>,
  input: { site: string; hour: string; tempC: number; windKmh: number; createdBy: string },
): Promise<SiteHour> {
  return store.repo('SiteHour').create(input);
}
