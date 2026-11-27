import { describe, expect, it } from 'vitest';

import { PermissionError, RuleError } from './errors';

import type { Building, Pipe, SensorReading, SiteHour } from '../model';
import {
  effectiveAmbientC,
  fitCalibrationK,
  simulatePipe,
  stepTemperature,
  timeConstantSec,
  validateBuildingClosure,
} from './thermal';

const makeBuilding = (overrides: Partial<Building> = {}): Building => ({
  id: 'b-1',
  name: 'North Annex',
  site: 'North Ridge',
  occupied: false,
  setbackC: 5,
  closedForHoliday: false,
  closureReason: null,
  closedBy: null,
  closedAt: null,
  createdBy: 'demo-admin',
  ...overrides,
});

const makePipe = (overrides: Partial<Pipe> = {}): Pipe => ({
  id: 'p-1',
  buildingId: 'b-1',
  label: 'West Roof Riser',
  material: 'copper',
  diameterMm: 15,
  insulation: 'none',
  exposure: 'exterior',
  lengthM: 12,
  exposedFraction: 0.8,
  flowing: false,
  floor: 2,
  calibrationK: 1,
  createdBy: 'demo-admin',
  ...overrides,
});

const makeHours = (tempC: number, count = 48, windKmh = 15): SiteHour[] =>
  Array.from({ length: count }, (_, i) => ({
    id: `h-${i}`,
    site: 'North Ridge',
    hour: new Date(Date.UTC(2026, 11, 24, i, 0, 0)).toISOString(),
    tempC,
    windKmh,
    createdBy: 'demo-admin',
  }));

describe('Thaw Line thermal model', () => {
  it('AC1: exact exponential step matches closed form to 1e-9', () => {
    const t0 = 18;
    const tEff = -12;
    const dt = 3600;
    const tau = 600;
    const closedForm = tEff + (t0 - tEff) * Math.exp(-dt / tau);
    expect(Math.abs(stepTemperature(t0, tEff, dt, tau) - closedForm)).toBeLessThan(1e-9);

    // 15 mm bare copper pipe has tau ~ 10 minutes (600 s)
    const bareCopper15 = makePipe({ material: 'copper', diameterMm: 15, insulation: 'none' });
    const tauCopper = timeConstantSec(bareCopper15);
    expect(tauCopper).toBeGreaterThan(450);
    expect(tauCopper).toBeLessThan(850);
  });

  it('Rule 1: effective ambient applies exposure factor and exterior wind multiplier', () => {
    expect(effectiveAmbientC(-10, 25, true, 5, 'interior')).toBeCloseTo(20 + 0.1 * (-10 - 20), 6);
    expect(effectiveAmbientC(-10, 25, false, 5, 'exterior')).toBeCloseTo(5 + 1.0 * (-10 - 5) * 1.5, 6);
  });

  it('AC2: vacant at 5 °C reaches burst-risk where occupied at 20 °C stays ok', () => {
    const pipe = makePipe({ exposure: 'wall-cavity', insulation: 'none', diameterMm: 15 });
    const hours = makeHours(-12, 48, 10);
    const vacant = simulatePipe(pipe, makeBuilding({ occupied: false, setbackC: 5 }), hours);
    const occupied = simulatePipe(pipe, makeBuilding({ occupied: true, setbackC: 5 }), hours);

    expect(vacant.worstStatus).toBe('burst-risk');
    expect(occupied.worstStatus).toBe('ok');
  });

  it('AC3: heat-trace never drops below 4 °C; drip stays >= 0.5 °C above -10 °C', () => {
    const pipe = makePipe({ exposure: 'exterior', insulation: 'none' });
    const building = makeBuilding({ occupied: false, setbackC: 5 });

    const heatTraceForecast = simulatePipe(pipe, building, makeHours(-18, 24, 20), [], {
      previewAction: 'heat-trace',
    });
    expect(heatTraceForecast.minTempC).toBeGreaterThanOrEqual(4);

    // T_eff = 5 + 1.0 * (-6 - 5) * (1 + 0/50) = -6 >= -10
    const dripForecast = simulatePipe(pipe, building, makeHours(-6, 24, 0), [], {
      previewAction: 'drip',
    });
    expect(dripForecast.minTempC).toBeGreaterThanOrEqual(0.5);
  });

  it('AC4: golden-section calibration fits k and reduces SSE on sensor readings', () => {
    const building = makeBuilding({ occupied: false, setbackC: 5 });
    const pipe = makePipe({ exposure: 'crawlspace', insulation: 'foam', calibrationK: 1.0 });
    const hours = makeHours(-14, 12, 10);

    // Generate synthetic readings with true k = 2.2
    const truePipe = { ...pipe, calibrationK: 2.2 };
    const trueTau = timeConstantSec(truePipe);
    const readings: SensorReading[] = [];
    let t = 12;
    for (let i = 0; i < 8; i++) {
      const at = hours[i].hour;
      readings.push({ id: `r-${i}`, pipeId: pipe.id, at, surfaceC: Number(t.toFixed(3)) });
      const tEff = effectiveAmbientC(hours[i].tempC, hours[i].windKmh, false, 5, pipe.exposure);
      t = stepTemperature(t, tEff, 3600, trueTau);
    }

    const fit = fitCalibrationK(pipe, building, readings, hours);
    expect(fit.sseAfter).toBeLessThan(fit.sseBefore);
    expect(fit.k).toBeCloseTo(2.2, 1);
  });

  it('AC5: closing building with unprotected burst-risk pipe requires admin + 30-char reason', () => {
    const pipe = makePipe({ exposure: 'exterior', insulation: 'none' });
    const forecast = simulatePipe(pipe, makeBuilding(), makeHours(-14, 48, 20));
    expect(forecast.worstStatus).toBe('burst-risk');

    expect(() => validateBuildingClosure([forecast], false, 'A very long reason from a technician who is not admin')).toThrow(
      PermissionError,
    );
    expect(() => validateBuildingClosure([forecast], true, 'Too short reason')).toThrow(RuleError);
    expect(() =>
      validateBuildingClosure(
        [forecast],
        true,
        'Manual walk-through scheduled every 6 hours by on-call facilities crew.',
      ),
    ).not.toThrow();
  });
});
