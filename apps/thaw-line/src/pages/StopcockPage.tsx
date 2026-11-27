import { useCallback, useMemo, useState } from 'react';

import { useAsync } from '@x10/shared/lib';
import { AppShell, useApp } from '@x10/shared/runtime';
import {
  Badge,
  Button,
  DataState,
  Field,
  InlineError,
  Input,
  PageHeader,
  Section,
  Select,
  Stat,
  StatStrip,
  StatusDot,
  Table,
  TableWrap,
  Td,
  Th,
  Tr,
} from '@x10/shared/ui';

import { loadWorkspace, logProtectiveAction } from '../domain/store';
import { simulatePipe } from '../domain/thermal';
import type { ProtectiveActionKind, Schema } from '../model';

export function StopcockPage() {
  const { store, me } = useApp<Schema>();
  const load = useCallback(() => loadWorkspace(store), [store]);
  const state = useAsync(load, [load]);
  const { data, reload } = state;

  const [buildingId, setBuildingId] = useState('');
  const [pipeId, setPipeId] = useState('');
  const [kind, setKind] = useState<ProtectiveActionKind>('drain');
  const [note, setNote] = useState('');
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
      .map((p) => simulatePipe(p, activeBuilding, hours, data.actions))
      .sort((a, b) => (a.worstStatus === 'burst-risk' ? -1 : b.worstStatus === 'burst-risk' ? 1 : a.minTempC - b.minTempC));
  }, [data, activeBuilding]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const targetPipe = pipeId || forecasts[0]?.pipe.id;
    if (!targetPipe) return;
    setFormError(null);
    setSaving(true);
    try {
      await logProtectiveAction(store, { pipeId: targetPipe, kind, note, doneBy: me.sub });
      setNote('');
      await reload();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Failed to log action.');
    } finally {
      setSaving(false);
    }
  };

  const burstCount = forecasts.filter((f) => f.worstStatus === 'burst-risk').length;
  const drainedCount = forecasts.filter((f) => f.isDrained).length;
  const protectedCount = forecasts.filter((f) => f.hasProtection).length;

  return (
    <AppShell>
      <div className="mx-auto max-w-5xl space-y-6 p-4 md:p-6">
        <PageHeader
          title="Stopcock"
          actions={
            activeBuilding && (
              <Select
                aria-label="Select building"
                value={activeBuilding.id}
                onChange={(e) => {
                  setBuildingId(e.target.value);
                  setPipeId('');
                }}
              >
                {buildings.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name}
                  </option>
                ))}
              </Select>
            )
          }
        />

        <DataState state={state} isEmpty={() => !activeBuilding}>
          {() => (
            <>
              <StatStrip>
                <Stat label="Burst risk" value={String(burstCount)} tone={burstCount > 0 ? 'bad' : 'ok'} />
                <Stat label="Drained / isolated" value={String(drainedCount)} />
                <Stat label="Protected runs" value={String(protectedCount)} />
                <Stat label="Total runs" value={String(forecasts.length)} />
              </StatStrip>

              <Section title="Log protective action">
                <form onSubmit={handleSubmit} className="grid gap-3 md:grid-cols-4">
                  <Field htmlFor="sc-pipe" label="Pipe run">
                    <Select
                      id="sc-pipe"
                      aria-label="Pipe run"
                      value={pipeId || forecasts[0]?.pipe.id || ''}
                      onChange={(e) => setPipeId(e.target.value)}
                    >
                      {forecasts.map((f) => (
                        <option key={f.pipe.id} value={f.pipe.id}>
                          {f.pipe.label} ({f.worstStatus})
                        </option>
                      ))}
                    </Select>
                  </Field>
                  <Field htmlFor="sc-kind" label="Action">
                    <Select
                      id="sc-kind"
                      aria-label="Action kind"
                      value={kind}
                      onChange={(e) => setKind(e.target.value as ProtectiveActionKind)}
                    >
                      <option value="drain">Drain line</option>
                      <option value="valve-off">Shut off stopcock</option>
                      <option value="drip">Set trickle drip</option>
                      <option value="heat-on">Hold heat at 15 °C</option>
                      <option value="insulate">Lag with foam</option>
                    </Select>
                  </Field>
                  <Field htmlFor="sc-note" label="Field note">
                    <Input
                      id="sc-note"
                      value={note}
                      onChange={(e) => setNote(e.target.value)}
                      placeholder="Valve tag or drain confirmation"
                      maxLength={200}
                    />
                  </Field>
                  <div className="flex items-end">
                    <Button type="submit" variant="primary" disabled={saving} className="w-full">
                      {saving ? 'Recording…' : 'Record action'}
                    </Button>
                  </div>
                  {formError && (
                    <div className="md:col-span-4">
                      <InlineError error={formError} />
                    </div>
                  )}
                </form>
              </Section>

          <Section title="Drain & isolate checklist">
            <TableWrap>
              <Table>
                <thead>
                  <Tr>
                    <Th>Pipe</Th>
                    <Th>Exposure</Th>
                    <Th numeric>Min °C</Th>
                    <Th>Status</Th>
                    <Th>Logged actions</Th>
                    <Th>Quick drain</Th>
                  </Tr>
                </thead>
                <tbody>
                  {forecasts.map((f) => (
                    <Tr key={f.pipe.id}>
                      <Td className="font-medium text-fg">{f.pipe.label}</Td>
                      <Td>{f.pipe.exposure}</Td>
                      <Td numeric>{f.minTempC.toFixed(1)}</Td>
                      <Td>
                        <span className="inline-flex items-center gap-1.5">
                          <StatusDot
                            tone={
                              f.worstStatus === 'burst-risk'
                                ? 'bad'
                                : f.worstStatus === 'freezing'
                                  ? 'warn'
                                  : f.worstStatus === 'drained'
                                    ? 'neutral'
                                    : 'ok'
                            }
                          />
                          <span>{f.worstStatus}</span>
                        </span>
                      </Td>
                      <Td>
                        {f.activeActions.length > 0 ? (
                          <div className="flex flex-wrap gap-1">
                            {f.activeActions.map((a) => (
                              <Badge key={a} tone="info">
                                {a}
                              </Badge>
                            ))}
                          </div>
                        ) : (
                          <span className="text-muted">None</span>
                        )}
                      </Td>
                      <Td>
                        {!f.isDrained && (
                          <Button
                            size="sm"
                            variant="secondary"
                            disabled={saving}
                            onClick={async () => {
                              setSaving(true);
                              try {
                                await logProtectiveAction(store, {
                                  pipeId: f.pipe.id,
                                  kind: 'drain',
                                  note: 'Drained from Stopcock checklist.',
                                  doneBy: me.sub,
                                });
                                await reload();
                              } finally {
                                setSaving(false);
                              }
                            }}
                          >
                            Mark drained
                          </Button>
                        )}
                      </Td>
                    </Tr>
                  ))}
                </tbody>
              </Table>
            </TableWrap>
          </Section>
            </>
          )}
        </DataState>
      </div>
    </AppShell>
  );
}
