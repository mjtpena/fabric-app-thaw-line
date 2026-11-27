import { date, decimal, entity, role, text, uuid } from '@microsoft/rayfin-core';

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
export class SiteHour {
  @uuid()
  id!: string;

  @text({ min: 1, max: 60 })
  site!: string;

  @date()
  hour!: Date;

  @decimal()
  tempC!: number;

  @decimal()
  windKmh!: number;

  @text({ max: 120 })
  createdBy!: string;
}
