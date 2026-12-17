import { Pause, Play, SkipForward } from 'lucide-react';
import type {
  AircraftState,
  FlapConfigId,
  ScenarioId,
} from '../../core/types/aircraft';
import { FLAP_SCHEDULE } from '../../data/variants/a320_214';
import { generateDragPolarCurve } from '../../sim/dynamics/aeroModel';
import { simStore } from '../../state/SimStore';

interface FlightDynamicsWorkspaceProps {
  state: AircraftState;
}

const FLAP_STEPS: FlapConfigId[] = ['0', '1', '1+F', '2', '3', 'FULL'];

export function FlightDynamicsWorkspace({ state }: FlightDynamicsWorkspaceProps) {
  const { kinematics, atmosphere, massBalance, surfaces, systems, flightDynamics } = state;
  const { aero } = flightDynamics;
  const fd = flightDynamics;

  const activePolar = generateDragPolarCurve(
    surfaces.flapConfig,
    surfaces.gearExtension,
    kinematics.mach,
    massBalance.cgPercentMac,
  );
  const cleanPolar = generateDragPolarCurve('0', 0, kinematics.mach, massBalance.cgPercentMac);

  // Chart 1: Drag Polar (CD 0..0.28 -> X, CL -0.4..2.4 -> Y)
  const pW = 420;
  const pH = 260;
  const padL = 44;
  const padR = 16;
  const padT = 18;
  const padB = 34;
  const cdMin = 0;
  const cdMax = 0.28;
  const clMin = -0.4;
  const clMax = 2.4;

  const mapCdX = (cd: number) =>
    padL + (Math.max(cdMin, Math.min(cdMax, cd)) - cdMin) / (cdMax - cdMin) * (pW - padL - padR);
  const mapClY = (cl: number) =>
    pH - padB - (Math.max(clMin, Math.min(clMax, cl)) - clMin) / (clMax - clMin) * (pH - padT - padB);

  const polarPath = activePolar
    .map((pt, idx) => `${idx === 0 ? 'M' : 'L'} ${mapCdX(pt.cd).toFixed(1)} ${mapClY(pt.cl).toFixed(1)}`)
    .join(' ');
  const cleanPolarPath = cleanPolar
    .map((pt, idx) => `${idx === 0 ? 'M' : 'L'} ${mapCdX(pt.cd).toFixed(1)} ${mapClY(pt.cl).toFixed(1)}`)
    .join(' ');

  // Chart 2: Lift Curve (alpha -4..18 deg -> X, CL -0.4..2.4 -> Y)
  const aMin = -4;
  const aMax = 18;
  const mapAlphaX = (a: number) =>
    padL + (Math.max(aMin, Math.min(aMax, a)) - aMin) / (aMax - aMin) * (pW - padL - padR);

  const liftCurvePath = activePolar
    .map((pt, idx) => `${idx === 0 ? 'M' : 'L'} ${mapAlphaX(pt.alphaDeg).toFixed(1)} ${mapClY(pt.cl).toFixed(1)}`)
    .join(' ');
  const cleanLiftPath = cleanPolar
    .map((pt, idx) => `${idx === 0 ? 'M' : 'L'} ${mapAlphaX(pt.alphaDeg).toFixed(1)} ${mapClY(pt.cl).toFixed(1)}`)
    .join(' ');

  const alphaProtDeg = aero.stallAlphaDeg - 3.6;
  const adirusAllOff =
    !systems.avionics.adiru1On && !systems.avionics.adiru2On && !systems.avionics.adiru3On;

  const envelopeStatus = aero.inStall
    ? { label: 'STALL WARNING', tone: 'text-red-400 border-red-500/60 bg-red-950/60' }
    : aero.alphaProtActive
      ? { label: 'ALPHA PROT ACTIVE', tone: 'text-amber-300 border-amber-500/60 bg-amber-950/60' }
      : aero.highSpeedProtActive
        ? { label: 'HIGH-SPD PROT', tone: 'text-amber-300 border-amber-500/60 bg-amber-950/60' }
        : kinematics.onGround
          ? { label: 'ON GROUND', tone: 'text-sky-300 border-sky-500/50 bg-sky-950/50' }
          : { label: 'ENVELOPE NOMINAL', tone: 'text-emerald-300 border-emerald-500/50 bg-emerald-950/50' };

  const forceScaleMaxN = Math.max(aero.weightN, aero.liftN, 760000);

  return (
    <div
      className="mx-auto max-w-[1440px] space-y-4 p-4"
      data-testid="flight-dynamics-workspace"
    >
      {/* Top Toolbar */}
      <section className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-800 bg-[#121b29] px-4 py-3">
        <div>
          <div className="text-xs text-slate-400">
            Phase 4 · 6-DoF Rigid Body · Quaternion Kinematics · A320-214 Drag Polar [APPROX]
          </div>
          <h1 className="font-display text-lg font-semibold text-white">
            Flight Dynamics &amp; Aerodynamics Lab
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() =>
              simStore.dispatch({ type: 'SET_RUNNING', running: !state.clock.running })
            }
            className="inline-flex items-center gap-1.5 rounded-lg bg-sky-600 px-3 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-sky-500 whitespace-nowrap shrink-0"
          >
            {state.clock.running ? (
              <>
                <Pause className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Pause</span>
              </>
            ) : (
              <>
                <Play className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Run</span>
              </>
            )}
          </button>

          <button
            type="button"
            onClick={() => {
              simStore.dispatch({ type: 'SET_RUNNING', running: false });
              simStore.dispatch({ type: 'STEP_SIM', dtSec: 0.1 });
            }}
            className="inline-flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-800 px-2.5 py-1.5 text-xs font-medium text-slate-200 hover:bg-slate-700 whitespace-nowrap shrink-0"
          >
            <SkipForward className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Step 0.1s</span>
          </button>

          <button
            type="button"
            onClick={() =>
              simStore.dispatch({
                type: 'SET_FLIGHT_DYNAMICS',
                physicsEnabled: !fd.physicsEnabled,
              })
            }
            className={`rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
              fd.physicsEnabled
                ? 'border-emerald-500/60 bg-emerald-950/70 text-emerald-300'
                : 'border-amber-500/60 bg-amber-950/70 text-amber-300'
            }`}
          >
            {fd.physicsEnabled ? '6-DoF Live' : 'Frozen Bench'}
          </button>

          <div className="flex flex-wrap items-center gap-1 rounded-lg bg-[#0b111a] p-1">
            {(
              [
                { id: 'takeoff-hold-rwy', label: 'Takeoff RWY 27L' },
                { id: 'cruise-fl350', label: 'Cruise FL350' },
                { id: 'approach-conf2', label: 'Approach CONF 2' },
                { id: 'cold-dark-apron', label: 'Cold & Dark' },
              ] as Array<{ id: ScenarioId; label: string }>
            ).map((sc) => (
              <button
                key={sc.id}
                type="button"
                onClick={() => simStore.dispatch({ type: 'LOAD_SCENARIO', scenarioId: sc.id })}
                className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                  state.scenarioId === sc.id
                    ? 'bg-sky-600 text-white'
                    : 'text-slate-300 hover:bg-slate-800'
                }`}
              >
                {sc.label}
              </button>
            ))}
          </div>
        </div>
      </section>

      {/* Main 2-Zone Simulation Sandbox */}
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-[1.35fr_1fr]">
        {/* Left Zone: Live Drag Polar + Lift Curve + Interactive Aerodynamic Controls */}
        <section className="space-y-4">
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {/* Drag Polar Chart (CL vs CD) */}
            <div className="rounded-xl border border-slate-800 bg-[#121b29] p-4">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h2 className="font-display text-sm font-semibold text-white">
                    Drag Polar (C_L vs C_D)
                  </h2>
                  <div className="text-[11px] text-slate-400">
                    Clean baseline (dashed) · Active CONF {surfaces.flapConfig} (solid)
                  </div>
                </div>
                <div className="font-mono text-xs text-sky-400 tabular-nums">
                  L/D {aero.liftToDrag.toFixed(1)}
                </div>
              </div>

              <svg
                viewBox={`0 0 ${pW} ${pH}`}
                className="mt-2 w-full rounded-lg border border-slate-800 bg-[#070c13]"
                data-testid="drag-polar-chart"
              >
                {/* Gridlines */}
                {[0, 0.5, 1.0, 1.5, 2.0].map((cl) => (
                  <g key={cl}>
                    <line
                      x1={padL}
                      y1={mapClY(cl)}
                      x2={pW - padR}
                      y2={mapClY(cl)}
                      stroke="#1e293b"
                      strokeWidth="1"
                    />
                    <text
                      x={padL - 6}
                      y={mapClY(cl) + 3}
                      textAnchor="end"
                      fill="#64748b"
                      fontSize="9"
                      fontFamily="monospace"
                    >
                      {cl.toFixed(1)}
                    </text>
                  </g>
                ))}
                {[0, 0.05, 0.10, 0.15, 0.20, 0.25].map((cd) => (
                  <g key={cd}>
                    <line
                      x1={mapCdX(cd)}
                      y1={padT}
                      x2={mapCdX(cd)}
                      y2={pH - padB}
                      stroke="#1e293b"
                      strokeWidth="1"
                    />
                    <text
                      x={mapCdX(cd)}
                      y={pH - padB + 14}
                      textAnchor="middle"
                      fill="#64748b"
                      fontSize="9"
                      fontFamily="monospace"
                    >
                      {cd.toFixed(2)}
                    </text>
                  </g>
                ))}

                {/* Clean Reference Polar */}
                <path
                  d={cleanPolarPath}
                  fill="none"
                  stroke="#475569"
                  strokeWidth="1.5"
                  strokeDasharray="4 4"
                />
                {/* Active Polar */}
                <path d={polarPath} fill="none" stroke="#38bdf8" strokeWidth="2.4" />

                {/* Live Operating Point */}
                {(() => {
                  const ptX = mapCdX(aero.cd);
                  const ptY = mapClY(aero.cl);
                  const nearRight = ptX > pW - 110;
                  return (
                    <>
                      <circle
                        cx={ptX}
                        cy={ptY}
                        r="5.5"
                        fill={aero.inStall ? '#ef4444' : '#10b981'}
                        stroke="#ffffff"
                        strokeWidth="1.5"
                      />
                      <text
                        x={nearRight ? ptX - 9 : ptX + 9}
                        y={Math.max(22, ptY - 8)}
                        textAnchor={nearRight ? 'end' : 'start'}
                        fill="#e2e8f0"
                        fontSize="9.5"
                        fontFamily="monospace"
                      >
                        ({aero.cd.toFixed(3)}, {aero.cl.toFixed(2)})
                      </text>
                    </>
                  );
                })()}

                <text x={pW / 2} y={pH - 6} textAnchor="middle" fill="#94a3b8" fontSize="10">
                  Drag Coefficient C_D
                </text>
                <text
                  x={12}
                  y={pH / 2}
                  textAnchor="middle"
                  fill="#94a3b8"
                  fontSize="10"
                  transform={`rotate(-90, 12, ${pH / 2})`}
                >
                  C_L
                </text>
              </svg>
            </div>

            {/* Lift Curve Chart (CL vs Alpha) */}
            <div className="rounded-xl border border-slate-800 bg-[#121b29] p-4">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h2 className="font-display text-sm font-semibold text-white">
                    Lift Curve &amp; Stall Envelope (C_L vs α)
                  </h2>
                  <div className="text-[11px] text-slate-400">
                    α_prot {alphaProtDeg.toFixed(1)}° · α_stall {aero.stallAlphaDeg.toFixed(1)}°
                  </div>
                </div>
                <div className="font-mono text-xs text-emerald-400 tabular-nums">
                  α {kinematics.alphaDeg.toFixed(1)}°
                </div>
              </div>

              <svg
                viewBox={`0 0 ${pW} ${pH}`}
                className="mt-2 w-full rounded-lg border border-slate-800 bg-[#070c13]"
                data-testid="lift-curve-chart"
              >
                {[0, 0.5, 1.0, 1.5, 2.0].map((cl) => (
                  <g key={cl}>
                    <line
                      x1={padL}
                      y1={mapClY(cl)}
                      x2={pW - padR}
                      y2={mapClY(cl)}
                      stroke="#1e293b"
                      strokeWidth="1"
                    />
                    <text
                      x={padL - 6}
                      y={mapClY(cl) + 3}
                      textAnchor="end"
                      fill="#64748b"
                      fontSize="9"
                      fontFamily="monospace"
                    >
                      {cl.toFixed(1)}
                    </text>
                  </g>
                ))}
                {[-4, 0, 4, 8, 12, 16].map((a) => (
                  <g key={a}>
                    <line
                      x1={mapAlphaX(a)}
                      y1={padT}
                      x2={mapAlphaX(a)}
                      y2={pH - padB}
                      stroke="#1e293b"
                      strokeWidth="1"
                    />
                    <text
                      x={mapAlphaX(a)}
                      y={pH - padB + 14}
                      textAnchor="middle"
                      fill="#64748b"
                      fontSize="9"
                      fontFamily="monospace"
                    >
                      {a}°
                    </text>
                  </g>
                ))}

                {/* Alpha Prot & Stall Threshold Vertical Markers */}
                <line
                  x1={mapAlphaX(alphaProtDeg)}
                  y1={padT}
                  x2={mapAlphaX(alphaProtDeg)}
                  y2={pH - padB}
                  stroke="#f59e0b"
                  strokeWidth="1.2"
                  strokeDasharray="3 3"
                />
                <line
                  x1={mapAlphaX(aero.stallAlphaDeg)}
                  y1={padT}
                  x2={mapAlphaX(aero.stallAlphaDeg)}
                  y2={pH - padB}
                  stroke="#ef4444"
                  strokeWidth="1.4"
                  strokeDasharray="4 2"
                />

                {/* Clean Lift Reference */}
                <path
                  d={cleanLiftPath}
                  fill="none"
                  stroke="#475569"
                  strokeWidth="1.5"
                  strokeDasharray="4 4"
                />
                {/* Active Lift Curve */}
                <path d={liftCurvePath} fill="none" stroke="#10b981" strokeWidth="2.4" />

                {/* Operating Point */}
                {(() => {
                  const ptX = mapAlphaX(kinematics.alphaDeg);
                  const ptY = mapClY(aero.cl);
                  const nearRight = ptX > pW - 125;
                  return (
                    <>
                      <circle
                        cx={ptX}
                        cy={ptY}
                        r="5.5"
                        fill={aero.inStall ? '#ef4444' : '#38bdf8'}
                        stroke="#ffffff"
                        strokeWidth="1.5"
                      />
                      <text
                        x={nearRight ? ptX - 9 : ptX + 9}
                        y={Math.max(22, ptY - 8)}
                        textAnchor={nearRight ? 'end' : 'start'}
                        fill="#e2e8f0"
                        fontSize="9.5"
                        fontFamily="monospace"
                      >
                        α={kinematics.alphaDeg.toFixed(1)}° C_L={aero.cl.toFixed(2)}
                      </text>
                    </>
                  );
                })()}

                <text x={pW / 2} y={pH - 6} textAnchor="middle" fill="#94a3b8" fontSize="10">
                  Angle of Attack α (deg)
                </text>
                <text
                  x={12}
                  y={pH / 2}
                  textAnchor="middle"
                  fill="#94a3b8"
                  fontSize="10"
                  transform={`rotate(-90, 12, ${pH / 2})`}
                >
                  C_L
                </text>
              </svg>
            </div>
          </div>

          {/* Interactive Flight Experiment Controls */}
          <div className="rounded-xl border border-slate-800 bg-[#121b29] p-4">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 pb-3">
              <div>
                <h2 className="font-display text-sm font-semibold text-white">
                  Flight Test &amp; Disturbance Controls
                </h2>
                <div className="text-xs text-slate-400">
                  Test longitudinal static stability, AP1 trim, FBW stall protection, and runway takeoff acceleration.
                </div>
              </div>
              <span
                className={`rounded border px-2.5 py-1 font-mono text-[11px] font-semibold ${envelopeStatus.tone}`}
                data-testid="aero-envelope-status"
              >
                {envelopeStatus.label}
              </span>
            </div>

            <div className="mt-3 flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => simStore.dispatch({ type: 'SET_FLIGHT_DYNAMICS', action: 'trim' })}
                className="rounded-lg border border-sky-500/50 bg-[#0b111a] px-3 py-1.5 text-xs font-medium text-sky-300 hover:bg-sky-950/60"
              >
                1g Level Trim
              </button>
              <button
                type="button"
                onClick={() =>
                  simStore.dispatch({ type: 'SET_FLIGHT_DYNAMICS', action: 'pitch-pulse' })
                }
                className="rounded-lg border border-slate-700 bg-[#0b111a] px-3 py-1.5 text-xs font-medium text-slate-200 hover:bg-slate-800"
              >
                Pitch +4.5°/s Pulse
              </button>
              <button
                type="button"
                onClick={() =>
                  simStore.dispatch({ type: 'SET_FLIGHT_DYNAMICS', action: 'roll-bank-25' })
                }
                className="rounded-lg border border-slate-700 bg-[#0b111a] px-3 py-1.5 text-xs font-medium text-slate-200 hover:bg-slate-800"
              >
                Set 25° Bank Turn
              </button>
              <button
                type="button"
                onClick={() => {
                  simStore.dispatch({ type: 'LOAD_SCENARIO', scenarioId: 'takeoff-hold-rwy' });
                  simStore.dispatch({
                    type: 'SYS_GEAR_BRAKES',
                    target: 'parkingBrake',
                    value: false,
                  });
                  simStore.dispatch({ type: 'SYS_PROP_CONTROL', detent: 'TOGA' });
                }}
                className="rounded-lg border border-emerald-500/50 bg-[#0b111a] px-3 py-1.5 text-xs font-semibold text-emerald-300 hover:bg-emerald-950/60"
              >
                TOGA Takeoff Roll
              </button>
              <button
                type="button"
                onClick={() =>
                  simStore.dispatch({
                    type: 'COCKPIT_SIDESTICK',
                    pitch: systems.flightControls.sidestick.pitch > 0.5 ? 0 : 1.0,
                    roll: 0,
                  })
                }
                className={`rounded-lg border px-3 py-1.5 text-xs font-semibold ${
                  systems.flightControls.sidestick.pitch > 0.5
                    ? 'border-amber-500 bg-amber-950/70 text-amber-300'
                    : 'border-slate-700 bg-[#0b111a] text-slate-200 hover:bg-slate-800'
                }`}
              >
                {systems.flightControls.sidestick.pitch > 0.5
                  ? 'Release Aft Stick'
                  : 'Full Aft Stick (+1.0)'}
              </button>
              <button
                type="button"
                onClick={() => {
                  const next = adirusAllOff;
                  simStore.dispatch({ type: 'SYS_AVIONICS_SWITCH', target: 'adiru1', value: next });
                  simStore.dispatch({ type: 'SYS_AVIONICS_SWITCH', target: 'adiru2', value: next });
                  simStore.dispatch({ type: 'SYS_AVIONICS_SWITCH', target: 'adiru3', value: next });
                }}
                className={`rounded-lg border px-3 py-1.5 text-xs font-semibold ${
                  adirusAllOff
                    ? 'border-red-500/70 bg-red-950/70 text-red-300'
                    : 'border-slate-700 bg-[#0b111a] text-slate-200 hover:bg-slate-800'
                }`}
              >
                {adirusAllOff ? 'Restore ADIRUs (Normal)' : 'Kill ADIRUs (Direct Law)'}
              </button>
            </div>

            {/* Configuration & CG Sliders */}
            <div className="mt-4 grid grid-cols-1 gap-4 border-t border-slate-800 pt-4 md:grid-cols-3">
              <div>
                <div className="flex items-center justify-between text-xs">
                  <label htmlFor="fd-cg-slider" className="text-slate-300">
                    CG Trim Shift
                  </label>
                  <span className="font-mono text-sky-400 tabular-nums">
                    {massBalance.cgPercentMac.toFixed(1)} %MAC
                  </span>
                </div>
                <input
                  id="fd-cg-slider"
                  type="range"
                  min={-9}
                  max={10}
                  step={0.5}
                  value={massBalance.cgShiftPct}
                  onChange={(e) =>
                    simStore.dispatch({
                      type: 'SET_MASS_LOAD',
                      cgShiftPct: Number(e.target.value),
                    })
                  }
                  className="mt-1.5 w-full accent-sky-500"
                />
              </div>

              <div>
                <div className="flex items-center justify-between text-xs">
                  <label htmlFor="fd-payload-slider" className="text-slate-300">
                    Payload Mass
                  </label>
                  <span className="font-mono text-amber-400 tabular-nums">
                    {Math.round(massBalance.payloadKg).toLocaleString()} kg
                  </span>
                </div>
                <input
                  id="fd-payload-slider"
                  type="range"
                  min={0}
                  max={21500}
                  step={500}
                  value={massBalance.payloadKg}
                  onChange={(e) =>
                    simStore.dispatch({
                      type: 'SET_MASS_LOAD',
                      payloadKg: Number(e.target.value),
                    })
                  }
                  className="mt-1.5 w-full accent-amber-500"
                />
              </div>

              <div>
                <div className="flex items-center justify-between text-xs text-slate-300">
                  <span>Flap / Slat Schedule</span>
                  <span className="font-mono text-emerald-400 tabular-nums">
                    {FLAP_SCHEDULE[surfaces.flapConfig].flapDeg}° /{' '}
                    {FLAP_SCHEDULE[surfaces.flapConfig].slatDeg}°
                  </span>
                </div>
                <div className="mt-1.5 grid grid-cols-6 gap-1">
                  {FLAP_STEPS.map((cfg) => (
                    <button
                      key={cfg}
                      type="button"
                      onClick={() =>
                        simStore.dispatch({ type: 'COCKPIT_FLAP_LEVER', flapConfig: cfg })
                      }
                      className={`rounded py-1 font-mono text-[11px] font-semibold ${
                        surfaces.flapConfig === cfg
                          ? 'bg-amber-600 text-white'
                          : 'bg-[#0b111a] text-slate-300 hover:bg-slate-800'
                      }`}
                    >
                      {cfg}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Right Zone: 4-Force Balance & Flight Mechanics Readout Deck */}
        <aside className="space-y-4">
          <div className="rounded-xl border border-slate-800 bg-[#121b29] p-4">
            <div className="flex items-center justify-between border-b border-slate-800 pb-2.5">
              <h2 className="font-display text-sm font-semibold text-white">
                4-Force Free-Body Equilibrium
              </h2>
              <span className="font-mono text-xs text-slate-400 tabular-nums">
                q̄ {Math.round(kinematics.dynamicPressurePa).toLocaleString()} Pa
              </span>
            </div>

            <div className="mt-3 space-y-3 font-mono text-xs tabular-nums">
              {[
                {
                  label: 'Lift (L)',
                  valueKn: aero.liftN / 1000,
                  barColor: 'bg-emerald-500',
                  textColor: 'text-emerald-400',
                },
                {
                  label: 'Weight (W)',
                  valueKn: aero.weightN / 1000,
                  barColor: 'bg-rose-500',
                  textColor: 'text-rose-400',
                },
                {
                  label: 'Thrust (T)',
                  valueKn: aero.thrustN / 1000,
                  barColor: 'bg-sky-500',
                  textColor: 'text-sky-400',
                },
                {
                  label: 'Drag (D)',
                  valueKn: aero.dragN / 1000,
                  barColor: 'bg-amber-500',
                  textColor: 'text-amber-400',
                },
              ].map((item) => {
                const pct = Math.min(100, Math.max(1, (item.valueKn / (forceScaleMaxN / 1000)) * 100));
                return (
                  <div key={item.label}>
                    <div className="flex items-center justify-between">
                      <span className="font-sans text-slate-300">{item.label}</span>
                      <span className={`font-semibold ${item.textColor}`}>
                        {item.valueKn.toFixed(1)} kN
                      </span>
                    </div>
                    <div className="mt-1 h-2 w-full overflow-hidden rounded-full bg-slate-800">
                      <div
                        className={`h-full ${item.barColor}`}
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="rounded-xl border border-slate-800 bg-[#121b29] p-4">
            <h2 className="border-b border-slate-800 pb-2.5 font-display text-sm font-semibold text-white">
              6-DoF State &amp; Stability Telemetry
            </h2>
            <dl className="mt-3 grid grid-cols-2 gap-3 font-mono text-xs tabular-nums">
              <div className="rounded-lg border border-slate-800 bg-[#0b111a] p-2.5">
                <dt className="font-sans text-[11px] text-slate-400">Load Factor (n_z)</dt>
                <dd className="mt-0.5 text-base font-bold text-white">
                  {aero.loadFactorNz.toFixed(2)} g
                </dd>
              </div>
              <div className="rounded-lg border border-slate-800 bg-[#0b111a] p-2.5">
                <dt className="font-sans text-[11px] text-slate-400">Stall Margin</dt>
                <dd
                  className={`mt-0.5 text-base font-bold ${
                    aero.stallMarginDeg < 2 ? 'text-red-400' : 'text-emerald-400'
                  }`}
                >
                  {aero.stallMarginDeg.toFixed(1)}°
                </dd>
              </div>
              <div className="rounded-lg border border-slate-800 bg-[#0b111a] p-2.5">
                <dt className="font-sans text-[11px] text-slate-400">Altitude / V/S</dt>
                <dd className="mt-0.5 text-sm font-semibold text-slate-100">
                  {Math.round(atmosphere.altitudeFt).toLocaleString()} ft ·{' '}
                  {Math.round(fd.verticalSpeedFpm)} fpm
                </dd>
              </div>
              <div className="rounded-lg border border-slate-800 bg-[#0b111a] p-2.5">
                <dt className="font-sans text-[11px] text-slate-400">CAS / Mach</dt>
                <dd className="mt-0.5 text-sm font-semibold text-sky-400">
                  {Math.round(kinematics.casKt)} kt · M{kinematics.mach.toFixed(2)}
                </dd>
              </div>
              <div className="rounded-lg border border-slate-800 bg-[#0b111a] p-2.5">
                <dt className="font-sans text-[11px] text-slate-400">Pitch θ / Roll φ / γ</dt>
                <dd className="mt-0.5 text-sm font-semibold text-slate-100">
                  {kinematics.eulerDeg.pitch.toFixed(1)}° / {kinematics.eulerDeg.roll.toFixed(1)}° /{' '}
                  {fd.flightPathAngleDeg.toFixed(1)}°
                </dd>
              </div>
              <div className="rounded-lg border border-slate-800 bg-[#0b111a] p-2.5">
                <dt className="font-sans text-[11px] text-slate-400">THS Trim / Elevator</dt>
                <dd className="mt-0.5 text-sm font-semibold text-amber-400">
                  {fd.thsTrimDeg.toFixed(2)}° / {surfaces.elevatorDeg.toFixed(1)}°
                </dd>
              </div>
              <div className="rounded-lg border border-slate-800 bg-[#0b111a] p-2.5">
                <dt className="font-sans text-[11px] text-slate-400">FBW Control Law</dt>
                <dd className="mt-0.5 text-sm font-semibold text-emerald-400">
                  {systems.flightControls.activeLaw}
                </dd>
              </div>
              <div className="rounded-lg border border-slate-800 bg-[#0b111a] p-2.5">
                <dt className="font-sans text-[11px] text-slate-400">Ground Effect / Dist</dt>
                <dd className="mt-0.5 text-sm font-semibold text-slate-200">
                  {Math.round(aero.groundEffectFactor * 100)}% ·{' '}
                  {Math.round(fd.runwayDistanceM)} m
                </dd>
              </div>
            </dl>

            <p className="mt-3 border-t border-slate-800 pt-2.5 text-[11px] leading-relaxed text-slate-400">
              Model [APPROX]: A320-214 wing geometry (S = 122.4 m², AR = 9.50) coupled with
              Prandtl-Glauert compressibility, CG static margin (neutral point ~42% MAC),
              quaternion rigid-body integration, and Airbus Normal Law C* + α_prot limiters.
            </p>
          </div>
        </aside>
      </div>
    </div>
  );
}
