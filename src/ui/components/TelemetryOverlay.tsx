import type { AircraftState } from '../../core/types/aircraft';
import { FLAP_SCHEDULE, SCENARIO_PRESETS } from '../../data/variants/a320_214';

interface TelemetryOverlayProps {
  state: AircraftState;
}

export function TelemetryOverlay({ state }: TelemetryOverlayProps) {
  const { atmosphere, kinematics, massBalance, surfaces, clock } = state;
  const preset = SCENARIO_PRESETS[state.scenarioId];

  return (
    <aside
      aria-label="Live Aircraft State Telemetry"
      className="pointer-events-none fixed left-4 top-20 z-10 max-w-xs rounded-xl border border-slate-700/80 bg-[#121b29]/90 px-4 py-3 text-xs shadow-lg"
    >
      <div className="font-display text-sm font-semibold text-white">
        {preset.name}
      </div>
      <div className="mt-0.5 text-slate-400">
        A320-214 · CFM56-5B4/3 · T ={' '}
        <span className="font-mono tabular-nums text-slate-200">
          {clock.simTimeSec.toFixed(1)}s
        </span>
      </div>

      <dl className="mt-3 grid grid-cols-2 gap-x-4 gap-y-1.5 font-mono tabular-nums">
        <div>
          <dt className="font-sans text-[11px] text-slate-400">ALT / ρ</dt>
          <dd className="text-slate-100">
            {Math.round(atmosphere.altitudeFt).toLocaleString()} ft ·{' '}
            {atmosphere.densityKgM3.toFixed(3)}
          </dd>
        </div>
        <div>
          <dt className="font-sans text-[11px] text-slate-400">TAS / Mach</dt>
          <dd className="text-sky-400">
            {Math.round(kinematics.tasKt)} kt · M{kinematics.mach.toFixed(2)}
          </dd>
        </div>
        <div>
          <dt className="font-sans text-[11px] text-slate-400">MASS / CG</dt>
          <dd className="text-slate-100">
            {(massBalance.totalMassKg / 1000).toFixed(1)} t ·{' '}
            {massBalance.cgPercentMac.toFixed(1)}%
          </dd>
        </div>
        <div>
          <dt className="font-sans text-[11px] text-slate-400">FLAPS / N1</dt>
          <dd className="text-amber-400">
            {FLAP_SCHEDULE[surfaces.flapConfig].flapDeg === 0
              ? 'CLEAN'
              : `CONF ${surfaces.flapConfig}`}{' '}
            · {surfaces.n1Percent[0].toFixed(0)}%
          </dd>
        </div>
      </dl>

      <div className="mt-2.5 border-t border-slate-800 pt-2 font-mono text-[11px] text-slate-300 tabular-nums">
        ELEC: {state.systems.electrical.buses.AC_ESS.source} · HYD:{' '}
        {state.systems.hydraulic.availGreen ? 'G' : '-'}
        {state.systems.hydraulic.availBlue ? 'B' : '-'}
        {state.systems.hydraulic.availYellow ? 'Y' : '-'} · {state.systems.flightControls.activeLaw}
      </div>
    </aside>
  );
}
