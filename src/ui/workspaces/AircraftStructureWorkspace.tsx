import { RefreshCw } from 'lucide-react';
import { useMemo, useState } from 'react';
import type { AircraftState } from '../../core/types/aircraft';
import { analyzeAirframeStructures } from '../../sim/labs/structuresLab';

interface AircraftStructureWorkspaceProps {
  state: AircraftState;
}

export function AircraftStructureWorkspace({
  state,
}: AircraftStructureWorkspaceProps) {
  const [liveLinked, setLiveLinked] = useState<boolean>(true);
  const [manualTotalMassKg, setManualTotalMassKg] = useState<number>(66000);
  const [manualFuelPerWingKg, setManualFuelPerWingKg] = useState<number>(4500);
  const [manualLoadFactorNz, setManualLoadFactorNz] = useState<number>(1.0);
  const [manualCabinDiffPsi, setManualCabinDiffPsi] = useState<number>(8.06);
  const [selectedSpanIdx, setSelectedSpanIdx] = useState<number>(0);

  const liveTotalMass = Math.round(state.massBalance.totalMassKg);
  const liveFuelPerWing = Math.round(
    (state.massBalance.fuelWingLeftKg + state.massBalance.fuelWingRightKg) / 2,
  );
  const liveNz = Number(
    Math.max(-1.0, Math.min(2.5, state.flightDynamics.aero.loadFactorNz)).toFixed(2),
  );
  const livePsi = Number(
    Math.max(0, Math.min(8.5, state.systems.ecs.diffPsi)).toFixed(2),
  );

  const totalMassKg = liveLinked ? liveTotalMass : manualTotalMassKg;
  const fuelPerWingKg = liveLinked ? liveFuelPerWing : manualFuelPerWingKg;
  const loadFactorNz = liveLinked ? liveNz : manualLoadFactorNz;
  const cabinDiffPsi = liveLinked ? livePsi : manualCabinDiffPsi;

  const detachToManual = () => {
    if (liveLinked) {
      setManualTotalMassKg(liveTotalMass);
      setManualFuelPerWingKg(liveFuelPerWing);
      setManualLoadFactorNz(liveNz);
      setManualCabinDiffPsi(livePsi);
      setLiveLinked(false);
    }
  };
  const setTotalMassKg = (v: number) => { detachToManual(); setManualTotalMassKg(v); };
  const setFuelPerWingKg = (v: number) => { detachToManual(); setManualFuelPerWingKg(v); };
  const setLoadFactorNz = (v: number) => { detachToManual(); setManualLoadFactorNz(v); };
  const setCabinDiffPsi = (v: number) => { detachToManual(); setManualCabinDiffPsi(v); };

  const analysis = useMemo(
    () =>
      analyzeAirframeStructures({
        totalMassKg,
        fuelPerWingKg,
        loadFactorNz,
        cabinDiffPsi,
      }),
    [totalMassKg, fuelPerWingKg, loadFactorNz, cabinDiffPsi],
  );

  const syncFromLiveAircraft = () => {
    setManualTotalMassKg(liveTotalMass);
    setManualFuelPerWingKg(liveFuelPerWing);
    setManualLoadFactorNz(liveNz);
    setManualCabinDiffPsi(livePsi);
    setLiveLinked(true);
  };

  // Bending Moment Chart coordinates
  const W = 640;
  const H = 270;
  const padL = 56;
  const padR = 54;
  const padT = 22;
  const padB = 34;

  const moments = analysis.stations.flatMap((s) => [
    s.bendingMnM,
    s.bendingWithoutFuelMnM,
  ]);
  const mMin = Math.min(0, ...moments) * 1.1;
  const mMax = Math.max(0.5, ...moments) * 1.12;
  const mSpan = Math.max(0.5, mMax - mMin);

  const shears = analysis.stations.map((s) => s.shearKn);
  const vMin = Math.min(0, ...shears) * 1.1;
  const vMax = Math.max(50, ...shears) * 1.12;
  const vSpan = Math.max(50, vMax - vMin);

  const mapY = (yM: number) =>
    padL + ((yM - 1.97) / (17.05 - 1.97)) * (W - padL - padR);
  const mapM = (m: number) =>
    H - padB - ((m - mMin) / mSpan) * (H - padT - padB);
  const mapV = (v: number) =>
    H - padB - ((v - vMin) / vSpan) * (H - padT - padB);

  const momentFuelPath = analysis.stations
    .map(
      (s, i) =>
        `${i === 0 ? 'M' : 'L'} ${mapY(s.yM).toFixed(1)} ${mapM(s.bendingMnM).toFixed(1)}`,
    )
    .join(' ');
  const momentDryPath = analysis.stations
    .map(
      (s, i) =>
        `${i === 0 ? 'M' : 'L'} ${mapY(s.yM).toFixed(1)} ${mapM(s.bendingWithoutFuelMnM).toFixed(1)}`,
    )
    .join(' ');
  const shearPath = analysis.stations
    .map(
      (s, i) =>
        `${i === 0 ? 'M' : 'L'} ${mapY(s.yM).toFixed(1)} ${mapV(s.shearKn).toFixed(1)}`,
    )
    .join(' ');

  // Deflection SVG
  const dW = 640;
  const dH = 145;
  const dBaseY = 95;
  const deflScale = 16; // px per meter deflection
  const deflPath = analysis.stations
    .map(
      (s, i) =>
        `${i === 0 ? 'M' : 'L'} ${mapY(s.yM).toFixed(1)} ${(dBaseY - s.deflectionM * deflScale).toFixed(1)}`,
    )
    .join(' ');

  const activeStation = analysis.stations[selectedSpanIdx] ?? analysis.stations[0];

  const stressTone =
    analysis.aluminumYieldMarginPct < 25
      ? 'text-red-400 border-red-500/60 bg-red-950/60'
      : analysis.aluminumYieldMarginPct < 45
        ? 'text-amber-300 border-amber-500/60 bg-amber-950/60'
        : 'text-emerald-300 border-emerald-500/50 bg-emerald-950/50';

  return (
    <div
      className="mx-auto max-w-[1440px] space-y-4 p-4"
      data-testid="aircraft-structure-workspace"
    >
      {/* Top Bar */}
      <section className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-800 bg-[#121b29] px-4 py-3">
        <div>
          <div className="text-xs text-slate-400">
            Phase 6 · Cantilevered 7075-T6 Wing Box · 2024-T3 Fuselage Pressure Vessel [APPROX]
          </div>
          <h1 className="font-display text-lg font-semibold text-white">
            Aircraft Structures &amp; Load Paths Lab
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => {
              setLoadFactorNz(1.0);
              setFuelPerWingKg(4500);
              setTotalMassKg(66000);
              setCabinDiffPsi(8.06);
            }}
            className="rounded-lg border border-slate-700 bg-[#0b111a] px-2.5 py-1.5 text-xs text-slate-200 hover:bg-slate-800"
          >
            1.0g Cruise
          </button>
          <button
            type="button"
            data-testid="preset-pullup-25g"
            onClick={() => {
              setLoadFactorNz(2.5);
              setFuelPerWingKg(4500);
              setTotalMassKg(73500);
            }}
            className="rounded-lg border border-amber-500/50 bg-[#0b111a] px-2.5 py-1.5 text-xs font-semibold text-amber-300 hover:bg-amber-950/60"
          >
            +2.5g Pull-Up Limit
          </button>
          <button
            type="button"
            onClick={() => {
              setLoadFactorNz(2.5);
              setFuelPerWingKg(0);
              setTotalMassKg(62500);
            }}
            className="rounded-lg border border-rose-500/50 bg-[#0b111a] px-2.5 py-1.5 text-xs font-semibold text-rose-300 hover:bg-rose-950/60"
          >
            Dry Wing MZFW 2.5g
          </button>
          <button
            type="button"
            onClick={() => setLoadFactorNz(-1.0)}
            className="rounded-lg border border-slate-700 bg-[#0b111a] px-2.5 py-1.5 text-xs text-slate-200 hover:bg-slate-800"
          >
            -1.0g Pushover
          </button>

          <button
            type="button"
            onClick={syncFromLiveAircraft}
            className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold whitespace-nowrap shrink-0 transition-colors ${
              liveLinked
                ? 'border-emerald-500/70 bg-emerald-950/60 text-emerald-300'
                : 'border-amber-500/60 bg-amber-950/40 text-amber-300 hover:bg-sky-900/60'
            }`}
          >
            <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{liveLinked ? 'Live Aircraft Linked' : 'Sandbox · Re-Link Live'}</span>
          </button>
        </div>
      </section>

      {/* Main 2-Zone Structural Workbench */}
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-[1.3fr_1fr]">
        {/* Left Zone: Load Controls, Bending Moment V(y)/M(y) Chart & Wing Flex Profile */}
        <section className="space-y-4">
          <div className="rounded-xl border border-slate-800 bg-[#121b29] p-4">
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-4">
              <div>
                <div className="flex items-center justify-between text-xs">
                  <label htmlFor="str-nz-slider" className="text-slate-300">
                    Load Factor n_z
                  </label>
                  <span className="font-mono text-amber-400 tabular-nums">
                    {loadFactorNz.toFixed(2)} g
                  </span>
                </div>
                <input
                  id="str-nz-slider"
                  type="range"
                  min={-1.0}
                  max={2.5}
                  step={0.05}
                  value={loadFactorNz}
                  onChange={(e) => setLoadFactorNz(Number(e.target.value))}
                  className="mt-1.5 w-full accent-amber-500"
                />
              </div>

              <div>
                <div className="flex items-center justify-between text-xs">
                  <label htmlFor="str-fuel-slider" className="text-slate-300">
                    Fuel per Wing
                  </label>
                  <span className="font-mono text-emerald-400 tabular-nums">
                    {fuelPerWingKg.toLocaleString()} kg
                  </span>
                </div>
                <input
                  id="str-fuel-slider"
                  type="range"
                  min={0}
                  max={6200}
                  step={100}
                  value={fuelPerWingKg}
                  onChange={(e) => setFuelPerWingKg(Number(e.target.value))}
                  className="mt-1.5 w-full accent-emerald-500"
                />
              </div>

              <div>
                <div className="flex items-center justify-between text-xs">
                  <label htmlFor="str-mass-slider" className="text-slate-300">
                    Gross Mass
                  </label>
                  <span className="font-mono text-sky-400 tabular-nums">
                    {(totalMassKg / 1000).toFixed(1)} t
                  </span>
                </div>
                <input
                  id="str-mass-slider"
                  type="range"
                  min={43000}
                  max={77000}
                  step={500}
                  value={totalMassKg}
                  onChange={(e) => setTotalMassKg(Number(e.target.value))}
                  className="mt-1.5 w-full accent-sky-500"
                />
              </div>

              <div>
                <div className="flex items-center justify-between text-xs">
                  <label htmlFor="str-psi-slider" className="text-slate-300">
                    Cabin ΔP
                  </label>
                  <span className="font-mono text-rose-400 tabular-nums">
                    {cabinDiffPsi.toFixed(2)} psi
                  </span>
                </div>
                <input
                  id="str-psi-slider"
                  type="range"
                  min={0}
                  max={8.5}
                  step={0.1}
                  value={cabinDiffPsi}
                  onChange={(e) => setCabinDiffPsi(Number(e.target.value))}
                  className="mt-1.5 w-full accent-rose-500"
                />
              </div>
            </div>
          </div>

          {/* Spanwise Bending Moment M(y) & Shear V(y) */}
          <div className="rounded-xl border border-slate-800 bg-[#121b29] p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="font-display text-sm font-semibold text-white">
                  Wing Spanwise Bending Moment M(y) &amp; Shear V(y)
                </h2>
                <div className="mt-0.5 flex flex-wrap items-center gap-4 text-[11px]">
                  <span className="text-sky-300">
                    M(y) With Fuel (MN·m)
                  </span>
                  <span className="text-amber-300">
                    M(y) Dry Wing Baseline (dashed)
                  </span>
                  <span className="text-emerald-300">
                    Shear V(y) (kN)
                  </span>
                </div>
              </div>
              <div className="font-mono text-xs text-slate-300 tabular-nums">
                Engine pod step relief @ y = 5.75 m
              </div>
            </div>

            <svg
              viewBox={`0 0 ${W} ${H}`}
              className="mt-2.5 w-full rounded-lg border border-slate-800 bg-[#070c13]"
              data-testid="wing-bending-chart"
            >
              {[2, 5, 8, 11, 14, 17].map((yM) => (
                <g key={yM}>
                  <line
                    x1={mapY(yM)}
                    y1={padT}
                    x2={mapY(yM)}
                    y2={H - padB}
                    stroke="#1e293b"
                    strokeWidth="1"
                  />
                  <text
                    x={mapY(yM)}
                    y={H - padB + 14}
                    textAnchor="middle"
                    fill="#64748b"
                    fontSize="9"
                    fontFamily="monospace"
                  >
                    {yM}m
                  </text>
                </g>
              ))}

              {/* Zero baseline */}
              <line
                x1={padL}
                y1={mapM(0)}
                x2={W - padR}
                y2={mapM(0)}
                stroke="#334155"
                strokeWidth="1"
              />

              {/* Engine Pod Station */}
              <line
                x1={mapY(5.75)}
                y1={padT}
                x2={mapY(5.75)}
                y2={H - padB}
                stroke="#475569"
                strokeWidth="1.2"
                strokeDasharray="3 3"
              />

              <path d={shearPath} fill="none" stroke="#10b981" strokeWidth="1.6" strokeOpacity="0.85" />
              <path d={momentDryPath} fill="none" stroke="#f59e0b" strokeWidth="2" strokeDasharray="5 4" />
              <path d={momentFuelPath} fill="none" stroke="#38bdf8" strokeWidth="2.5" />

              {activeStation && (
                <g>
                  <line
                    x1={mapY(activeStation.yM)}
                    y1={padT}
                    x2={mapY(activeStation.yM)}
                    y2={H - padB}
                    stroke="#94a3b8"
                    strokeWidth="1"
                  />
                  <circle
                    cx={mapY(activeStation.yM)}
                    cy={mapM(activeStation.bendingMnM)}
                    r="4.5"
                    fill="#38bdf8"
                    stroke="#ffffff"
                    strokeWidth="1.5"
                  />
                </g>
              )}

              {analysis.stations.map((s, idx) => (
                <circle
                  key={s.yM}
                  cx={mapY(s.yM)}
                  cy={mapM(s.bendingMnM)}
                  r="8"
                  fill="transparent"
                  className="cursor-pointer"
                  onMouseEnter={() => setSelectedSpanIdx(idx)}
                  onClick={() => setSelectedSpanIdx(idx)}
                />
              ))}

              <text x={padL - 8} y={padT + 8} textAnchor="end" fill="#38bdf8" fontSize="9.5" fontFamily="monospace">
                {mMax.toFixed(1)} MN·m
              </text>
              <text x={W - padR + 8} y={padT + 8} textAnchor="start" fill="#10b981" fontSize="9.5" fontFamily="monospace">
                {Math.round(vMax)} kN
              </text>
              <text x={W / 2} y={H - 8} textAnchor="middle" fill="#94a3b8" fontSize="10">
                Half-Span Station y (m · Root 1.97 m to Wingtip 17.05 m)
              </text>
            </svg>
          </div>

          {/* Wing Elastic Deflection Profile */}
          <div className="rounded-xl border border-slate-800 bg-[#121b29] p-4">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-sm font-semibold text-white">
                Cantilevered Spar Elastic Deflection Profile
              </h2>
              <span className="font-mono text-xs text-sky-400 tabular-nums" data-testid="wingtip-deflection-readout">
                Tip δ = {analysis.tipDeflectionM >= 0 ? '+' : ''}{analysis.tipDeflectionM.toFixed(2)} m · Twist θ = {analysis.peakTwistDeg >= 0 ? '+' : ''}{analysis.peakTwistDeg.toFixed(2)}°
              </span>
            </div>

            <svg
              viewBox={`0 0 ${dW} ${dH}`}
              className="mt-2 w-full rounded-lg border border-slate-800 bg-[#070c13]"
            >
              {/* Unloaded Neutral Wing Reference */}
              <line
                x1={mapY(1.97)}
                y1={dBaseY}
                x2={mapY(17.05)}
                y2={dBaseY}
                stroke="#334155"
                strokeWidth="1.5"
                strokeDasharray="4 4"
              />
              {/* Fuselage Root Clamp */}
              <rect
                x={mapY(1.97) - 18}
                y={dBaseY - 22}
                width="18"
                height="44"
                rx="4"
                fill="#1e293b"
                stroke="#475569"
              />
              {/* Deflected Wing Box */}
              <path d={deflPath} fill="none" stroke="#38bdf8" strokeWidth="4" strokeLinecap="round" />
              <circle
                cx={mapY(17.05)}
                cy={dBaseY - analysis.tipDeflectionM * deflScale}
                r="4"
                fill="#10b981"
              />
              <text
                x={mapY(17.05) - 6}
                y={Math.max(18, dBaseY - analysis.tipDeflectionM * deflScale - 10)}
                textAnchor="end"
                fill="#e2e8f0"
                fontSize="10"
                fontFamily="monospace"
              >
                Wingtip {analysis.tipDeflectionM.toFixed(2)} m
              </text>
            </svg>
          </div>
        </section>

        {/* Right Zone: Fuselage Pressure Vessel, Structural Margins & Station Table */}
        <aside className="space-y-4">
          <div className="rounded-xl border border-slate-800 bg-[#121b29] p-4">
            <div className="flex items-center justify-between border-b border-slate-800 pb-2.5">
              <h2 className="font-display text-sm font-semibold text-white">
                Primary Structural Telemetry
              </h2>
              <span className={`rounded border px-2.5 py-0.5 font-mono text-[11px] font-semibold ${stressTone}`}>
                Margin {analysis.aluminumYieldMarginPct.toFixed(1)}%
              </span>
            </div>

            <dl className="mt-3 grid grid-cols-2 gap-3 font-mono text-xs tabular-nums">
              <div className="rounded-lg border border-slate-800 bg-[#0b111a] p-2.5">
                <dt className="font-sans text-[11px] text-slate-400">Root Moment (With Fuel)</dt>
                <dd className="mt-0.5 text-base font-bold text-sky-400" data-testid="root-moment-readout">
                  {analysis.rootMomentMnM.toFixed(3)} MN·m
                </dd>
              </div>
              <div className="rounded-lg border border-slate-800 bg-[#0b111a] p-2.5">
                <dt className="font-sans text-[11px] text-slate-400">Dry Wing Baseline</dt>
                <dd className="mt-0.5 text-base font-bold text-amber-400" data-testid="dry-moment-readout">
                  {analysis.rootMomentDryWingMnM.toFixed(3)} MN·m
                </dd>
              </div>
              <div className="rounded-lg border border-slate-800 bg-[#0b111a] p-2.5">
                <dt className="font-sans text-[11px] text-slate-400">Fuel Inertial Relief</dt>
                <dd className="mt-0.5 text-sm font-semibold text-emerald-400">
                  {analysis.fuelReliefPct.toFixed(1)}% reduction
                </dd>
              </div>
              <div className="rounded-lg border border-slate-800 bg-[#0b111a] p-2.5">
                <dt className="font-sans text-[11px] text-slate-400">Peak 7075-T6 Spar Stress</dt>
                <dd className="mt-0.5 text-sm font-semibold text-slate-100">
                  {analysis.peakSparStressMpa.toFixed(1)} MPa
                </dd>
              </div>
            </dl>

            {/* Cylindrical Fuselage Pressure Vessel */}
            <div className="mt-4 border-t border-slate-800 pt-3">
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold text-slate-200">
                  Cylindrical Fuselage Vessel (R = 1.975 m, t = 1.8 mm)
                </span>
                <span className="font-mono text-rose-400">σ_θ = 2 · σ_z</span>
              </div>
              <dl className="mt-2.5 grid grid-cols-2 gap-3 font-mono text-xs tabular-nums">
                <div className="rounded-lg border border-slate-800 bg-[#0b111a] p-2.5">
                  <dt className="font-sans text-[10px] text-slate-400">Hoop Stress σ_θ = ΔP·R/t</dt>
                  <dd className="mt-0.5 text-sm font-bold text-rose-400" data-testid="hoop-stress-readout">
                    {analysis.fuselageHoopStressMpa.toFixed(1)} MPa
                  </dd>
                </div>
                <div className="rounded-lg border border-slate-800 bg-[#0b111a] p-2.5">
                  <dt className="font-sans text-[10px] text-slate-400">Axial Stress σ_z = ΔP·R/2t</dt>
                  <dd className="mt-0.5 text-sm font-bold text-slate-200">
                    {analysis.fuselageAxialStressMpa.toFixed(1)} MPa
                  </dd>
                </div>
              </dl>
            </div>
          </div>

          {/* Spanwise Station Table */}
          <div className="rounded-xl border border-slate-800 bg-[#121b29] p-4">
            <h2 className="border-b border-slate-800 pb-2 font-display text-sm font-semibold text-white">
              Wing Box Spanwise Stations
            </h2>
            <div className="mt-2 max-h-64 overflow-y-auto">
              <table className="w-full text-left font-mono text-xs tabular-nums">
                <thead className="sticky top-0 bg-[#121b29] text-[11px] text-slate-400">
                  <tr className="border-b border-slate-800">
                    <th className="py-1.5 pr-2">y (m)</th>
                    <th className="py-1.5 pr-2 text-right">V (kN)</th>
                    <th className="py-1.5 pr-2 text-right text-sky-400">M (MN·m)</th>
                    <th className="py-1.5 pr-2 text-right">Stress</th>
                    <th className="py-1.5 pr-2 text-right">δ (m)</th>
                    <th className="py-1.5 text-right">θ (°)</th>
                  </tr>
                </thead>
                <tbody>
                  {analysis.stations.map((s, idx) => (
                    <tr
                      key={s.yM}
                      onClick={() => setSelectedSpanIdx(idx)}
                      className={`cursor-pointer border-b border-slate-800/70 ${
                        idx === selectedSpanIdx
                          ? 'bg-sky-950/50 text-white'
                          : 'text-slate-300 hover:bg-slate-800/40'
                      }`}
                    >
                      <td className="py-1.5 pr-2">{s.yM.toFixed(2)}</td>
                      <td className="py-1.5 pr-2 text-right">{s.shearKn.toFixed(1)}</td>
                      <td className="py-1.5 pr-2 text-right text-sky-300">
                        {s.bendingMnM.toFixed(3)}
                      </td>
                      <td className="py-1.5 pr-2 text-right">{s.stressMpa.toFixed(1)} MPa</td>
                      <td className="py-1.5 pr-2 text-right">{s.deflectionM.toFixed(3)}</td>
                      <td className="py-1.5 text-right text-amber-300">{s.twistDeg.toFixed(2)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </aside>
      </div>
    </div>
  );
}
