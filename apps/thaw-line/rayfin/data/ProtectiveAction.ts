import { date, entity, role, set, text, uuid } from '@microsoft/rayfin-core';

@entity()
@role('authenticated', 'read')
@role('authenticated', 'create', {
  policy: (claims, item) => claims.sub.eq(item.doneBy),
})
export class ProtectiveAction {
  @uuid()
  id!: string;

  @uuid()
  pipeId!: string;

  @date()
  at!: Date;

  @set('drip', 'heat-on', 'drain', 'valve-off', 'insulate')
  kind!: 'drip' | 'heat-on' | 'drain' | 'valve-off' | 'insulate';

  @text({ max: 200, optional: true })
  note?: string;

  @text({ max: 120 })
  doneBy!: string;
}
