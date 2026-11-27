import type { EntityDefs } from '@x10/shared/data';
import { AppMarkerDef, PersonDef, type AppMarker, type Person } from '@x10/shared/identity';

export type PipeMaterial = 'copper' | 'pex' | 'steel' | 'cpvc';
export type PipeInsulation = 'none' | 'foam' | 'heat-trace';
export type PipeExposure = 'interior' | 'wall-cavity' | 'crawlspace' | 'exterior';
export type ProtectiveActionKind = 'drip' | 'heat-on' | 'drain' | 'valve-off' | 'insulate';

export const limits = {
  buildingName: { min: 3, max: 80 },
  site: { min: 1, max: 60 },
  pipeLabel: { min: 3, max: 60 },
  actionNote: { max: 200 },
  closureReason: { min: 30, max: 300 },
} as const;

export interface Building {
  id: string;
  name: string;
  site: string;
  occupied: boolean;
  setbackC: number;
  closedForHoliday: boolean;
  closureReason: string | null;
  closedBy: string | null;
  closedAt: string | null;
  createdBy: string;
}

export interface Pipe {
  id: string;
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
  calibrationK: number;
  createdBy: string;
}

export interface SiteHour {
  id: string;
  site: string;
  hour: string;
  tempC: number;
  windKmh: number;
  createdBy: string;
}

export interface SensorReading {
  id: string;
  pipeId: string;
  at: string;
  surfaceC: number;
}

export interface ProtectiveAction {
  id: string;
  pipeId: string;
  at: string;
  kind: ProtectiveActionKind;
  note: string | null;
  doneBy: string;
}

export type Schema = {
  Person: Person;
  AppMarker: AppMarker;
  Building: Building;
  Pipe: Pipe;
  SiteHour: SiteHour;
  SensorReading: SensorReading;
  ProtectiveAction: ProtectiveAction;
};

export const defs: EntityDefs<Schema> = {
  Person: PersonDef,
  AppMarker: AppMarkerDef,
  Building: {
    name: 'Building',
    fields: {
      id: 'uuid',
      name: 'text',
      site: 'text',
      occupied: 'bool',
      setbackC: 'decimal',
      closedForHoliday: 'bool',
      closureReason: 'text',
      closedBy: 'text',
      closedAt: 'date',
      createdBy: 'text',
    },
  },
  Pipe: {
    name: 'Pipe',
    fields: {
      id: 'uuid',
      buildingId: 'uuid',
      label: 'text',
      material: 'text',
      diameterMm: 'int',
      insulation: 'text',
      exposure: 'text',
      lengthM: 'decimal',
      exposedFraction: 'decimal',
      flowing: 'bool',
      floor: 'int',
      calibrationK: 'decimal',
      createdBy: 'text',
    },
  },
  SiteHour: {
    name: 'SiteHour',
    fields: {
      id: 'uuid',
      site: 'text',
      hour: 'date',
      tempC: 'decimal',
      windKmh: 'decimal',
      createdBy: 'text',
    },
  },
  SensorReading: {
    name: 'SensorReading',
    fields: {
      id: 'uuid',
      pipeId: 'uuid',
      at: 'date',
      surfaceC: 'decimal',
    },
  },
  ProtectiveAction: {
    name: 'ProtectiveAction',
    fields: {
      id: 'uuid',
      pipeId: 'uuid',
      at: 'date',
      kind: 'text',
      note: 'text',
      doneBy: 'text',
    },
  },
};
