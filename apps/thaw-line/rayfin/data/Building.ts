import { boolean, date, decimal, entity, role, text, uuid } from '@microsoft/rayfin-core';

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
export class Building {
  @uuid()
  id!: string;

  @text({ min: 3, max: 80 })
  name!: string;

  @text({ min: 1, max: 60 })
  site!: string;

  @boolean()
  occupied!: boolean;

  @decimal()
  setbackC!: number;

  @boolean()
  closedForHoliday!: boolean;

  @text({ max: 300, optional: true })
  closureReason?: string;

  @text({ max: 120, optional: true })
  closedBy?: string;

  @date({ optional: true })
  closedAt?: Date;

  @text({ max: 120 })
  createdBy!: string;
}
