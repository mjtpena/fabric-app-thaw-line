import type { PipeExposure, PipeInsulation, PipeMaterial } from '../model';

export const THERMAL_CONFIG = {
  /** Indoor temperature when building is occupied (°C). */
  occupiedTempC: 20,
  /** Indoor temperature when heat-on protective action is active (°C). */
  heatOnTempC: 15,
  /** Minimum temperature held by heat-trace insulation (°C). */
  heatTraceMinC: 4,
  /** Minimum temperature held by a dripping pipe while T_eff >= dripMinAmbientC (°C). */
  dripFloorC: 0.5,
  /** Ambient threshold below which drip slows ice growth rather than preventing it (°C). */
  dripMinAmbientC: -10,
  /** Ice growth multiplier when dripping below dripMinAmbientC. */
  dripIceFactor: 0.3,
  /** Wind factor denominator for exterior pipes: (1 + windKmh / 50). */
  windFactorDivisor: 50,

  /** Water density (kg/m^3). */
  waterDensity: 1000,
  /** Water specific heat capacity (J/(kg·K)). */
  waterSpecificHeat: 4186,
  /** Latent heat of fusion of water (J/kg). */
  waterLatentHeat: 334_000,

  /** Exposure coupling factor f (0 = fully indoor, 1 = fully outdoor). */
  exposureFactor: {
    interior: 0.1,
    'wall-cavity': 0.5,
    crawlspace: 0.75,
    exterior: 1.0,
  } as Record<PipeExposure, number>,

  /** Base thermal loss per metre per kelvin L' (W/(m·K)). */
  baseLossWPerMK: {
    none: 1.2,
    foam: 0.25,
    'heat-trace': 0.25,
  } as Record<PipeInsulation, number>,

  /** Pipe wall material properties: density (kg/m^3), specific heat (J/(kg·K)), wall thickness (mm). */
  materialProps: {
    copper: { density: 8960, specificHeat: 385, wallMm: 1.0 },
    pex: { density: 940, specificHeat: 2300, wallMm: 2.0 },
    steel: { density: 7850, specificHeat: 490, wallMm: 2.6 },
    cpvc: { density: 1550, specificHeat: 960, wallMm: 2.2 },
  } as Record<PipeMaterial, { density: number; specificHeat: number; wallMm: number }>,

  /** Status thresholds. */
  coldThresholdC: 3,
  freezeThresholdC: 0,
  burstIceFraction: 0.6,

  /** Calibration search bounds and minimum readings. */
  calibrationMinReadings: 6,
  calibrationMinK: 0.25,
  calibrationMaxK: 3.5,

  /** Sensor silence alert threshold (hours). */
  sensorSilentHours: 12,

  /** Minimum reason length for closing a building with unprotected burst-risk pipes. */
  overrideReasonMinChars: 30,
} as const;
