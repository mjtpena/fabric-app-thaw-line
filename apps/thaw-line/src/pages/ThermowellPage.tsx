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
  Table,
  TableWrap,
  Td,
  Th,
  Tr,
} from '@x10/shared/ui';

import { addSensorReading, calibratePipe, loadWorkspace } from '../domain/store';
import type { CalibrationFit } from '../domain/thermal';
import type { Schema } from '../model';

export function ThermowellPage() {
  const { store } = useApp<Schema>();
  const load = useCallback(() => loadWorkspace(store), [store]);
  const state = useAsync(load, [load]);
  const { data, reload } = state;

  const [selectedPipeId, setSelectedPipeId] = useState('');
  const [surfaceC, setSurfaceC] = useState('2.4');
  const [lastFit, setLastFit] = useState<{ pipeLabel: string; fit: CalibrationFit } | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const instrumentedPipes = useMemo(() => {
    if (!data) return [];
    const counts = new Map<string, number>();
    for (const r of data.readings) counts.set(r.pipeId, (counts.get(r.pipeId) ?? 0) + 1);
    return data.pipes
      .map((p) => ({ pipe: p, count: counts.get(p.id) ?? 0 }))
      .sort((a, b) => b.count - a.count);
  }, [data]);

  const activePipeId = selectedPipeId || instrumentedPipes[0]?.pipe.id || '';
  const activeReadings = useMemo(
    () => (data?.readings ?? []).filter((r) => r.pipeId === activePipeId),
    [data, activePipeId],
  );

  const handleAddReading = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activePipeId) return;
    setFormError(null);
    setSaving(true);
    try {
      await addSensorReading(store, { pipeId: activePipeId, surfaceC: Number(surfaceC) });
      await reload();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Failed to log sensor reading.');
    } finally {
      setSaving(false);
    }
  };

  const handleCalibrate = async (pipeId: string, pipeLabel: string) => {
    setFormError(null);
    setSaving(true);
    try {
      const res = await calibratePipe(store, pipeId);
      setLastFit({ pipeLabel, fit: res.fit });
      await reload();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Calibration failed.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <AppShell>
      <div className="mx-auto max-w-5xl space-y-6 p-4 md:p-6">
        <PageHeader title="Thermowell" />

        <DataState state={state} isEmpty={() => instrumentedPipes.length === 0}>
          {() => (
            <>
              <StatStrip>
                <Stat
                  label="Instrumented pipes"
                  value={String(instrumentedPipes.filter((x) => x.count > 0).length)}
                />
                <Stat label="Total readings" value={String(data?.readings.length ?? 0)} />
                <Stat
                  label="Last fit k"
                  value={lastFit ? lastFit.fit.k.toFixed(3) : '—'}
                  tone={lastFit ? 'ok' : undefined}
                />
                <Stat
                  label="SSE reduction"
                  value={lastFit ? `${lastFit.fit.sseBefore.toFixed(2)} → ${lastFit.fit.sseAfter.toFixed(2)}` : '—'}
                />
              </StatStrip>

              {formError && <InlineError error={formError} />}

          <Section title="Calibration fit (golden-section search)">
            <TableWrap>
              <Table>
                <thead>
                  <Tr>
                    <Th>Pipe</Th>
                    <Th numeric>Readings</Th>
                    <Th numeric>Stored k</Th>
                    <Th>Calibrate</Th>
                  </Tr>
                </thead>
                <tbody>
                  {instrumentedPipes.slice(0, 10).map(({ pipe, count }) => (
                    <Tr key={pipe.id}>
                      <Td className="font-medium text-fg">{pipe.label}</Td>
                      <Td numeric>{count}</Td>
                      <Td numeric>{pipe.calibrationK.toFixed(3)}</Td>
                      <Td>
                        <Button
                          size="sm"
                          variant="secondary"
                          disabled={saving || count < 6}
                          onClick={() => handleCalibrate(pipe.id, pipe.label)}
                        >
                          Fit k
                        </Button>
                      </Td>
                    </Tr>
                  ))}
                </tbody>
              </Table>
            </TableWrap>
          </Section>

          <Section title="Append sensor reading">
            <form onSubmit={handleAddReading} className="grid gap-3 md:grid-cols-3">
              <Field htmlFor="tw-pipe" label="Pipe">
                <Select id="tw-pipe" value={activePipeId} onChange={(e) => setSelectedPipeId(e.target.value)}>
                  {instrumentedPipes.map(({ pipe }) => (
                    <option key={pipe.id} value={pipe.id}>
                      {pipe.label}
                    </option>
                  ))}
                </Select>
              </Field>
              <Field htmlFor="tw-temp" label="Surface temp (°C)">
                <Input
                  id="tw-temp"
                  type="number"
                  step="0.1"
                  value={surfaceC}
                  onChange={(e) => setSurfaceC(e.target.value)}
                  required
                />
              </Field>
              <div className="flex items-end">
                <Button type="submit" variant="primary" disabled={saving} className="w-full">
                  Log reading
                </Button>
              </div>
            </form>

            {activeReadings.length > 0 && (
              <div className="mt-4 flex flex-wrap gap-2">
                {activeReadings.slice(-8).map((r) => (
                  <Badge key={r.id} tone="neutral">
                    {new Date(r.at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}: {r.surfaceC}°C
                  </Badge>
                ))}
              </div>
            )}
          </Section>
            </>
          )}
        </DataState>
      </div>
    </AppShell>
  );
}
