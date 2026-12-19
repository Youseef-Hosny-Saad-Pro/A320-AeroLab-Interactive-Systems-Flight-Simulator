import { RefreshCw, Upload } from 'lucide-react';
import { useMemo, useState } from 'react';
import type { AircraftState } from '../../core/types/aircraft';
import {
  analyzeTurbofanCycle,
  sweepPropulsionVsAltitude,
} from '../../sim/labs/propulsionLab';
import { simStore } from '../../state/SimStore';

interface PropulsionLabWorkspaceProps {
  state: AircraftState;
}

export function PropulsionLabWorkspace({ state }: PropulsionLabWorkspaceProps) {
  const [liveLinked, setLiveLinked] = useState<boolean>(true);
  const [manualN1Pct, setManualN1Pct] = useState<number>(84.5);
  const [manualAltitudeFt, setManualAltitudeFt] = useState<number>(35000);
  const [manualMach, setManualMach] = useState<number>(0.78);
  const [manualDeltaIsaC, setManualDeltaIsaC] = useState<number>(0);
  const [manualBleedOn, setManualBleedOn] = useState<boolean>(true);

  const liveN1 = Math.max(
    19.5,
    Number(
      (
        (state.systems.propulsion.engines[0].n1Pct +
          state.systems.propulsion.engines[1].n1Pct) /
        2
      ).toFixed(1),
    ),
  );
  const liveAlt = Math.round(state.atmosphere.altitudeFt);
  const liveMach = Number(Math.min(0.85, state.kinematics.mach).toFixed(2));
  const liveDeltaIsa = Math.round(state.atmosphere.deltaIsaC);
  const liveBleed =
    state.systems.pneumatic.eng1BleedSwitch || state.systems.pneumatic.eng2BleedSwitch;

  const n1Pct = liveLinked ? liveN1 : manualN1Pct;
  const altitudeFt = liveLinked ? liveAlt : manualAltitudeFt;
  const mach = liveLinked ? liveMach : manualMach;
  const deltaIsaC = liveLinked ? liveDeltaIsa : manualDeltaIsaC;
  const bleedExtractionOn = liveLinked ? liveBleed : manualBleedOn;

  const detachToManual = () => {
    if (liveLinked) {
      setManualN1Pct(liveN1);
      setManualAltitudeFt(liveAlt);
      setManualMach(liveMach);
      setManualDeltaIsaC(liveDeltaIsa);
      setManualBleedOn(liveBleed);
      setLiveLinked(false);
    }
  };

  const setN1Pct = (v: number) => {
    detachToManual();
    setManualN1Pct(v);
  };
  const setAltitudeFt = (v: number) => {
    detachToManual();
    setManualAltitudeFt(v);
  };
  const setMach = (v: number) => {
    detachToManual();
    setManualMach(v);
  };
  const setDeltaIsaC = (v: number) => {
    detachToManual();
    setManualDeltaIsaC(v);
  };
  const setBleedExtractionOn = (v: boolean | ((prev: boolean) => boolean)) => {
    const next = typeof v === 'function' ? v(bleedExtractionOn) : v;
    detachToManual();
    setManualBleedOn(next);
  };

  const cycle = useMemo(
    () =>
      analyzeTurbofanCycle({
        n1Pct,
        altitudeFt,
        mach,
        deltaIsaC,
        bleedExtractionOn,
      }),
    [n1Pct, altitudeFt, mach, deltaIsaC, bleedExtractionOn],
  );

  const altSweep = useMemo(
    () =>
      sweepPropulsionVsAltitude({
        n1Pct,
        mach,
        deltaIsaC,
        bleedExtractionOn,
      }),
    [n1Pct, mach, deltaIsaC, bleedExtractionOn],
  );

  const syncFromLiveAircraft = () => {
    setManualN1Pct(liveN1);
    setManualAltitudeFt(liveAlt);
    setManualMach(liveMach);
    setManualDeltaIsaC(liveDeltaIsa);
    setManualBleedOn(liveBleed);
    setLiveLinked(true);
  };

  const applyToLiveSim = () => {
    const tla = Math.max(0, Math.min(1, (n1Pct - 19.5) / 79.0));
    simStore.dispatch({ type: 'SET_ENVIRONMENT', altitudeFt, deltaIsaC });
    simStore.dispatch({ type: 'SYS_PROP_CONTROL', tla });
    simStore.dispatch({
      type: 'SYS_PNEU_SWITCH',
      target: 'eng1Bleed',
      value: bleedExtractionOn,
    });
    simStore.dispatch({
      type: 'SYS_PNEU_SWITCH',
      target: 'eng2Bleed',
      value: bleedExtractionOn,
    });
  };

  // Brayton Cycle T-s SVG plot coordinates
  const tsW = 560;
  const tsH = 268;
  const tsPadL = 62;
  const tsPadR = 54;
  const tsPadT = 24;
  const tsPadB = 38;

  const coreIds = ['0', '2', '25', '3', '4', '45', '5'];
  const coreStations = coreIds.map(
    (id) => cycle.stations.find((s) => s.stationId === id)!,
  );
  const bypassStation = cycle.stations.find((s) => s.stationId === '19')!;

  const sMax = Math.max(...coreStations.map((s) => s.entropyProxy), 1.0);
  const tMin = 150;
  const tMax = 1750;
  const mapTsX = (s: number) =>
    tsPadL + (s / sMax) * (tsW - tsPadL - tsPadR);
  const mapTsY = (tK: number) =>
    tsH -
    tsPadB -
    ((Math.max(tMin, Math.min(tMax, tK)) - tMin) / (tMax - tMin)) *
      (tsH - tsPadT - tsPadB);

  const braytonPath = coreStations
    .map(
      (st, idx) =>
        `${idx === 0 ? 'M' : 'L'} ${mapTsX(st.entropyProxy).toFixed(1)} ${mapTsY(st.tempK).toFixed(1)}`,
    )
    .join(' ');
  const bypassBranchPath = `M ${mapTsX(coreStations[1].entropyProxy).toFixed(1)} ${mapTsY(coreStations[1].tempK).toFixed(1)} L ${mapTsX(bypassStation.entropyProxy).toFixed(1)} ${mapTsY(bypassStation.tempK).toFixed(1)}`;

  const stationLabelOffset: Record<string, { dx: number; dy: number; anchor: 'start' | 'middle' | 'end' }> = {
    '0': { dx: -2, dy: -16, anchor: 'start' },
    '2': { dx: 4, dy: 18, anchor: 'start' },
    '25': { dx: 14, dy: -2, anchor: 'start' },
    '3': { dx: 0, dy: -11, anchor: 'middle' },
    '4': { dx: 0, dy: -11, anchor: 'middle' },
    '45': { dx: -8, dy: 16, anchor: 'end' },
    '5': { dx: 4, dy: -11, anchor: 'end' },
  };

  // Altitude Sweep Chart coordinates
  const swW = 560;
  const swH = 230;
  const swPadL = 54;
  const swPadR = 54;
  const swPadT = 20;
  const swPadB = 34;
  const maxThrustKn = Math.max(240, ...altSweep.map((p) => p.thrustKn));
  const minTsfc = Math.min(...altSweep.map((p) => p.tsfcMgPerNs)) * 0.9;
  const maxTsfc = Math.max(22, ...altSweep.map((p) => p.tsfcMgPerNs)) * 1.05;

  const mapSwX = (alt: number) =>
    swPadL + (alt / 40000) * (swW - swPadL - swPadR);
  const mapSwThrustY = (t: number) =>
    swH - swPadB - (t / maxThrustKn) * (swH - swPadT - swPadB);
  const mapSwTsfcY = (c: number) =>
    swH -
    swPadB -
    ((c - minTsfc) / Math.max(1e-3, maxTsfc - minTsfc)) *
      (swH - swPadT - swPadB);

  const thrustAltPath = altSweep
    .map(
      (p, i) =>
        `${i === 0 ? 'M' : 'L'} ${mapSwX(p.x).toFixed(1)} ${mapSwThrustY(p.thrustKn).toFixed(1)}`,
    )
    .join(' ');
  const tsfcAltPath = altSweep
    .map(
      (p, i) =>
        `${i === 0 ? 'M' : 'L'} ${mapSwX(p.x).toFixed(1)} ${mapSwTsfcY(p.tsfcMgPerNs).toFixed(1)}`,
    )
    .join(' ');

  return (
    <div
      className="mx-auto max-w-[1440px] space-y-4 p-4"
      data-testid="propulsion-lab-workspace"
    >
      {/* Top Bar */}
      <section className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-800 bg-[#121b29] px-4 py-3">
        <div>
          <div className="text-xs text-slate-400">
            Phase 6 · CFM56-5B4/3 2-Spool High-Bypass (5.7:1) Turbofan · Brayton Solver [APPROX]
          </div>
          <h1 className="font-display text-lg font-semibold text-white">
            Propulsion &amp; Thermodynamics Lab
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => {
              setN1Pct(98.5);
              setAltitudeFt(85);
              setMach(0.18);
              setDeltaIsaC(0);
              setBleedExtractionOn(false);
            }}
            className="rounded-lg border border-slate-700 bg-[#0b111a] px-2.5 py-1.5 text-xs text-slate-200 hover:bg-slate-800"
          >
            TOGA Sea Level
          </button>
          <button
            type="button"
            onClick={() => {
              setN1Pct(84.5);
              setAltitudeFt(35000);
              setMach(0.78);
              setDeltaIsaC(0);
              setBleedExtractionOn(true);
            }}
            className="rounded-lg border border-slate-700 bg-[#0b111a] px-2.5 py-1.5 text-xs text-slate-200 hover:bg-slate-800"
          >
            FL350 Cruise M0.78
          </button>
          <button
            type="button"
            onClick={() => {
              setN1Pct(96.0);
              setAltitudeFt(1200);
              setMach(0.24);
              setDeltaIsaC(30);
              setBleedExtractionOn(true);
            }}
            className="rounded-lg border border-slate-700 bg-[#0b111a] px-2.5 py-1.5 text-xs text-amber-300 hover:bg-slate-800"
          >
            Hot-Day +30°C Bleed ON
          </button>

          <button
            type="button"
            onClick={syncFromLiveAircraft}
            className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium whitespace-nowrap shrink-0 transition-colors ${
              liveLinked
                ? 'border-emerald-500/70 bg-emerald-950/60 text-emerald-300'
                : 'border-amber-500/60 bg-[#0b111a] text-amber-300 hover:border-sky-500'
            }`}
          >
            <RefreshCw className={`h-3.5 w-3.5 ${liveLinked ? 'text-emerald-400' : 'text-amber-400'}`} aria-hidden="true" />
            <span>{liveLinked ? 'Live Aircraft Linked' : 'Sandbox · Re-Link Live'}</span>
          </button>

          <button
            type="button"
            onClick={applyToLiveSim}
            className="inline-flex items-center gap-1.5 rounded-lg bg-sky-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-sky-500"
          >
            <Upload className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Apply to Live Sim</span>
          </button>
        </div>
      </section>

      {/* Main 2-Zone Propulsion Layout */}
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-[1.25fr_1fr]">
        {/* Left Zone: Interactive Parameter Bench + Brayton T-s + Altitude Sweep */}
        <section className="space-y-4">
          <div className="rounded-xl border border-slate-800 bg-[#121b29] p-4">
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-4">
              <div>
                <div className="flex items-center justify-between text-xs">
                  <label htmlFor="prop-n1-slider" className="text-slate-300">
                    Fan Speed N1
                  </label>
                  <span className="font-mono text-emerald-400 tabular-nums">
                    {n1Pct.toFixed(1)} %
                  </span>
                </div>
                <input
                  id="prop-n1-slider"
                  type="range"
                  min={19.5}
                  max={100}
                  step={0.5}
                  value={n1Pct}
                  onChange={(e) => setN1Pct(Number(e.target.value))}
                  className="mt-1.5 w-full accent-emerald-500"
                />
              </div>

              <div>
                <div className="flex items-center justify-between text-xs">
                  <label htmlFor="prop-alt-slider" className="text-slate-300">
                    Altitude
                  </label>
                  <span className="font-mono text-sky-400 tabular-nums">
                    {altitudeFt.toLocaleString()} ft
                  </span>
                </div>
                <input
                  id="prop-alt-slider"
                  type="range"
                  min={0}
                  max={40000}
                  step={500}
                  value={altitudeFt}
                  onChange={(e) => setAltitudeFt(Number(e.target.value))}
                  className="mt-1.5 w-full accent-sky-500"
                />
              </div>

              <div>
                <div className="flex items-center justify-between text-xs">
                  <label htmlFor="prop-mach-slider" className="text-slate-300">
                    Flight Mach
                  </label>
                  <span className="font-mono text-amber-400 tabular-nums">
                    M{mach.toFixed(2)}
                  </span>
                </div>
                <input
                  id="prop-mach-slider"
                  type="range"
                  min={0}
                  max={0.84}
                  step={0.01}
                  value={mach}
                  onChange={(e) => setMach(Number(e.target.value))}
                  className="mt-1.5 w-full accent-amber-500"
                />
              </div>

              <div>
                <div className="flex items-center justify-between text-xs">
                  <label htmlFor="prop-isa-slider" className="text-slate-300">
                    ΔISA Offset
                  </label>
                  <span className="font-mono text-rose-400 tabular-nums">
                    {deltaIsaC >= 0 ? `+${deltaIsaC}` : deltaIsaC} °C
                  </span>
                </div>
                <input
                  id="prop-isa-slider"
                  type="range"
                  min={-20}
                  max={40}
                  step={1}
                  value={deltaIsaC}
                  onChange={(e) => setDeltaIsaC(Number(e.target.value))}
                  className="mt-1.5 w-full accent-rose-500"
                />
              </div>
            </div>

            <div className="mt-3 flex flex-wrap items-center justify-between gap-3 border-t border-slate-800 pt-3">
              <div className="text-xs text-slate-300">
                Engine Bleed Air Extraction (Packs / Wing Anti-Ice):
                <span className="ml-2 font-mono text-amber-400">
                  {bleedExtractionOn
                    ? `+${cycle.bleedPenaltyEgtC}°C EGT · +${cycle.bleedPenaltyTsfcPct}% TSFC`
                    : '0°C · 0% penalty (Packs OFF)'}
                </span>
              </div>
              <button
                type="button"
                data-testid="toggle-bleed-btn"
                onClick={() => setBleedExtractionOn((prev) => !prev)}
                className={`rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors ${
                  bleedExtractionOn
                    ? 'border-amber-500/60 bg-amber-950/60 text-amber-300'
                    : 'border-emerald-500/60 bg-emerald-950/60 text-emerald-300'
                }`}
              >
                {bleedExtractionOn ? 'Bleed Extraction: ON' : 'Bleed Extraction: OFF'}
              </button>
            </div>
          </div>

          {/* Brayton T-s Cycle Diagram */}
          <div className="rounded-xl border border-slate-800 bg-[#121b29] p-4">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="font-display text-sm font-semibold text-white">
                  Brayton Cycle Temperature–Entropy Diagram (T-s)
                </h2>
                <div className="text-[11px] text-slate-400">
                  Core stream 0 → 2 → 25 → 3 → 4 (TIT) → 45 → 5 (EGT) · Cold bypass branch 2 → 19
                </div>
              </div>
              <span className="font-mono text-xs text-amber-400 tabular-nums">
                OPR {cycle.opr.toFixed(1)}:1
              </span>
            </div>

            <svg
              viewBox={`0 0 ${tsW} ${tsH}`}
              className="mt-2.5 w-full rounded-lg border border-slate-800 bg-[#070c13]"
              data-testid="brayton-ts-diagram"
            >
              {[300, 600, 900, 1200, 1500].map((tempK) => (
                <g key={tempK}>
                  <line
                    x1={tsPadL}
                    y1={mapTsY(tempK)}
                    x2={tsW - tsPadR}
                    y2={mapTsY(tempK)}
                    stroke="#1e293b"
                    strokeWidth="1"
                  />
                  <text
                    x={tsPadL - 8}
                    y={mapTsY(tempK) + 3}
                    textAnchor="end"
                    fill="#64748b"
                    fontSize="9"
                    fontFamily="monospace"
                  >
                    {tempK} K
                  </text>
                </g>
              ))}

              <path
                d={bypassBranchPath}
                fill="none"
                stroke="#38bdf8"
                strokeWidth="2"
                strokeDasharray="4 3"
              />
              <path d={braytonPath} fill="none" stroke="#f59e0b" strokeWidth="2.5" />

              {coreStations.map((st) => {
                const cx = mapTsX(st.entropyProxy);
                const cy = mapTsY(st.tempK);
                const off = stationLabelOffset[st.stationId] ?? { dx: 0, dy: -10, anchor: 'middle' as const };
                return (
                  <g key={st.stationId}>
                    <circle
                      cx={cx}
                      cy={cy}
                      r="4.5"
                      fill={st.stationId === '4' ? '#ef4444' : '#fbbf24'}
                      stroke="#ffffff"
                      strokeWidth="1.2"
                    />
                    <text
                      x={cx + off.dx}
                      y={cy + off.dy}
                      textAnchor={off.anchor}
                      fill="#e2e8f0"
                      fontSize="9"
                      fontFamily="monospace"
                    >
                      St.{st.stationId} ({Math.round(st.tempK)}K)
                    </text>
                  </g>
                );
              })}

              <circle
                cx={mapTsX(bypassStation.entropyProxy)}
                cy={mapTsY(bypassStation.tempK)}
                r="4"
                fill="#38bdf8"
                stroke="#ffffff"
                strokeWidth="1.2"
              />
              <text
                x={mapTsX(bypassStation.entropyProxy) + 12}
                y={mapTsY(bypassStation.tempK) + 2}
                textAnchor="start"
                fill="#38bdf8"
                fontSize="9"
                fontFamily="monospace"
              >
                St.19 Bypass ({Math.round(bypassStation.tempK)}K)
              </text>

              <text x={tsW / 2} y={tsH - 8} textAnchor="middle" fill="#94a3b8" fontSize="10">
                Normalized Specific Entropy Proxy s
              </text>
            </svg>
          </div>

          {/* Altitude Lapse Chart */}
          <div className="rounded-xl border border-slate-800 bg-[#121b29] p-4">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-sm font-semibold text-white">
                Dual-Engine Thrust Lapse &amp; TSFC vs Altitude (0–40,000 ft)
              </h2>
              <div className="flex items-center gap-3 text-[11px]">
                <span className="text-sky-400">Dual Thrust (kN)</span>
                <span className="text-amber-400">TSFC (mg/(N·s))</span>
              </div>
            </div>

            <svg
              viewBox={`0 0 ${swW} ${swH}`}
              className="mt-2.5 w-full rounded-lg border border-slate-800 bg-[#070c13]"
              data-testid="propulsion-altitude-chart"
            >
              {[0, 0.25, 0.5, 0.75, 1].map((frac) => {
                const yPos = swH - swPadB - frac * (swH - swPadT - swPadB);
                const tVal = frac * maxThrustKn;
                const cVal = minTsfc + frac * (maxTsfc - minTsfc);
                return (
                  <g key={frac}>
                    <line
                      x1={swPadL}
                      y1={yPos}
                      x2={swW - swPadR}
                      y2={yPos}
                      stroke="#1e293b"
                      strokeWidth="1"
                    />
                    <text
                      x={swPadL - 6}
                      y={yPos + 3}
                      textAnchor="end"
                      fill="#38bdf8"
                      fontSize="9"
                      fontFamily="monospace"
                    >
                      {Math.round(tVal)} kN
                    </text>
                    <text
                      x={swW - swPadR + 6}
                      y={yPos + 3}
                      textAnchor="start"
                      fill="#fbbf24"
                      fontSize="9"
                      fontFamily="monospace"
                    >
                      {cVal.toFixed(1)}
                    </text>
                  </g>
                );
              })}
              {[0, 10000, 20000, 30000, 40000].map((alt) => (
                <g key={alt}>
                  <line
                    x1={mapSwX(alt)}
                    y1={swPadT}
                    x2={mapSwX(alt)}
                    y2={swH - swPadB}
                    stroke="#1e293b"
                    strokeWidth="1"
                  />
                  <text
                    x={mapSwX(alt)}
                    y={swH - swPadB + 14}
                    textAnchor="middle"
                    fill="#64748b"
                    fontSize="9"
                    fontFamily="monospace"
                  >
                    {alt / 1000}k ft
                  </text>
                </g>
              ))}

              <path d={tsfcAltPath} fill="none" stroke="#f59e0b" strokeWidth="2" strokeDasharray="5 3" />
              <path d={thrustAltPath} fill="none" stroke="#38bdf8" strokeWidth="2.5" />

              <line
                x1={mapSwX(altitudeFt)}
                y1={swPadT}
                x2={mapSwX(altitudeFt)}
                y2={swH - swPadB}
                stroke="#10b981"
                strokeWidth="1.5"
                strokeDasharray="3 3"
              />
              <text
                x={Math.min(swW - 88, mapSwX(altitudeFt) + 5)}
                y={swPadT + 12}
                fill="#10b981"
                fontSize="9"
                fontFamily="monospace"
              >
                {altitudeFt.toLocaleString()} ft
              </text>
            </svg>
          </div>
        </section>

        {/* Right Zone: Thrust Split, Performance Metrics & 8-Station Table */}
        <aside className="space-y-4">
          <div className="rounded-xl border border-slate-800 bg-[#121b29] p-4">
            <h2 className="border-b border-slate-800 pb-2 font-display text-sm font-semibold text-white">
              Single-Engine &amp; Dual-Engine Output
            </h2>

            <dl className="mt-3 grid grid-cols-2 gap-3 font-mono text-xs tabular-nums">
              <div className="rounded-lg border border-slate-800 bg-[#0b111a] p-2.5">
                <dt className="font-sans text-[11px] text-slate-400">Net Thrust (1× / 2×)</dt>
                <dd className="mt-0.5 text-base font-bold text-sky-400" data-testid="prop-thrust-readout">
                  {cycle.singleEngineThrustKn.toFixed(1)} / {(cycle.singleEngineThrustKn * 2).toFixed(1)} kN
                </dd>
              </div>
              <div className="rounded-lg border border-slate-800 bg-[#0b111a] p-2.5">
                <dt className="font-sans text-[11px] text-slate-400">Exhaust Gas Temp (EGT)</dt>
                <dd
                  className={`mt-0.5 text-base font-bold ${
                    cycle.egtC > 890 ? 'text-amber-400' : 'text-emerald-400'
                  }`}
                  data-testid="prop-egt-readout"
                >
                  {Math.round(cycle.egtC)} °C
                </dd>
              </div>
              <div className="rounded-lg border border-slate-800 bg-[#0b111a] p-2.5">
                <dt className="font-sans text-[11px] text-slate-400">Fuel Flow (1× / 2×)</dt>
                <dd className="mt-0.5 text-sm font-semibold text-slate-100">
                  {cycle.fuelFlowKgSec.toFixed(3)} / {(cycle.fuelFlowKgSec * 2).toFixed(3)} kg/s
                </dd>
              </div>
              <div className="rounded-lg border border-slate-800 bg-[#0b111a] p-2.5">
                <dt className="font-sans text-[11px] text-slate-400">TSFC</dt>
                <dd className="mt-0.5 text-sm font-semibold text-amber-400" data-testid="prop-tsfc-readout">
                  {cycle.tsfcMgPerNs.toFixed(2)} mg/(N·s)
                </dd>
              </div>
            </dl>

            {/* High-Bypass Cold vs Core Thrust Split */}
            <div className="mt-4 border-t border-slate-800 pt-3">
              <div className="flex items-center justify-between text-xs">
                <span className="text-slate-300">Bypass vs Core Thrust Split (BPR 5.7:1)</span>
                <span className="font-mono text-sky-400 tabular-nums">
                  {cycle.bypassThrustSharePct.toFixed(1)}% Bypass
                </span>
              </div>
              <div className="mt-1.5 flex h-3 w-full overflow-hidden rounded-full bg-slate-800">
                <div
                  className="bg-sky-500"
                  style={{ width: `${cycle.bypassThrustSharePct}%` }}
                />
                <div
                  className="bg-amber-500"
                  style={{ width: `${100 - cycle.bypassThrustSharePct}%` }}
                />
              </div>
              <div className="mt-1.5 flex justify-between font-mono text-[11px] tabular-nums">
                <span className="text-sky-300">
                  Cold Fan: {cycle.bypassThrustKn.toFixed(1)} kN
                </span>
                <span className="text-amber-300">
                  Hot Core: {cycle.coreThrustKn.toFixed(1)} kN
                </span>
              </div>
            </div>

            {/* Efficiencies */}
            <dl className="mt-4 grid grid-cols-3 gap-2 border-t border-slate-800 pt-3 font-mono text-xs tabular-nums">
              <div className="rounded bg-[#0b111a] p-2">
                <dt className="font-sans text-[10px] text-slate-400">Thermal η_th</dt>
                <dd className="mt-0.5 font-semibold text-amber-300">
                  {cycle.thermalEfficiencyPct.toFixed(1)}%
                </dd>
              </div>
              <div className="rounded bg-[#0b111a] p-2">
                <dt className="font-sans text-[10px] text-slate-400">Propulsive η_p</dt>
                <dd className="mt-0.5 font-semibold text-sky-300">
                  {cycle.propulsiveEfficiencyPct.toFixed(1)}%
                </dd>
              </div>
              <div className="rounded bg-[#0b111a] p-2">
                <dt className="font-sans text-[10px] text-slate-400">Overall η_0</dt>
                <dd className="mt-0.5 font-semibold text-emerald-300">
                  {cycle.overallEfficiencyPct.toFixed(1)}%
                </dd>
              </div>
            </dl>
          </div>

          {/* 8-Station Thermodynamic Table */}
          <div className="rounded-xl border border-slate-800 bg-[#121b29] p-4">
            <h2 className="border-b border-slate-800 pb-2 font-display text-sm font-semibold text-white">
              Turbofan Station Schedule (0–5 &amp; 19)
            </h2>
            <table className="mt-2 w-full text-left font-mono text-xs tabular-nums">
              <thead>
                <tr className="border-b border-slate-800 text-[11px] text-slate-400">
                  <th className="py-1.5 pr-2">Stn</th>
                  <th className="py-1.5 pr-2 font-sans">Location</th>
                  <th className="py-1.5 pr-2 text-right">P (kPa)</th>
                  <th className="py-1.5 pr-2 text-right">T (K)</th>
                  <th className="py-1.5 text-right">T (°C)</th>
                </tr>
              </thead>
              <tbody>
                {cycle.stations.map((st) => (
                  <tr
                    key={st.stationId}
                    className="border-b border-slate-800/70 text-slate-200"
                  >
                    <td className="py-1.5 pr-2 font-semibold text-sky-400">
                      {st.stationId}
                    </td>
                    <td className="py-1.5 pr-2 font-sans text-slate-300">{st.name}</td>
                    <td className="py-1.5 pr-2 text-right">
                      {st.pressureKpa.toFixed(1)}
                    </td>
                    <td className="py-1.5 pr-2 text-right text-amber-300">
                      {Math.round(st.tempK)}
                    </td>
                    <td className="py-1.5 text-right">{Math.round(st.tempC)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </aside>
      </div>
    </div>
  );
}
