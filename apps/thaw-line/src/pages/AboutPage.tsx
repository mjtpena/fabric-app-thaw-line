import { AppShell } from '@x10/shared/runtime';
import { Callout, PageHeader, Section, Table, TableWrap, Td, Th, Tr } from '@x10/shared/ui';

import { THERMAL_CONFIG } from '../domain/config';

export function AboutPage() {
  return (
    <AppShell>
      <div className="mx-auto max-w-4xl space-y-6 p-4 md:p-6">
        <PageHeader title="About Thaw Line" />

        <Section title="What it does">
          <p className="text-sm text-fg">
            Thaw Line runs a per-pipe thermal cooling and freezing model across a 48-hour winter forecast when buildings
            step down to holiday setback temperatures. Facilities teams preview the effect of a trickle drip, heat trace,
            or drain-down before signing off a building for closure.
          </p>
        </Section>

        <Section title="Thermal model & thresholds">
          <TableWrap>
            <Table>
              <thead>
                <Tr>
                  <Th>Parameter</Th>
                  <Th>Value</Th>
                </Tr>
              </thead>
              <tbody>
                <Tr>
                  <Td>Occupied indoor temperature</Td>
                  <Td numeric>{THERMAL_CONFIG.occupiedTempC} °C</Td>
                </Tr>
                <Tr>
                  <Td>Heat-on protection floor</Td>
                  <Td numeric>{THERMAL_CONFIG.heatOnTempC} °C</Td>
                </Tr>
                <Tr>
                  <Td>Heat-trace minimum temperature</Td>
                  <Td numeric>{THERMAL_CONFIG.heatTraceMinC} °C</Td>
                </Tr>
                <Tr>
                  <Td>Drip protection floor (for T_eff ≥ {THERMAL_CONFIG.dripMinAmbientC} °C)</Td>
                  <Td numeric>{THERMAL_CONFIG.dripFloorC} °C</Td>
                </Tr>
                <Tr>
                  <Td>Burst-risk ice fraction threshold (φ)</Td>
                  <Td numeric>{THERMAL_CONFIG.burstIceFraction * 100}%</Td>
                </Tr>
                <Tr>
                  <Td>Closure override minimum reason</Td>
                  <Td numeric>{THERMAL_CONFIG.overrideReasonMinChars} chars</Td>
                </Tr>
              </tbody>
            </Table>
          </TableWrap>
        </Section>

        <Callout tone="info" title="Operational guidance">
          Thaw Line supports facilities winterization planning and holiday closure sign-off; it is not engineering,
          insurance, or building-code advice.
        </Callout>
      </div>
    </AppShell>
  );
}
