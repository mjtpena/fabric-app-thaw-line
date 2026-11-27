import { useCallback, useMemo, useState } from 'react';

import { useAsync } from '@x10/shared/lib';
import { AppShell, useApp } from '@x10/shared/runtime';
import {
  Badge,
  Button,
  Callout,
  DataState,
  Field,
  InlineError,
  PageHeader,
  Section,
  Select,
  Stat,
  StatStrip,
  TextArea,
} from '@x10/shared/ui';

import { closeBuildingForHoliday, loadWorkspace } from '../domain/store';
import { simulatePipe } from '../domain/thermal';
import type { Schema } from '../model';

export function ClosureSheetPage() {
  const { store, me } = useApp<Schema>();
  const load = useCallback(() => loadWorkspace(store), [store]);
  const state = useAsync(load, [load]);
  const { data, reload } = state;

  const [buildingId, setBuildingId] = useState('');
  const [reason, setReason] = useState('');
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const buildings = data?.buildings ?? [];
  const activeBuilding = useMemo(
    () => buildings.find((b) => b.id === buildingId) ?? buildings.find((b) => !b.occupied) ?? buildings[0] ?? null,
    [buildings, buildingId],
  );

  const forecasts = useMemo(() => {
    if (!data || !activeBuilding) return [];
    const hours = data.siteHours.filter((h) => h.site === activeBuilding.site);
    return data.pipes
      .filter((p) => p.buildingId === activeBuilding.id)
      .map((p) => simulatePipe(p, activeBuilding, hours, data.actions));
  }, [data, activeBuilding]);

  const unprotectedBurst = forecasts.filter((f) => f.worstStatus === 'burst-risk' && !f.isDrained && !f.hasProtection);

  const handleSignOff = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeBuilding) return;
    setFormError(null);
    setSaving(true);
    try {
      await closeBuildingForHoliday(store, activeBuilding.id, me.sub, Boolean(me.isAdmin), reason);
      setReason('');
      await reload();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Closure sign-off refused.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <AppShell>
      <div className="mx-auto max-w-4xl space-y-6 p-4 md:p-6">
        <PageHeader
          title="Closure sheet"
          actions={
            <div className="flex items-center gap-2">
              {activeBuilding && (
                <Select
                  aria-label="Building"
                  value={activeBuilding.id}
                  onChange={(e) => {
                    setBuildingId(e.target.value);
                    setFormError(null);
                  }}
                >
                  {buildings.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.name}
                    </option>
                  ))}
                </Select>
              )}
              <Button variant="secondary" onClick={() => window.print()}>
                Print sheet
              </Button>
            </div>
          }
        />

        <DataState state={state} isEmpty={() => !activeBuilding}>
          {() => {
            const bldg = activeBuilding!;
            return (
            <>
              <StatStrip>
                <Stat label="Setback" value={`${bldg.setbackC}°C`} />
                <Stat
                  label="Unprotected burst-risk"
                  value={String(unprotectedBurst.length)}
                  tone={unprotectedBurst.length > 0 ? 'bad' : 'ok'}
                />
                <Stat
                  label="Closure status"
                  value={bldg.closedForHoliday ? 'Signed off' : 'Pending'}
                  tone={bldg.closedForHoliday ? 'ok' : 'warn'}
                />
              </StatStrip>

              {bldg.closedForHoliday && (
                <Callout tone="ok" title="Holiday closure signed off">
                  <p>
                    Signed off by <span className="font-mono">{bldg.closedBy}</span>
                    {bldg.closedAt ? ` on ${new Date(bldg.closedAt).toLocaleString()}` : ''}.
                  </p>
                  {bldg.closureReason && (
                    <p className="mt-1 font-medium text-fg">Override reason: {bldg.closureReason}</p>
                  )}
                </Callout>
              )}

              <Section title="Sign off holiday closure">
                <form onSubmit={handleSignOff} className="space-y-3">
                  {unprotectedBurst.length > 0 && (
                    <div className="flex flex-wrap gap-1.5">
                      {unprotectedBurst.map((f) => (
                        <Badge key={f.pipe.id} tone="bad">
                          {f.pipe.label}
                        </Badge>
                      ))}
                    </div>
                  )}

                  <Field
                    htmlFor="cs-reason"
                    label="Override reason (required 30+ chars when unprotected burst-risk pipes remain)"
                  >
                    <TextArea
                      id="cs-reason"
                      aria-label="Override reason"
                      rows={3}
                      value={reason}
                      onChange={(e) => setReason(e.target.value)}
                      placeholder="Document manual walk-through cadence or temporary heating plan (min 30 chars)..."
                    />
                  </Field>

                  {formError && <InlineError error={formError} />}

                  <Button type="submit" variant="primary" disabled={saving}>
                    {saving ? 'Signing off…' : 'Sign off building for holiday closure'}
                  </Button>
                </form>
              </Section>
            </>
            );
          }}
        </DataState>
      </div>
    </AppShell>
  );
}
