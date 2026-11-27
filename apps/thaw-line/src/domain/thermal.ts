import { PermissionError, RuleError } from './errors';

import type {
  Building,
  Pipe,
  PipeExposure,
  PipeInsulation,
  PipeMaterial,
  ProtectiveAction,
  ProtectiveActionKind,
  SensorReading,
  SiteHour,
} from '../model';
import { THERMAL_CONFIG } from './config';

export type PipeStatus = 'ok' | 'cold' | 'freezing' | 'burst-risk' | 'drained';

export interface HourlyPipeState {
  hourIndex: number;
  hour: string;
  tEffC: number;
  tempC: number;
  iceFraction: number;
  status: PipeStatus;
}

export interface PipeForecast {
  pipe: Pipe;
  tauSec: number;
  heatCapacityJPerMK: number;
  lossWPerMK: number;
  series: HourlyPipeState[];
  minTempC: number;
  maxIceFraction: number;
  hoursToFreeze: number | null;
  hoursToBurstRisk: number | null;
  worstStatus: PipeStatus;
  isDrained: boolean;
  hasProtection: boolean;
  activeActions: ProtectiveActionKind[];
}

export interface PreviewOptions {
  /** Preview a hypothetical protective action without saving it. */
  previewAction?: ProtectiveActionKind | 'heat-trace' | null;
  /** Override building occupied flag for what-if comparison. */
  occupiedOverride?: boolean;
  /** Override building setbackC for what-if comparison. */
  setbackOverrideC?: number;
}

export interface CalibrationFit {
  k: number;
  sseBefore: number;
  sseAfter: number;
  sampleCount: number;
}

/** Rule 1: Effective surrounding temperature T_eff (°C). */
export function effectiveAmbientC(
  tempAirC: number,
  windKmh: number,
  occupied: boolean,
  setbackC: number,
  exposure: PipeExposure,
  heatOn = false,
): number {
  const tIn = occupied
    ? THERMAL_CONFIG.occupiedTempC
    : heatOn
      ? Math.max(setbackC, THERMAL_CONFIG.heatOnTempC)
      : setbackC;
  const f = THERMAL_CONFIG.exposureFactor[exposure];
  const windMult = exposure === 'exterior' ? 1 + Math.max(0, windKmh) / THERMAL_CONFIG.windFactorDivisor : 1;
  return tIn + f * (tempAirC - tIn) * windMult;
}

/** Rule 2a: Heat capacity per metre C' (J/(m·K)) of water + pipe wall. */
export function heatCapacityPerM(material: PipeMaterial, diameterMm: number): number {
  const mat = THERMAL_CONFIG.materialProps[material];
  const dOutM = Math.max(8, diameterMm) / 1000;
  const wallM = mat.wallMm / 1000;
  const dInM = Math.max(0.004, dOutM - 2 * wallM);
  const aWater = (Math.PI * dInM * dInM) / 4;
  const aWall = (Math.PI * (dOutM * dOutM - dInM * dInM)) / 4;
  return (
    THERMAL_CONFIG.waterDensity * THERMAL_CONFIG.waterSpecificHeat * aWater +
    mat.density * mat.specificHeat * aWall
  );
}

/** Water cross-sectional area A_w (m^2) for latent heat calculation. */
export function waterAreaM2(material: PipeMaterial, diameterMm: number): number {
  const mat = THERMAL_CONFIG.materialProps[material];
  const dOutM = Math.max(8, diameterMm) / 1000;
  const dInM = Math.max(0.004, dOutM - 2 * (mat.wallMm / 1000));
  return (Math.PI * dInM * dInM) / 4;
}

/** Rule 2b: Thermal loss per metre per kelvin L' (W/(m·K)). */
export function lossPerM(insulation: PipeInsulation, calibrationK = 1): number {
  const k = Math.max(THERMAL_CONFIG.calibrationMinK, Math.min(THERMAL_CONFIG.calibrationMaxK, calibrationK || 1));
  return THERMAL_CONFIG.baseLossWPerMK[insulation] * k;
}

/** Rule 2c: Thermal time constant tau = C' / L' (seconds). */
export function timeConstantSec(pipe: Pick<Pipe, 'material' | 'diameterMm' | 'insulation' | 'calibrationK'>): number {
  const cPrime = heatCapacityPerM(pipe.material, pipe.diameterMm);
  const lPrime = lossPerM(pipe.insulation, pipe.calibrationK);
  return cPrime / lPrime;
}

/** Rule 2d: Exact exponential cooling step T_{k+1} = T_eff + (T_k - T_eff) * exp(-dt / tau). */
export function stepTemperature(t0: number, tEff: number, dtSec: number, tauSec: number): number {
  if (dtSec <= 0 || tauSec <= 0) return t0;
  return tEff + (t0 - tEff) * Math.exp(-dtSec / tauSec);
}

/** Classify pipe status at a given temperature, ice fraction, flow, and drained state. */
export function classifyStatus(tempC: number, iceFraction: number, flowing: boolean, drained: boolean): PipeStatus {
  if (drained) return 'drained';
  if (iceFraction >= THERMAL_CONFIG.burstIceFraction && !flowing) return 'burst-risk';
  if (tempC <= THERMAL_CONFIG.freezeThresholdC) return 'freezing';
  if (tempC < THERMAL_CONFIG.coldThresholdC) return 'cold';
  return 'ok';
}

const STATUS_SEVERITY: Record<PipeStatus, number> = {
  drained: 0,
  ok: 1,
  cold: 2,
  freezing: 3,
  'burst-risk': 4,
};

/** Rules 1–4: Simulate a pipe across the sorted hourly site forecast. */
export function simulatePipe(
  pipe: Pipe,
  building: Building,
  siteHours: SiteHour[],
  actions: ProtectiveAction[] = [],
  options: PreviewOptions = {},
): PipeForecast {
  const pipeActions = actions.filter((a) => a.pipeId === pipe.id).map((a) => a.kind);
  const activeActions = [...pipeActions];
  if (options.previewAction && options.previewAction !== 'heat-trace') {
    activeActions.push(options.previewAction);
  }

  const effectiveInsulation: PipeInsulation =
    options.previewAction === 'heat-trace'
      ? 'heat-trace'
      : activeActions.includes('insulate') && pipe.insulation === 'none'
        ? 'foam'
        : pipe.insulation;

  const isDrained = activeActions.includes('drain') || activeActions.includes('valve-off');
  const isDripping = pipe.flowing || activeActions.includes('drip');
  const isHeatOn = activeActions.includes('heat-on');
  const isHeatTrace = effectiveInsulation === 'heat-trace';
  const occupied = options.occupiedOverride ?? building.occupied;
  const setbackC = options.setbackOverrideC ?? building.setbackC;

  const cPrime = heatCapacityPerM(pipe.material, pipe.diameterMm);
  const lPrime = lossPerM(effectiveInsulation, pipe.calibrationK);
  const tauSec = cPrime / lPrime;
  const aWater = waterAreaM2(pipe.material, pipe.diameterMm);
  const latentEnergyPerM = THERMAL_CONFIG.waterDensity * aWater * THERMAL_CONFIG.waterLatentHeat;

  const sortedHours = [...siteHours].sort((a, b) => a.hour.localeCompare(b.hour));
  const initialTempC = occupied ? THERMAL_CONFIG.occupiedTempC : Math.max(setbackC, 8);

  let tempC = initialTempC;
  let iceFraction = 0;
  let minTempC = initialTempC;
  let maxIceFraction = 0;
  let hoursToFreeze: number | null = null;
  let hoursToBurstRisk: number | null = null;
  let worstStatus: PipeStatus = isDrained ? 'drained' : 'ok';

  const dtSec = 3600;
  const series: HourlyPipeState[] = sortedHours.map((sh, idx) => {
    const tEff = effectiveAmbientC(sh.tempC, sh.windKmh, occupied, setbackC, pipe.exposure, isHeatOn);

    if (isDrained) {
      tempC = stepTemperature(tempC, tEff, dtSec, tauSec);
      iceFraction = 0;
    } else if (isHeatTrace) {
      const next = stepTemperature(tempC, tEff, dtSec, tauSec);
      tempC = Math.max(THERMAL_CONFIG.heatTraceMinC, next);
      iceFraction = 0;
    } else {
      const next = stepTemperature(tempC, tEff, dtSec, tauSec);

      if (isDripping && tEff >= THERMAL_CONFIG.dripMinAmbientC) {
        tempC = Math.max(THERMAL_CONFIG.dripFloorC, next);
        iceFraction = Math.max(0, iceFraction - 0.1);
      } else if (next <= 0 && tEff < 0) {
        tempC = 0;
        const rawDPhi = (lPrime * (0 - tEff) * dtSec) / latentEnergyPerM;
        const factor = isDripping ? THERMAL_CONFIG.dripIceFactor : 1;
        iceFraction = Math.min(1, iceFraction + rawDPhi * factor);
      } else if (next > 0 && iceFraction > 0) {
        const meltDPhi = (lPrime * Math.max(0, tEff) * dtSec) / latentEnergyPerM;
        iceFraction = Math.max(0, iceFraction - meltDPhi);
        tempC = iceFraction > 0 ? 0 : next;
      } else {
        tempC = next;
      }
    }

    const status = classifyStatus(tempC, iceFraction, isDripping, isDrained);
    if (tempC < minTempC) minTempC = tempC;
    if (iceFraction > maxIceFraction) maxIceFraction = iceFraction;
    if (hoursToFreeze === null && (status === 'freezing' || status === 'burst-risk')) {
      hoursToFreeze = idx + 1;
    }
    if (hoursToBurstRisk === null && status === 'burst-risk') {
      hoursToBurstRisk = idx + 1;
    }
    if (STATUS_SEVERITY[status] > STATUS_SEVERITY[worstStatus]) {
      worstStatus = status;
    }

    return {
      hourIndex: idx,
      hour: sh.hour,
      tEffC: Number(tEff.toFixed(2)),
      tempC: Number(tempC.toFixed(2)),
      iceFraction: Number(iceFraction.toFixed(3)),
      status,
    };
  });

  return {
    pipe,
    tauSec,
    heatCapacityJPerMK: cPrime,
    lossWPerMK: lPrime,
    series,
    minTempC: Number(minTempC.toFixed(2)),
    maxIceFraction: Number(maxIceFraction.toFixed(3)),
    hoursToFreeze,
    hoursToBurstRisk,
    worstStatus,
    isDrained,
    hasProtection: activeActions.length > 0 || isHeatTrace,
    activeActions: Array.from(new Set(activeActions)),
  };
}

/** Rule 4: Fit per-pipe calibration k via golden-section search against >= 6 sensor readings. */
export function fitCalibrationK(
  pipe: Pipe,
  building: Building,
  readings: SensorReading[],
  siteHours: SiteHour[],
): CalibrationFit {
  const sortedReadings = [...readings]
    .filter((r) => r.pipeId === pipe.id)
    .sort((a, b) => a.at.localeCompare(b.at));

  if (sortedReadings.length < THERMAL_CONFIG.calibrationMinReadings) {
    throw new RuleError(
      `Calibration requires at least ${THERMAL_CONFIG.calibrationMinReadings} sensor readings (found ${sortedReadings.length}).`,
    );
  }

  const sortedHours = [...siteHours].sort((a, b) => a.hour.localeCompare(b.hour));
  const cPrime = heatCapacityPerM(pipe.material, pipe.diameterMm);

  const findAmbientAt = (iso: string): { tempC: number; windKmh: number } => {
    if (sortedHours.length === 0) return { tempC: -6, windKmh: 15 };
    const t = Date.parse(iso);
    let best = sortedHours[0];
    let bestDiff = Math.abs(Date.parse(best.hour) - t);
    for (const h of sortedHours) {
      const diff = Math.abs(Date.parse(h.hour) - t);
      if (diff < bestDiff) {
        best = h;
        bestDiff = diff;
      }
    }
    return { tempC: best.tempC, windKmh: best.windKmh };
  };

  const evalSse = (k: number): number => {
    const lPrime = lossPerM(pipe.insulation, k);
    const tauSec = cPrime / lPrime;
    let tPred = sortedReadings[0].surfaceC;
    let sse = 0;

    for (let i = 1; i < sortedReadings.length; i++) {
      const prev = sortedReadings[i - 1];
      const curr = sortedReadings[i];
      const dtSec = Math.max(60, (Date.parse(curr.at) - Date.parse(prev.at)) / 1000);
      const amb = findAmbientAt(curr.at);
      const tEff = effectiveAmbientC(amb.tempC, amb.windKmh, building.occupied, building.setbackC, pipe.exposure);
      tPred = stepTemperature(tPred, tEff, dtSec, tauSec);
      const err = tPred - curr.surfaceC;
      sse += err * err;
    }
    return sse;
  };

  const sseBefore = evalSse(pipe.calibrationK || 1);

  const phi = (Math.sqrt(5) - 1) / 2;
  let a: number = THERMAL_CONFIG.calibrationMinK;
  let b: number = THERMAL_CONFIG.calibrationMaxK;
  let c = b - phi * (b - a);
  let d = a + phi * (b - a);
  let fc = evalSse(c);
  let fd = evalSse(d);

  for (let iter = 0; iter < 40; iter++) {
    if (fc < fd) {
      b = d;
      d = c;
      fd = fc;
      c = b - phi * (b - a);
      fc = evalSse(c);
    } else {
      a = c;
      c = d;
      fc = fd;
      d = a + phi * (b - a);
      fd = evalSse(d);
    }
  }

  const bestK = Number(((a + b) / 2).toFixed(3));
  const sseAfter = evalSse(bestK);

  return {
    k: bestK,
    sseBefore: Number(sseBefore.toFixed(4)),
    sseAfter: Number(sseAfter.toFixed(4)),
    sampleCount: sortedReadings.length,
  };
}

/** Rule 5: Validate holiday closure sign-off for a building. */
export function validateBuildingClosure(
  forecasts: PipeForecast[],
  isAdmin: boolean,
  reason: string | null | undefined,
): { unprotectedBurstPipes: PipeForecast[] } {
  const unprotectedBurstPipes = forecasts.filter(
    (f) => f.worstStatus === 'burst-risk' && !f.isDrained && !f.hasProtection,
  );

  if (unprotectedBurstPipes.length > 0) {
    if (!isAdmin) {
      throw new PermissionError(
        `Only a Facilities Manager (admin) can sign off closure with ${unprotectedBurstPipes.length} unprotected burst-risk pipe(s).`,
      );
    }
    const trimmed = (reason ?? '').trim();
    if (trimmed.length < THERMAL_CONFIG.overrideReasonMinChars) {
      throw new RuleError(
        `Closing with ${unprotectedBurstPipes.length} unprotected burst-risk pipe(s) requires a reason of at least ${THERMAL_CONFIG.overrideReasonMinChars} characters.`,
      );
    }
  } else if (!isAdmin) {
    throw new PermissionError('Only a Facilities Manager (admin) can sign off building holiday closure.');
  }

  return { unprotectedBurstPipes };
}
