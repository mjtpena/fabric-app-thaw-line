import { useCallback, useMemo, useState } from 'react';

import { useAsync, usePolling } from '@x10/shared/lib';
import { AppShell, useApp } from '@x10/shared/runtime';
import {
  Badge,
  Button,
  DataState,
  FloatingPanel,
  Legend,
  LensBar,
  Select,
  StagePage,
  StatusDot,
  Table,
  TableWrap,
  Td,
  Th,
  TodayPanel,
  Tr,
  ViewAsSwitch,
  ViewToggle,
  useHotkeys,
  type TodayItem,
} from '@x10/shared/ui';

import { PlumbingBlueprint, type BlueprintLens } from '../components/PlumbingBlueprint';
import { THERMAL_CONFIG } from '../domain/config';
import { loadWorkspace, logProtectiveAction, updateBuildingMode } from '../domain/store';
import { simulatePipe, type PipeForecast, type PipeStatus } from '../domain/thermal';
import type { ProtectiveActionKind, Schema } from '../model';

const LENSES: Array<{ value: BlueprintLens; label: string }> = [
  { value: 'temp', label: 'Pipe temp' },
  { value: 'hours', label: 'Hours to freeze' },
  { value: 'ice', label: 'Ice fraction' },
  { value: 'exposure', label: 'Exposure' },
  { value: 'actions', label: 'Actions pending' },
];

const STATUS_TONE: Record<PipeStatus, 'ok' | 'warn' | 'bad' | 'info' | 'neutral'> = {
  ok: 'ok',
  cold: 'info',
  freezing: 'warn',
  'burst-risk': 'bad',
  drained: 'neutral',
};

export function HomePage() {
  const { store, me } = useApp<Schema>();
  const [view, setView] = useState<'stage' | 'list'>('stage');
  const [lens, setLens] = useState<BlueprintLens>('temp');
  const [roleView, setRoleView] = useState<'manager' | 'technician'>(me.isAdmin ? 'manager' : 'technician');
  const [selectedBuildingId, setSelectedBuildingId] = useState<string>('');
  const [selectedPipeId, setSelectedPipeId] = useState<string | null>(null);
  const [hourIndex, setHourIndex] = useState(14);
  const [previewAction, setPreviewAction] = useState<ProtectiveActionKind | 'heat-trace' | null>(null);
  const [saving, setSaving] = useState(false);

  const load = useCallback(() => loadWorkspace(store), [store]);
  const state = useAsync(load, [load]);
  const { data, reload } = state;
  usePolling(reload, 5000);

  useHotkeys({
    '1': () => setLens('temp'),
    '2': () => setLens('hours'),
    '3': () => setLens('ice'),
    '4': () => setLens('exposure'),
    '5': () => setLens('actions'),
    v: () => setRoleView((r) => (r === 'manager' ? 'technician' : 'manager')),
  });

  const buildings = data?.buildings ?? [];
  const activeBuilding = useMemo(() => {
    if (buildings.length === 0) return null;
    const found = buildings.find((b) => b.id === selectedBuildingId);
    if (found) return found;
    // Default to the vacant holiday building (North Annex)
    return buildings.find((b) => !b.occupied) ?? buildings[0];
  }, [buildings, selectedBuildingId]);

  const allForecasts = useMemo(() => {
    if (!data) return new Map<string, PipeForecast>();
    const map = new Map<string, PipeForecast>();
    for (const p of data.pipes) {
      const b = data.buildings.find((x) => x.id === p.buildingId);
      if (!b) continue;
      const hours = data.siteHours.filter((h) => h.site === b.site);
      const preview = p.id === selectedPipeId && previewAction ? { previewAction } : {};
      map.set(p.id, simulatePipe(p, b, hours, data.actions, preview));
    }
    return map;
  }, [data, selectedPipeId, previewAction]);

  const buildingForecasts = useMemo(() => {
    if (!activeBuilding || !data) return [];
    return data.pipes
      .filter((p) => p.buildingId === activeBuilding.id)
      .map((p) => allForecasts.get(p.id)!)
      .filter(Boolean);
  }, [activeBuilding, data, allForecasts]);

  const selectedForecast = useMemo(
    () => buildingForecasts.find((f) => f.pipe.id === selectedPipeId) ?? null,
    [buildingForecasts, selectedPipeId],
  );

  // Today items: burst-risk pipes, occupied buildings, silent sensors (>12h), unsigned closures
  const todayItems = useMemo<TodayItem[]>(() => {
    if (!data) return [];
    const items: TodayItem[] = [];

    // 1. Burst-risk pipes
    const burstPipes = Array.from(allForecasts.values())
      .filter((f) => f.worstStatus === 'burst-risk' && !f.isDrained)
      .sort((a, b) => (a.hoursToBurstRisk ?? 99) - (b.hoursToBurstRisk ?? 99));

    for (const f of burstPipes.slice(0, 3)) {
      const b = data.buildings.find((x) => x.id === f.pipe.buildingId);
      items.push({
        id: `pipe:${f.pipe.id}`,
        title: `${f.pipe.label} reaches burst risk`,
        severity: 'bad',
        meta: `${b?.name ?? 'Building'} · ~${f.hoursToBurstRisk ?? '?'}h · ${Math.round(f.maxIceFraction * 100)}% ice`,
      });
    }

    // 2. Occupied-mode buildings in closure week
    for (const b of data.buildings.filter((x) => x.occupied)) {
      items.push({
        id: `bldg:${b.id}`,
        title: `${b.name} still in occupied mode`,
        severity: 'warn',
        meta: `Holding 20°C (setback ${b.setbackC}°C)`,
      });
    }

    // 3. Silent sensors (>12h)
    const latestReadingByPipe = new Map<string, number>();
    for (const r of data.readings) {
      const ts = Date.parse(r.at);
      const prev = latestReadingByPipe.get(r.pipeId) ?? 0;
      if (ts > prev) latestReadingByPipe.set(r.pipeId, ts);
    }
    const maxTs = Math.max(...Array.from(latestReadingByPipe.values()), 0);
    if (maxTs > 0) {
      for (const [pipeId, ts] of latestReadingByPipe.entries()) {
        const silentH = (maxTs - ts) / 3600_000;
        if (silentH >= THERMAL_CONFIG.sensorSilentHours) {
          const p = data.pipes.find((x) => x.id === pipeId);
          if (p) {
            items.push({
              id: `pipe:${p.id}`,
              title: `Sensor silent on ${p.label}`,
              severity: 'info',
              meta: `No reading for ${Math.round(silentH)}h`,
            });
            break;
          }
        }
      }
    }

    return items.slice(0, 5);
  }, [data, allForecasts]);

  const handleSelectToday = (item: TodayItem) => {
    const id = item.id;
    if (id.startsWith('pipe:')) {
      const pid = id.slice(5);
      const p = data?.pipes.find((x) => x.id === pid);
      if (p) {
        setSelectedBuildingId(p.buildingId);
        setSelectedPipeId(p.id);
        setPreviewAction(null);
      }
    } else if (id.startsWith('bldg:')) {
      setSelectedBuildingId(id.slice(5));
      setSelectedPipeId(null);
    }
  };

  const handleLogPreviewAction = async () => {
    if (!selectedForecast || !previewAction || previewAction === 'heat-trace') return;
    setSaving(true);
    try {
      await logProtectiveAction(store, {
        pipeId: selectedForecast.pipe.id,
        kind: previewAction,
        note: `Logged from blueprint preview (${roleView}).`,
        doneBy: me.sub,
      });
      setPreviewAction(null);
      await reload();
    } finally {
      setSaving(false);
    }
  };

  const handleToggleOccupied = async () => {
    if (!activeBuilding) return;
    setSaving(true);
    try {
      await updateBuildingMode(store, activeBuilding.id, { occupied: !activeBuilding.occupied });
      await reload();
    } finally {
      setSaving(false);
    }
  };

  const burstCount = buildingForecasts.filter((f) => f.worstStatus === 'burst-risk').length;

  return (
    <AppShell immersive>
      <DataState state={state} isEmpty={() => !activeBuilding}>
        {() => {
          const bldg = activeBuilding!;
          return (
          <StagePage
            label="Frosting plumbing blueprint"
            view={view}
            title={bldg.name}
            meta={`${burstCount} burst-risk · ${bldg.occupied ? 'Occupied 20°C' : `Vacant ${bldg.setbackC}°C`}`}
            breadcrumb={[{ label: 'All sites', onClick: () => setSelectedPipeId(null) }]}
            topRight={
              <div className="flex items-center gap-2">
                <Select
                  aria-label="Building"
                  value={bldg.id}
                  onChange={(e) => {
                    setSelectedBuildingId(e.target.value);
                    setSelectedPipeId(null);
                    setPreviewAction(null);
                  }}
                >
                  {buildings.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.name} ({b.occupied ? '20°C' : `${b.setbackC}°C`})
                    </option>
                  ))}
                </Select>
                <ViewToggle value={view} onChange={setView} stageLabel="Blueprint" glass={view === 'stage'} />
              </div>
            }
            lenses={<LensBar lenses={LENSES} value={lens} onChange={(v) => setLens(v as BlueprintLens)} />}
            legend={
              <Legend
                title="Pipe state"
                collapsible
                items={[
                  { label: 'Burst risk (φ ≥ 60%)', color: '#dc2626' },
                  { label: 'Freezing (≤ 0°C)', color: '#0284c7' },
                  { label: 'Cold (< 3°C)', color: '#2563eb' },
                  { label: 'Safe / ok', color: '#0d9488' },
                  { label: 'Drained', color: '#64748b' },
                ]}
              />
            }
            bottomRight={
              <ViewAsSwitch
                options={[
                  { value: 'manager', label: 'Manager' },
                  { value: 'technician', label: 'Technician' },
                ]}
                value={roleView}
                onChange={(v) => setRoleView(v as 'manager' | 'technician')}
              />
            }
            side={
              <TodayPanel
                bare
                items={todayItems}
                activeId={selectedPipeId ? `pipe:${selectedPipeId}` : undefined}
                onSelect={handleSelectToday}
              />
            }
            sideCount={todayItems.length}
            stage={
              <div className="relative h-full w-full md:w-[calc(100%-var(--side-w,0px))]">
                <PlumbingBlueprint
                  building={bldg}
                  forecasts={buildingForecasts}
                  hourIndex={hourIndex}
                  lens={lens}
                  selectedPipeId={selectedPipeId}
                  onSelectPipe={(id) => {
                    setSelectedPipeId(id);
                    setPreviewAction(null);
                  }}
                />

                {/* 48-hour forecast scrubber */}
                <div className="pointer-events-auto absolute left-3 right-24 top-3 z-10 flex flex-wrap items-center gap-2.5 rounded-xl border border-border/70 bg-surface/85 px-3 py-1.5 backdrop-blur-md md:bottom-16 md:left-56 md:right-4 md:top-auto">
                  <span className="text-xs font-medium text-muted">48h forecast</span>
                  <input
                    type="range"
                    min={0}
                    max={Math.max(0, (buildingForecasts[0]?.series.length ?? 48) - 1)}
                    value={hourIndex}
                    onChange={(e) => setHourIndex(Number(e.target.value))}
                    aria-label="Forecast hour scrubber"
                    data-testid="hour-scrubber"
                    className="h-1.5 flex-1 cursor-pointer accent-[var(--accent-9)]"
                  />
                  <span className="font-mono text-xs text-fg">+{hourIndex}h</span>
                  <Button size="sm" variant="secondary" disabled={saving} onClick={handleToggleOccupied}>
                    {bldg.occupied ? 'Switch to vacant' : 'Switch to occupied'}
                  </Button>
                </div>

                {/* Selected pipe floating inspector + protection preview */}
                {selectedForecast && (
                  <FloatingPanel
                    className="pointer-events-auto absolute right-4 top-16 z-20 w-72 space-y-2.5 p-3.5"
                    aria-label="Pipe thermal inspector"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p className="text-sm font-semibold text-fg">{selectedForecast.pipe.label}</p>
                        <p className="text-xs text-muted">
                          {selectedForecast.pipe.material} · {selectedForecast.pipe.diameterMm} mm ·{' '}
                          {selectedForecast.pipe.exposure}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => setSelectedPipeId(null)}
                        className="text-xs text-muted hover:text-fg"
                        aria-label="Close inspector"
                      >
                        ✕
                      </button>
                    </div>

                    <div className="grid grid-cols-3 gap-2 rounded-lg bg-bg/60 p-2 font-mono text-xs">
                      <div>
                        <div className="text-[10px] text-muted">Min T</div>
                        <div className="font-semibold text-fg">{selectedForecast.minTempC}°C</div>
                      </div>
                      <div>
                        <div className="text-[10px] text-muted">Max ice</div>
                        <div className="font-semibold text-fg">
                          {Math.round(selectedForecast.maxIceFraction * 100)}%
                        </div>
                      </div>
                      <div>
                        <div className="text-[10px] text-muted">Status</div>
                        <Badge tone={STATUS_TONE[selectedForecast.worstStatus]}>{selectedForecast.worstStatus}</Badge>
                      </div>
                    </div>

                    <div className="space-y-1.5">
                      <p className="text-xs font-medium text-muted">Preview protection</p>
                      <div className="flex flex-wrap gap-1">
                        {(['drip', 'heat-trace', 'heat-on', 'drain'] as const).map((kind) => (
                          <Button
                            key={kind}
                            size="sm"
                            variant={previewAction === kind ? 'primary' : 'secondary'}
                            onClick={() => setPreviewAction((p) => (p === kind ? null : kind))}
                          >
                            {kind}
                          </Button>
                        ))}
                      </div>
                      {previewAction && previewAction !== 'heat-trace' && (
                        <Button size="sm" variant="primary" disabled={saving} onClick={handleLogPreviewAction}>
                          Record {previewAction} action
                        </Button>
                      )}
                    </div>
                  </FloatingPanel>
                )}
              </div>
            }
            list={
              <TableWrap>
                <Table>
                  <thead>
                    <Tr>
                      <Th>Pipe</Th>
                      <Th>Material</Th>
                      <Th>Exposure</Th>
                      <Th>Insulation</Th>
                      <Th numeric>Min °C</Th>
                      <Th numeric>Freeze in</Th>
                      <Th numeric>Max ice</Th>
                      <Th>Status</Th>
                    </Tr>
                  </thead>
                  <tbody>
                    {buildingForecasts.map((f) => (
                      <Tr
                        key={f.pipe.id}
                        className="cursor-pointer"
                        onClick={() => {
                          setSelectedPipeId(f.pipe.id);
                          setView('stage');
                        }}
                      >
                        <Td className="font-medium text-fg">{f.pipe.label}</Td>
                        <Td>{f.pipe.material} {f.pipe.diameterMm}mm</Td>
                        <Td>{f.pipe.exposure}</Td>
                        <Td>{f.pipe.insulation}</Td>
                        <Td numeric>{f.minTempC.toFixed(1)}</Td>
                        <Td numeric>{f.hoursToFreeze !== null ? `${f.hoursToFreeze}h` : '—'}</Td>
                        <Td numeric>{Math.round(f.maxIceFraction * 100)}%</Td>
                        <Td>
                          <span className="inline-flex items-center gap-1.5">
                            <StatusDot tone={STATUS_TONE[f.worstStatus]} />
                            <span>{f.worstStatus}</span>
                          </span>
                        </Td>
                      </Tr>
                    ))}
                  </tbody>
                </Table>
              </TableWrap>
            }
          />
          );
        }}
      </DataState>
    </AppShell>
  );
}
