import { useMemo } from 'react';

import { useThemePref } from '@x10/shared/runtime';
import { useReducedMotion } from '@x10/shared/ui';

import type { PipeForecast, PipeStatus } from '../domain/thermal';
import type { Building, PipeMaterial } from '../model';

export type BlueprintLens = 'temp' | 'hours' | 'ice' | 'exposure' | 'actions';

interface Props {
  building: Building;
  forecasts: PipeForecast[];
  hourIndex: number;
  lens: BlueprintLens;
  selectedPipeId: string | null;
  onSelectPipe: (pipeId: string) => void;
}

const MATERIAL_STROKE: Record<PipeMaterial, string> = {
  copper: '#c87d55',
  pex: '#5b8fb9',
  steel: '#8fa3b0',
  cpvc: '#c4b494',
};

const FLOOR_LABELS = ['BSMT', 'FL 1', 'FL 2', 'ROOF'];

function iso(x: number, y: number, z: number): { sx: number; sy: number } {
  const sx = 460 + (x - y) * 0.866;
  const sy = 445 + (x + y) * 0.42 - z * 92;
  return { sx, sy };
}

function statusColor(status: PipeStatus, isDark: boolean): string {
  switch (status) {
    case 'burst-risk':
      return isDark ? '#f87171' : '#dc2626';
    case 'freezing':
      return isDark ? '#38bdf8' : '#0284c7';
    case 'cold':
      return isDark ? '#93c5fd' : '#2563eb';
    case 'drained':
      return isDark ? '#94a3b8' : '#64748b';
    default:
      return isDark ? '#5eead4' : '#0d9488';
  }
}

export function PlumbingBlueprint({
  building,
  forecasts,
  hourIndex,
  lens,
  selectedPipeId,
  onSelectPipe,
}: Props) {
  const reducedMotion = useReducedMotion();
  const [pref] = useThemePref();
  const isDark =
    pref === 'dark' ||
    (pref === 'system' && typeof window !== 'undefined' && window.matchMedia('(prefers-color-scheme: dark)').matches);

  const bgTop = isDark ? '#08131f' : '#eef5fb';
  const bgBottom = isDark ? '#0d1d2f' : '#ddeaf5';
  const gridStroke = isDark ? 'rgba(125, 195, 240, 0.09)' : 'rgba(20, 75, 120, 0.09)';
  const floorFill = isDark ? 'rgba(56, 139, 198, 0.06)' : 'rgba(255, 255, 255, 0.58)';
  const floorStroke = isDark ? 'rgba(125, 195, 240, 0.25)' : 'rgba(20, 75, 120, 0.24)';
  const inkMuted = isDark ? '#8ab4d0' : '#355872';
  const inkStrong = isDark ? '#e6f3fc' : '#0e2538';

  const positionedPipes = useMemo(() => {
    const byFloor = new Map<number, PipeForecast[]>();
    for (const f of forecasts) {
      const fl = Math.max(0, Math.min(3, f.pipe.floor));
      const list = byFloor.get(fl) ?? [];
      list.push(f);
      byFloor.set(fl, list);
    }

    const items: Array<{
      forecast: PipeForecast;
      x1: number;
      y1: number;
      x2: number;
      y2: number;
      z: number;
    }> = [];

    for (const [fl, list] of byFloor.entries()) {
      list.forEach((f, idx) => {
        const lane = (idx + 1) / (list.length + 1);
        const y = 30 + lane * 210;
        const x1 = 24;
        const x2 = 160 + (f.pipe.exposedFraction * 110);
        items.push({ forecast: f, x1, y1: y, x2, y2: y, z: fl });
      });
    }
    return items;
  }, [forecasts]);

  const currentHourLabel = forecasts[0]?.series[hourIndex]?.hour
    ? new Date(forecasts[0].series[hourIndex].hour).toLocaleString(undefined, {
        weekday: 'short',
        hour: '2-digit',
        minute: '2-digit',
      })
    : `Hour +${hourIndex}`;

  const currentAirC = forecasts[0]?.series[hourIndex]?.tEffC;

  return (
    <div className="relative h-full w-full overflow-hidden select-none">
      <svg
        viewBox="0 0 920 620"
        className="h-full w-full"
        role="img"
        aria-label={`Isometric frosting plumbing diagram for ${building.name}`}
        data-testid="plumbing-blueprint-svg"
      >
        <defs>
          <linearGradient id="bp-bg" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={bgTop} />
            <stop offset="100%" stopColor={bgBottom} />
          </linearGradient>
          <pattern id="bp-grid" width="28" height="28" patternUnits="userSpaceOnUse">
            <path d="M 28 0 L 0 0 0 28" fill="none" stroke={gridStroke} strokeWidth="1" />
          </pattern>
          <filter id="frost-glow" x="-20%" y="-20%" width="140%" height="140%">
            <feGaussianBlur stdDeviation="2.5" result="blur" />
            <feMerge>
              <feMergeNode in="blur" />
              <feMergeNode in="SourceGraphic" />
            </feMerge>
          </filter>
        </defs>

        <rect width="920" height="620" fill="url(#bp-bg)" />
        <rect width="920" height="620" fill="url(#bp-grid)" />

        {/* Architectural title block */}
        <g transform="translate(28, 566)">
          <rect
            x="0"
            y="0"
            width="285"
            height="36"
            rx="4"
            fill={isDark ? 'rgba(8,19,31,0.75)' : 'rgba(255,255,255,0.78)'}
            stroke={floorStroke}
            strokeWidth="1"
          />
          <text x="12" y="15" fill={inkStrong} fontSize="11" fontWeight="600" fontFamily="monospace">
            {building.name.toUpperCase()} · {building.occupied ? 'OCCUPIED 20°C' : `SETBACK ${building.setbackC}°C`}
          </text>
          <text x="12" y="29" fill={inkMuted} fontSize="10" fontFamily="monospace">
            {currentHourLabel} · {forecasts.length} RUNS{currentAirC !== undefined ? ` · T_EFF ${currentAirC}°C` : ''}
          </text>
        </g>

        {/* Isometric floor plates */}
        {[0, 1, 2, 3].map((fl) => {
          const p0 = iso(0, 0, fl);
          const p1 = iso(290, 0, fl);
          const p2 = iso(290, 260, fl);
          const p3 = iso(0, 260, fl);
          const pts = `${p0.sx},${p0.sy} ${p1.sx},${p1.sy} ${p2.sx},${p2.sy} ${p3.sx},${p3.sy}`;
          return (
            <g key={fl}>
              <polygon points={pts} fill={floorFill} stroke={floorStroke} strokeWidth="1.2" />
              <text
                x={p3.sx - 44}
                y={p3.sy + 4}
                fill={inkMuted}
                fontSize="10"
                fontFamily="monospace"
                fontWeight="600"
              >
                {FLOOR_LABELS[fl]}
              </text>
            </g>
          );
        })}

        {/* Main vertical supply riser */}
        {(() => {
          const rBot = iso(24, 130, 0);
          const rTop = iso(24, 130, 3);
          return (
            <line
              x1={rBot.sx}
              y1={rBot.sy}
              x2={rTop.sx}
              y2={rTop.sy}
              stroke={isDark ? '#6ba3c7' : '#3a6d91'}
              strokeWidth="6"
              strokeLinecap="round"
              opacity="0.7"
            />
          );
        })()}

        {/* Pipe runs */}
        {positionedPipes.map(({ forecast, x1, y1, x2, y2, z }) => {
          const state = forecast.series[Math.min(hourIndex, forecast.series.length - 1)];
          const ice = state?.iceFraction ?? 0;
          const tempC = state?.tempC ?? 10;
          const status = state?.status ?? forecast.worstStatus;
          const isSelected = forecast.pipe.id === selectedPipeId;

          const start = iso(x1, y1, z);
          const end = iso(x2, y2, z);
          const dx = end.sx - start.sx;
          const dy = end.sy - start.sy;

          // Frost creeps from exposed end (end) back toward interior (start)
          const frostLen = Math.min(1, Math.max(0, ice));
          const frostStartX = end.sx - dx * frostLen;
          const frostStartY = end.sy - dy * frostLen;

          // Lens-driven highlight stroke
          const lensColor =
            lens === 'temp'
              ? statusColor(status, isDark)
              : lens === 'ice'
                ? ice >= 0.6
                  ? '#f87171'
                  : ice > 0
                    ? '#e0f2fe'
                    : '#38bdf8'
                : lens === 'hours'
                  ? forecast.hoursToFreeze !== null && forecast.hoursToFreeze <= 12
                    ? '#f87171'
                    : forecast.hoursToFreeze !== null
                      ? '#fbbf24'
                      : '#5eead4'
                  : lens === 'exposure'
                    ? forecast.pipe.exposure === 'exterior'
                      ? '#f87171'
                      : forecast.pipe.exposure === 'crawlspace'
                        ? '#fbbf24'
                        : '#60a5fa'
                    : forecast.hasProtection
                      ? '#5eead4'
                      : forecast.worstStatus === 'burst-risk'
                        ? '#f87171'
                        : '#94a3b8';

          const waterCore =
            status === 'drained'
              ? 'transparent'
              : ice > 0.35
                ? '#e0f2fe'
                : tempC <= 0
                  ? '#bae6fd'
                  : '#38bdf8';

          const tubeWidth = Math.max(5, Math.min(11, forecast.pipe.diameterMm / 3));

          return (
            <g
              key={forecast.pipe.id}
              onClick={() => onSelectPipe(forecast.pipe.id)}
              className="cursor-pointer"
              role="button"
              tabIndex={0}
              aria-label={`${forecast.pipe.label}, ${status}, ${tempC}°C`}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  onSelectPipe(forecast.pipe.id);
                }
              }}
            >
              {/* Selection halo */}
              {isSelected && (
                <line
                  x1={start.sx}
                  y1={start.sy}
                  x2={end.sx}
                  y2={end.sy}
                  stroke={isDark ? '#7dd3fc' : '#0284c7'}
                  strokeWidth={tubeWidth + 8}
                  strokeLinecap="round"
                  opacity="0.35"
                />
              )}

              {/* Outer pipe wall by material */}
              <line
                x1={start.sx}
                y1={start.sy}
                x2={end.sx}
                y2={end.sy}
                stroke={MATERIAL_STROKE[forecast.pipe.material]}
                strokeWidth={tubeWidth}
                strokeLinecap="round"
              />

              {/* Inner water / lens tint */}
              <line
                x1={start.sx}
                y1={start.sy}
                x2={end.sx}
                y2={end.sy}
                stroke={lens === 'temp' ? waterCore : lensColor}
                strokeWidth={Math.max(2.5, tubeWidth * 0.48)}
                strokeLinecap="round"
                strokeDasharray={status === 'drained' ? '4 4' : undefined}
              />

              {/* Frost crystal creep from exposed end */}
              {frostLen > 0.04 && (
                <g filter="url(#frost-glow)">
                  <line
                    x1={frostStartX}
                    y1={frostStartY}
                    x2={end.sx}
                    y2={end.sy}
                    stroke="#ffffff"
                    strokeWidth={tubeWidth * 0.72}
                    strokeLinecap="round"
                    strokeDasharray="2 3"
                    opacity="0.92"
                  />
                  {/* Crystal needles */}
                  {[0.25, 0.55, 0.85].map((t) => {
                    const cx = frostStartX + (end.sx - frostStartX) * t;
                    const cy = frostStartY + (end.sy - frostStartY) * t;
                    return (
                      <g key={t} transform={`translate(${cx}, ${cy})`} stroke="#e0f2fe" strokeWidth="1.2">
                        <line x1="-4" y1="-4" x2="4" y2="4" />
                        <line x1="4" y1="-4" x2="-4" y2="4" />
                      </g>
                    );
                  })}
                </g>
              )}

              {/* Burst-risk swelling & split with slow drip */}
              {status === 'burst-risk' && (
                <g transform={`translate(${end.sx - dx * 0.22}, ${end.sy - dy * 0.22})`}>
                  <ellipse
                    cx="0"
                    cy="0"
                    rx={tubeWidth * 0.95}
                    ry={tubeWidth * 0.65}
                    fill={isDark ? '#ef4444' : '#dc2626'}
                    opacity="0.85"
                  />
                  <line x1="-4" y1="-2" x2="4" y2="2" stroke="#ffffff" strokeWidth="1.5" />
                  <circle cx="0" cy="9" r="2.3" fill="#bae6fd">
                    {!reducedMotion && (
                      <animate attributeName="cy" values="6;22;6" dur="2.2s" repeatCount="indefinite" />
                    )}
                    {!reducedMotion && (
                      <animate attributeName="opacity" values="0.9;0.1;0.9" dur="2.2s" repeatCount="indefinite" />
                    )}
                  </circle>
                </g>
              )}

              {/* Endpoint badge for burst-risk or selected pipe */}
              {(isSelected || status === 'burst-risk') && (
                <g transform={`translate(${end.sx + 8}, ${end.sy - 4})`}>
                  <rect
                    x="0"
                    y="-10"
                    width={Math.min(165, forecast.pipe.label.length * 6.2 + 46)}
                    height="18"
                    rx="3"
                    fill={isDark ? 'rgba(8,19,31,0.88)' : 'rgba(255,255,255,0.92)'}
                    stroke={statusColor(status, isDark)}
                    strokeWidth="1"
                  />
                  <text x="6" y="2" fill={inkStrong} fontSize="9.5" fontFamily="monospace">
                    {forecast.pipe.label.slice(0, 18)} {tempC.toFixed(1)}°C
                  </text>
                </g>
              )}
            </g>
          );
        })}
      </svg>
    </div>
  );
}
