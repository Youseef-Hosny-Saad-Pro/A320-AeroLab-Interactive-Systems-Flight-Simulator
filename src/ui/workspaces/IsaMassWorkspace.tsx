import type { AircraftState } from '../../core/types/aircraft';
import { A320_214_PROFILE } from '../../data/variants/a320_214';
import { simStore } from '../../state/SimStore';

interface IsaMassWorkspaceProps {
  state: AircraftState;
}

export function IsaMassWorkspace({ state }: IsaMassWorkspaceProps) {
  const { atmosphere, kinematics, massBalance } = state;
  const limits = A320_214_PROFILE.massLimits;

  // Map CG (%MAC: 10..48) and Mass (40,000..82,000 kg) into SVG envelope box (360x220)
  const plotW = 360;
  const plotH = 220;
  const xForMac = (mac: number) => ((mac - 12) / (46 - 12)) * plotW;
  const yForMass = (kg: number) => plotH - ((kg - 40000) / (82000 - 40000)) * plotH;

  const cgX = xForMac(massBalance.cgPercentMac);
  const cgY = yForMass(massBalance.totalMassKg);

  return (
    <div className="mx-auto grid max-w-[1320px] grid-cols-1 gap-6 p-6 lg:grid-cols-2">
      {/* Left Pane: ISA 1976 Atmosphere & Compressible Airspeed */}
      <section className="rounded-xl border border-slate-800 bg-[#121b29] p-6">
        <div className="border-b border-slate-800 pb-4">
          <h2 className="font-display text-lg font-semibold text-white">
            ISA 1976 Atmosphere & Airspeed Kernel
          </h2>
          <p className="mt-1 text-sm text-slate-400">
            Adjust altitude, temperature deviation, and True Airspeed to update the authoritative simulation state and compressible pitot-static equations.
          </p>
        </div>

        <div className="mt-5 space-y-5">
          <div>
            <div className="flex items-center justify-between text-sm">
              <label htmlFor="isa-alt-slider" className="font-medium text-slate-200">
                Pressure Altitude
              </label>
              <span className="font-mono tabular-nums text-sky-400">
                {Math.round(atmosphere.altitudeFt).toLocaleString()} ft ({Math.round(atmosphere.altitudeM).toLocaleString()} m)
              </span>
            </div>
            <input
              id="isa-alt-slider"
              type="range"
              min={0}
              max={41000}
              step={500}
              value={Math.round(atmosphere.altitudeFt)}
              onChange={(e) =>
                simStore.dispatch({
                  type: 'SET_ENVIRONMENT',
                  altitudeFt: Number(e.target.value),
                })
              }
              className="mt-2 w-full accent-sky-500"
            />
          </div>

          <div>
            <div className="flex items-center justify-between text-sm">
              <label htmlFor="isa-temp-slider" className="font-medium text-slate-200">
                ISA Temperature Deviation (ΔISA)
              </label>
              <span className="font-mono tabular-nums text-sky-400">
                {atmosphere.deltaIsaC >= 0 ? `+${atmosphere.deltaIsaC}` : atmosphere.deltaIsaC} °C
              </span>
            </div>
            <input
              id="isa-temp-slider"
              type="range"
              min={-25}
              max={35}
              step={1}
              value={atmosphere.deltaIsaC}
              onChange={(e) =>
                simStore.dispatch({
                  type: 'SET_ENVIRONMENT',
                  deltaIsaC: Number(e.target.value),
                })
              }
              className="mt-2 w-full accent-sky-500"
            />
          </div>

          <div>
            <div className="flex items-center justify-between text-sm">
              <label htmlFor="isa-tas-slider" className="font-medium text-slate-200">
                True Airspeed (TAS)
              </label>
              <span className="font-mono tabular-nums text-sky-400">
                {Math.round(kinematics.tasKt)} kt
              </span>
            </div>
            <input
              id="isa-tas-slider"
              type="range"
              min={0}
              max={520}
              step={5}
              value={Math.round(kinematics.tasKt)}
              onChange={(e) =>
                simStore.dispatch({
                  type: 'SET_ENVIRONMENT',
                  tasKt: Number(e.target.value),
                })
              }
              className="mt-2 w-full accent-sky-500"
            />
          </div>
        </div>

        {/* Derived Atmospheric & Airdata Readout Grid */}
        <div className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-3">
          <div className="rounded-lg border border-slate-800 bg-slate-900/80 p-3">
            <div className="text-xs text-slate-400">Static Temp (OAT)</div>
            <div className="mt-1 font-mono text-base font-semibold tabular-nums text-white">
              {atmosphere.temperatureC.toFixed(1)} °C
            </div>
          </div>
          <div className="rounded-lg border border-slate-800 bg-slate-900/80 p-3">
            <div className="text-xs text-slate-400">Static Pressure</div>
            <div className="mt-1 font-mono text-base font-semibold tabular-nums text-white">
              {atmosphere.pressureHpa.toFixed(1)} hPa
            </div>
          </div>
          <div className="rounded-lg border border-slate-800 bg-slate-900/80 p-3">
            <div className="text-xs text-slate-400">Air Density (ρ)</div>
            <div className="mt-1 font-mono text-base font-semibold tabular-nums text-white">
              {atmosphere.densityKgM3.toFixed(4)} kg/m³
            </div>
          </div>
          <div className="rounded-lg border border-slate-800 bg-slate-900/80 p-3">
            <div className="text-xs text-slate-400">Calibrated (CAS)</div>
            <div className="mt-1 font-mono text-base font-semibold tabular-nums text-amber-400">
              {kinematics.casKt.toFixed(1)} kt
            </div>
          </div>
          <div className="rounded-lg border border-slate-800 bg-slate-900/80 p-3">
            <div className="text-xs text-slate-400">Mach Number</div>
            <div className="mt-1 font-mono text-base font-semibold tabular-nums text-amber-400">
              M {kinematics.mach.toFixed(3)}
            </div>
          </div>
          <div className="rounded-lg border border-slate-800 bg-slate-900/80 p-3">
            <div className="text-xs text-slate-400">Dynamic Pressure (q̄)</div>
            <div className="mt-1 font-mono text-base font-semibold tabular-nums text-white">
              {(kinematics.dynamicPressurePa / 1000).toFixed(2)} kPa
            </div>
          </div>
        </div>
      </section>

      {/* Right Pane: Weight & Center of Gravity Envelope */}
      <section className="rounded-xl border border-slate-800 bg-[#121b29] p-6">
        <div className="flex flex-wrap items-start justify-between gap-2 border-b border-slate-800 pb-4">
          <div>
            <h2 className="font-display text-lg font-semibold text-white">
              A320-214 Mass & Center of Gravity
            </h2>
            <p className="mt-1 text-sm text-slate-400">
              Live loading updates total mass, zero-fuel mass, and the 3D CG marker in X-Ray mode.
            </p>
          </div>
          <span
            className={`font-mono text-xs font-semibold ${
              massBalance.withinMassLimits && massBalance.withinCgEnvelope
                ? 'text-emerald-400'
                : 'text-rose-400'
            }`}
          >
            {massBalance.withinMassLimits && massBalance.withinCgEnvelope
              ? 'WITHIN ENVELOPE'
              : 'LIMIT EXCEEDED'}
          </span>
        </div>

        <div className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <div className="flex justify-between text-xs">
              <label htmlFor="payload-slider" className="font-medium text-slate-200">
                Payload
              </label>
              <span className="font-mono tabular-nums text-sky-400">
                {Math.round(massBalance.payloadKg).toLocaleString()} kg
              </span>
            </div>
            <input
              id="payload-slider"
              type="range"
              min={0}
              max={21000}
              step={250}
              value={massBalance.payloadKg}
              onChange={(e) =>
                simStore.dispatch({
                  type: 'SET_MASS_LOAD',
                  payloadKg: Number(e.target.value),
                })
              }
              className="mt-1.5 w-full accent-sky-500"
            />
          </div>

          <div>
            <div className="flex justify-between text-xs">
              <label htmlFor="center-fuel-slider" className="font-medium text-slate-200">
                Center Tank Fuel
              </label>
              <span className="font-mono tabular-nums text-sky-400">
                {Math.round(massBalance.fuelCenterKg).toLocaleString()} kg
              </span>
            </div>
            <input
              id="center-fuel-slider"
              type="range"
              min={0}
              max={6400}
              step={200}
              value={massBalance.fuelCenterKg}
              onChange={(e) =>
                simStore.dispatch({
                  type: 'SET_MASS_LOAD',
                  fuelCenterKg: Number(e.target.value),
                })
              }
              className="mt-1.5 w-full accent-sky-500"
            />
          </div>

          <div>
            <div className="flex justify-between text-xs">
              <label htmlFor="wing-fuel-slider" className="font-medium text-slate-200">
                Wing Tanks (L + R Symmetric)
              </label>
              <span className="font-mono tabular-nums text-sky-400">
                {Math.round(massBalance.fuelWingLeftKg + massBalance.fuelWingRightKg).toLocaleString()} kg
              </span>
            </div>
            <input
              id="wing-fuel-slider"
              type="range"
              min={0}
              max={12200}
              step={200}
              value={massBalance.fuelWingLeftKg + massBalance.fuelWingRightKg}
              onChange={(e) => {
                const half = Number(e.target.value) / 2;
                simStore.dispatch({
                  type: 'SET_MASS_LOAD',
                  fuelWingLeftKg: half,
                  fuelWingRightKg: half,
                });
              }}
              className="mt-1.5 w-full accent-sky-500"
            />
          </div>

          <div>
            <div className="flex justify-between text-xs">
              <label htmlFor="cg-trim-slider" className="font-medium text-slate-200">
                Cargo / Trim CG Shift
              </label>
              <span className="font-mono tabular-nums text-amber-400">
                {massBalance.cgPercentMac.toFixed(1)} %MAC
              </span>
            </div>
            <input
              id="cg-trim-slider"
              type="range"
              min={-9}
              max={9}
              step={0.5}
              value={massBalance.cgShiftPct}
              onChange={(e) =>
                simStore.dispatch({
                  type: 'SET_MASS_LOAD',
                  cgShiftPct: Number(e.target.value),
                })
              }
              className="mt-1.5 w-full accent-amber-500"
            />
          </div>
        </div>

        {/* SVG Mass vs CG %MAC Envelope Diagram */}
        <div className="mt-5 rounded-lg border border-slate-800 bg-[#0b111a] p-4">
          <div className="mb-2 flex items-center justify-between text-xs text-slate-400">
            <span>Mass vs. CG Envelope (%MAC)</span>
            <span className="font-mono tabular-nums text-slate-200">
              Total: {Math.round(massBalance.totalMassKg).toLocaleString()} kg · ZFW:{' '}
              {Math.round(massBalance.zeroFuelMassKg).toLocaleString()} kg
            </span>
          </div>
          <svg
            viewBox={`-44 -10 ${plotW + 64} ${plotH + 38}`}
            className="h-52 w-full"
            role="img"
            aria-label="A320-214 Mass versus Center of Gravity envelope"
          >
            {/* Grid lines */}
            {[45000, 55000, 66000, 77000].map((mass) => (
              <g key={mass}>
                <line
                  x1={0}
                  y1={yForMass(mass)}
                  x2={plotW}
                  y2={yForMass(mass)}
                  stroke={mass === 77000 ? '#ef4444' : '#1e293b'}
                  strokeDasharray={mass === 77000 ? '4 4' : undefined}
                />
                <text
                  x={-6}
                  y={yForMass(mass) + 4}
                  textAnchor="end"
                  className="fill-slate-400 font-mono text-[10px]"
                >
                  {(mass / 1000).toFixed(0)}t
                </text>
              </g>
            ))}

            {/* Operational CG Box */}
            <rect
              x={xForMac(limits.cgMinMacPct.value)}
              y={yForMass(limits.mtowKg.value)}
              width={xForMac(limits.cgMaxMacPct.value) - xForMac(limits.cgMinMacPct.value)}
              height={yForMass(limits.oewKg.value) - yForMass(limits.mtowKg.value)}
              fill="rgba(14, 165, 233, 0.14)"
              stroke="#0ea5e9"
              strokeWidth="1.5"
            />

            {/* Axis Labels */}
            {[17, 25, 33, 41].map((mac) => (
              <text
                key={mac}
                x={xForMac(mac)}
                y={plotH + 16}
                textAnchor="middle"
                className="fill-slate-400 font-mono text-[10px]"
              >
                {mac}%
              </text>
            ))}

            {/* Live Operating Point */}
            <circle
              cx={cgX}
              cy={cgY}
              r={6}
              fill={
                massBalance.withinMassLimits && massBalance.withinCgEnvelope
                  ? '#10b981'
                  : '#f43f5e'
              }
              stroke="#ffffff"
              strokeWidth="1.5"
            />
          </svg>
        </div>
      </section>
    </div>
  );
}
