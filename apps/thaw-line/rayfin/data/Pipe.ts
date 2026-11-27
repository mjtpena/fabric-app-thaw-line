import { boolean, decimal, entity, int, role, set, text, uuid } from '@microsoft/rayfin-core';

@entity()
@role('authenticated', 'read')
@role('authenticated', 'create')
@role('authenticated', 'update', {
  policy: (claims, item) => claims.sub.eq(item.createdBy),
  exclude: ['createdBy'],
})
@role('authenticated', 'delete', {
  policy: (claims, item) => claims.sub.eq(item.createdBy),
})
export class Pipe {
  @uuid()
  id!: string;

  @uuid()
  buildingId!: string;

  @text({ min: 3, max: 60 })
  label!: string;

  @set('copper', 'pex', 'steel', 'cpvc')
  material!: 'copper' | 'pex' | 'steel' | 'cpvc';

  @int()
  diameterMm!: number;

  @set('none', 'foam', 'heat-trace')
  insulation!: 'none' | 'foam' | 'heat-trace';

  @set('interior', 'wall-cavity', 'crawlspace', 'exterior')
  exposure!: 'interior' | 'wall-cavity' | 'crawlspace' | 'exterior';

  @decimal()
  lengthM!: number;

  @decimal()
  exposedFraction!: number;

  @boolean()
  flowing!: boolean;

  @int()
  floor!: number;

  @decimal()
  calibrationK!: number;

  @text({ max: 120 })
  createdBy!: string;
}
