import { useCallback, useMemo, useState } from 'react';

import { SimpleLineChart } from '@x10/shared/charts';
import { useAsync } from '@x10/shared/lib';
import { AppShell, useApp } from '@x10/shared/runtime';
import {
  Button,
  DataState,
  Field,
  Input,
  PageHeader,
  Section,
  Select,
  Stat,
  StatStrip,
} from '@x10/shared/ui';

import { addSiteHour, loadWorkspace } from '../domain/store';
import type { Schema } from '../model';

export function FrostWatchPage() {
  const { store, me } = useApp<Schema>();
  const load = useCallback(() => loadWorkspace(store), [store]);
  const state = useAsync(load, [load]);
  const { data, reload } = state;

  const [site, setSite] = useState('North Ridge');
  const [tempC, setTempC] = useState('-14');
  const [windKmh, setWindKmh] = useState('22');
  const [saving, setSaving] = useState(false);

  const sites = useMemo(
    () => Array.from(new Set((data?.siteHours ?? []).map((h) => h.site))),
    [data],
  );
  const activeSite = sites.includes(site) ? site : sites[0] ?? 'North Ridge';

  const hours = useMemo(
    () => (data?.siteHours ?? []).filter((h) => h.site === activeSite),
    [data, activeSite],
  );

  const minTemp = hours.length ? Math.min(...hours.map((h) => h.tempC)) : 0;
  const maxWind = hours.length ? Math.max(...hours.map((h) => h.windKmh)) : 0;
  const subZeroHours = hours.filter((h) => h.tempC <= 0).length;

  const chartData = hours.map((h, i) => ({
    label: `+${i}h`,
    tempC: h.tempC,
    windKmh: h.windKmh,
  }));

  const handleAddHour = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const lastIso = hours[hours.length - 1]?.hour ?? new Date().toISOString();
      const nextIso = new Date(Date.parse(lastIso) + 3600_000).toISOString();
      await addSiteHour(store, {
        site: activeSite,
        hour: nextIso,
        tempC: Number(tempC),
        windKmh: Number(windKmh),
        createdBy: me.sub,
      });
      await reload();
    } finally {
      setSaving(false);
    }
  };

  return (
    <AppShell>
      <div className="mx-auto max-w-5xl space-y-6 p-4 md:p-6">
        <PageHeader
          title="Frost watch"
          actions={
            <Select aria-label="Site" value={activeSite} onChange={(e) => setSite(e.target.value)}>
              {sites.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </Select>
          }
        />

        <DataState state={state} isEmpty={() => hours.length === 0}>
          {() => (
            <>
              <StatStrip>
                <Stat label="Forecast low" value={`${minTemp.toFixed(1)}°C`} tone={minTemp <= -10 ? 'bad' : 'warn'} />
                <Stat label="Peak wind" value={`${maxWind.toFixed(0)} km/h`} />
                <Stat label="Sub-zero hours" value={`${subZeroHours}h`} />
                <Stat label="Horizon" value={`${hours.length}h`} />
              </StatStrip>

              <Section title="48-hour temperature curve">
                <SimpleLineChart
                  title="48-hour air temperature"
                  summary={`Forecast air temperature for ${activeSite}, dropping to ${minTemp.toFixed(1)}°C.`}
                  data={chartData}
                  xKey="label"
                  series={[{ key: 'tempC', label: 'Air temp (°C)' }]}
                  height={240}
                />
              </Section>

              <Section title="Append forecast hour">
                <form onSubmit={handleAddHour} className="grid gap-3 md:grid-cols-3">
                  <Field htmlFor="fw-temp" label="Air temp (°C)">
                    <Input id="fw-temp" type="number" step="0.5" value={tempC} onChange={(e) => setTempC(e.target.value)} required />
                  </Field>
                  <Field htmlFor="fw-wind" label="Wind (km/h)">
                    <Input id="fw-wind" type="number" step="1" value={windKmh} onChange={(e) => setWindKmh(e.target.value)} required />
                  </Field>
                  <div className="flex items-end">
                    <Button type="submit" variant="primary" disabled={saving} className="w-full">
                      Append hour
                    </Button>
                  </div>
                </form>
              </Section>
            </>
          )}
        </DataState>
      </div>
    </AppShell>
  );
}
