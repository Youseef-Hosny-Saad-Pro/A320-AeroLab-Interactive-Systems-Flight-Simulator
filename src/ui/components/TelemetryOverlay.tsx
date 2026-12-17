import type { AircraftState } from '../../core/types/aircraft';
import { SCENARIO_PRESETS } from '../../data/variants/a320_214';

interface TelemetryOverlayProps {
  state: AircraftState;
}

export function TelemetryOverlay({ state }: TelemetryOverlayProps) {
  const { atmosphere, kinematics, massBalance, surfaces, clock, flightDynamics } = state;
  const preset = SCENARIO_PRESETS[state.scenarioId];
  const { aero } = flightDynamics;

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
          <dt className="font-sans text-[11px] text-slate-400">ALT / V/S</dt>
          <dd className="text-slate-100">
            {Math.round(atmosphere.altitudeFt).toLocaleString()} ft ·{' '}
            {Math.round(flightDynamics.verticalSpeedFpm)} fpm
          </dd>
        </div>
        <div>
          <dt className="font-sans text-[11px] text-slate-400">CAS / Mach</dt>
          <dd className="text-sky-400">
            {Math.round(kinematics.casKt)} kt · M{kinematics.mach.toFixed(2)}
          </dd>
        </div>
        <div>
          <dt className="font-sans text-[11px] text-slate-400">AoA / n_z</dt>
          <dd className={aero.inStall ? 'text-red-400' : 'text-emerald-400'}>
            {kinematics.alphaDeg.toFixed(1)}° · {aero.loadFactorNz.toFixed(2)}g
          </dd>
        </div>
        <div>
          <dt className="font-sans text-[11px] text-slate-400">L/D / Mass</dt>
          <dd className="text-amber-400">
            {aero.liftToDrag.toFixed(1)} · {(massBalance.totalMassKg / 1000).toFixed(1)} t
          </dd>
        </div>
      </dl>

      <div className="mt-2.5 border-t border-slate-800 pt-2 font-mono text-[11px] text-slate-300 tabular-nums">
        CONF {surfaces.flapConfig} · ELEC {state.systems.electrical.buses.AC_ESS.source} ·{' '}
        {state.systems.flightControls.activeLaw}
      </div>
    </aside>
  );
}
