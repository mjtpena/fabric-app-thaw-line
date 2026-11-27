import { date, decimal, entity, role, uuid } from '@microsoft/rayfin-core';

@entity()
@role('authenticated', 'read')
@role('authenticated', 'create')
export class SensorReading {
  @uuid()
  id!: string;

  @uuid()
  pipeId!: string;

  @date()
  at!: Date;

  @decimal()
  surfaceC!: number;
}
