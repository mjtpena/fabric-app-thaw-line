import { useCallback, useState } from 'react';

import { useAsync } from '@x10/shared/lib';
import { AppShell, useApp } from '@x10/shared/runtime';
import {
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

import { createPipe, loadWorkspace, updatePipeInsulation } from '../domain/store';
import { timeConstantSec } from '../domain/thermal';
import type { PipeExposure, PipeInsulation, PipeMaterial, Schema } from '../model';

export function LaggingLogPage() {
  const { store, me } = useApp<Schema>();
  const load = useCallback(() => loadWorkspace(store), [store]);
  const state = useAsync(load, [load]);
  const { data, reload } = state;

  const [buildingId, setBuildingId] = useState('');
  const [label, setLabel] = useState('');
  const [material, setMaterial] = useState<PipeMaterial>('copper');
  const [diameterMm, setDiameterMm] = useState('15');
  const [insulation, setInsulation] = useState<PipeInsulation>('none');
  const [exposure, setExposure] = useState<PipeExposure>('wall-cavity');
  const [floor, setFloor] = useState('1');
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const buildings = data?.buildings ?? [];
  const pipes = data?.pipes ?? [];
  const bareCount = pipes.filter((p) => p.insulation === 'none').length;
  const foamCount = pipes.filter((p) => p.insulation === 'foam').length;
  const traceCount = pipes.filter((p) => p.insulation === 'heat-trace').length;

  const handleAddPipe = async (e: React.FormEvent) => {
    e.preventDefault();
    const targetBldg = buildingId || buildings[0]?.id;
    if (!targetBldg) return;
    setFormError(null);
    setSaving(true);
    try {
      await createPipe(store, {
        buildingId: targetBldg,
        label,
        material,
        diameterMm: Number(diameterMm) || 15,
        insulation,
        exposure,
        lengthM: 10,
        exposedFraction: 0.6,
        flowing: false,
        floor: Number(floor) || 1,
        createdBy: me.sub,
      });
      setLabel('');
      await reload();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Could not add pipe.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <AppShell>
      <div className="mx-auto max-w-5xl space-y-6 p-4 md:p-6">
        <PageHeader title="Lagging log" />

        <DataState state={state} isEmpty={() => pipes.length === 0}>
          {() => (
            <>
              <StatStrip>
                <Stat label="Bare pipes" value={String(bareCount)} tone={bareCount > 0 ? 'warn' : 'ok'} />
                <Stat label="Foam lagged" value={String(foamCount)} />
                <Stat label="Heat-traced" value={String(traceCount)} tone="ok" />
                <Stat label="Total inventory" value={String(pipes.length)} />
              </StatStrip>

              <Section title="Register pipe run">
                <form onSubmit={handleAddPipe} className="grid gap-3 md:grid-cols-4">
                  <Field htmlFor="lg-bldg" label="Building">
                    <Select
                      id="lg-bldg"
                      aria-label="Building"
                      value={buildingId || buildings[0]?.id || ''}
                      onChange={(e) => setBuildingId(e.target.value)}
                    >
                      {buildings.map((b) => (
                        <option key={b.id} value={b.id}>
                          {b.name}
                        </option>
                      ))}
                    </Select>
                  </Field>
                  <Field htmlFor="lg-label" label="Pipe label">
                    <Input
                      id="lg-label"
                      aria-label="Pipe label"
                      value={label}
                      onChange={(e) => setLabel(e.target.value)}
                      placeholder="e.g. East Roof Spigot"
                      required
                    />
                  </Field>
                  <Field htmlFor="lg-mat" label="Material">
                    <Select id="lg-mat" value={material} onChange={(e) => setMaterial(e.target.value as PipeMaterial)}>
                      <option value="copper">Copper</option>
                      <option value="pex">PEX</option>
                      <option value="steel">Steel</option>
                      <option value="cpvc">CPVC</option>
                    </Select>
                  </Field>
                  <Field htmlFor="lg-exp" label="Exposure">
                    <Select id="lg-exp" value={exposure} onChange={(e) => setExposure(e.target.value as PipeExposure)}>
                      <option value="interior">Interior</option>
                      <option value="wall-cavity">Wall cavity</option>
                      <option value="crawlspace">Crawlspace</option>
                      <option value="exterior">Exterior</option>
                    </Select>
                  </Field>
                  <Field htmlFor="lg-dia" label="Diameter (mm)">
                    <Input id="lg-dia" type="number" min={10} max={100} value={diameterMm} onChange={(e) => setDiameterMm(e.target.value)} />
                  </Field>
                  <Field htmlFor="lg-ins" label="Insulation">
                    <Select id="lg-ins" value={insulation} onChange={(e) => setInsulation(e.target.value as PipeInsulation)}>
                      <option value="none">None (bare)</option>
                      <option value="foam">Foam sleeve</option>
                      <option value="heat-trace">Heat trace</option>
                    </Select>
                  </Field>
                  <Field htmlFor="lg-flr" label="Floor">
                    <Input id="lg-flr" type="number" min={0} max={3} value={floor} onChange={(e) => setFloor(e.target.value)} />
                  </Field>
                  <div className="flex items-end">
                    <Button type="submit" variant="primary" disabled={saving} className="w-full">
                      {saving ? 'Adding…' : 'Add pipe'}
                    </Button>
                  </div>
                  {formError && (
                    <div className="md:col-span-4">
                      <InlineError error={formError} />
                    </div>
                  )}
                </form>
              </Section>

          <Section title="Insulation & time constants">
            <TableWrap>
              <Table>
                <thead>
                  <Tr>
                    <Th>Pipe</Th>
                    <Th>Material</Th>
                    <Th>Exposure</Th>
                    <Th numeric>τ (min)</Th>
                    <Th>Insulation</Th>
                  </Tr>
                </thead>
                <tbody>
                  {pipes.slice(0, 20).map((p) => (
                    <Tr key={p.id}>
                      <Td className="font-medium text-fg">{p.label}</Td>
                      <Td>{p.material} {p.diameterMm}mm</Td>
                      <Td>{p.exposure}</Td>
                      <Td numeric>{(timeConstantSec(p) / 60).toFixed(1)}</Td>
                      <Td>
                        <Select
                          aria-label={`Insulation for ${p.label}`}
                          value={p.insulation}
                          disabled={saving}
                          onChange={async (e) => {
                            setSaving(true);
                            try {
                              await updatePipeInsulation(store, p.id, e.target.value as PipeInsulation);
                              await reload();
                            } finally {
                              setSaving(false);
                            }
                          }}
                        >
                          <option value="none">none</option>
                          <option value="foam">foam</option>
                          <option value="heat-trace">heat-trace</option>
                        </Select>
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
