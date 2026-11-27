import { AppMarker } from './AppMarker.js';
import { Building } from './Building.js';
import { Person } from './Person.js';
import { Pipe } from './Pipe.js';
import { ProtectiveAction } from './ProtectiveAction.js';
import { SensorReading } from './SensorReading.js';
import { SiteHour } from './SiteHour.js';

export type AppSchema = {
  Person: Person;
  AppMarker: AppMarker;
  Building: Building;
  Pipe: Pipe;
  SiteHour: SiteHour;
  SensorReading: SensorReading;
  ProtectiveAction: ProtectiveAction;
};

export const schema = [
  Person,
  AppMarker,
  Building,
  Pipe,
  SiteHour,
  SensorReading,
  ProtectiveAction,
];
