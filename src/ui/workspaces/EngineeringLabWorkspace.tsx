import { Download, RefreshCw, Upload } from 'lucide-react';
import { useMemo, useState } from 'react';
import type { AircraftState, FlapConfigId } from '../../core/types/aircraft';
import {
  ENGINEERING_EXPERIMENTS,
  type ExperimentSubject,
  exportExperimentCsv,
} from '../../sim/labs/experimentsCatalog';
import { simStore } from '../../state/SimStore';

interface EngineeringLabWorkspaceProps {
  state: AircraftState;
}

const SUBJECTS: Array<'All' | ExperimentSubject> = [
  'All',
  'Fluid Mechanics',
  'Aerodynamics',
  'Flight Mechanics',
  'Propulsion & Thermo',
  'Aircraft Performance',
  'Aircraft Structures',
];

const FLAP_OPTIONS: FlapConfigId[] = ['0', '1', '1+F', '2', '3', 'FULL'];

export function EngineeringLabWorkspace({ state }: EngineeringLabWorkspaceProps) {
  const [subjectFilter, setSubjectFilter] = useState<'All' | ExperimentSubject>('All');
  const [selectedId, setSelectedId] = useState<string>(ENGINEERING_EXPERIMENTS[1].id);
  const [selectedPointIdx, setSelectedPointIdx] = useState<number>(8);

  const activeExp = useMemo(
    () =>
      ENGINEERING_EXPERIMENTS.find((e) => e.id === selectedId) ??
      ENGINEERING_EXPERIMENTS[0],
    [selectedId],
  );

  const [liveLinked, setLiveLinked] = useState<boolean>(true);
  const [manualAltFt, setManualAltFt] = useState<number>(
    activeExp.sweep.defaultConstAltitudeFt,
  );
  const [manualMassKg, setManualMassKg] = useState<number>(
    activeExp.sweep.defaultConstMassKg,
  );
  const [manualFlapConfig, setManualFlapConfig] = useState<FlapConfigId>(
    activeExp.sweep.defaultFlapConfig,
  );
  const [minVal, setMinVal] = useState<number>(activeExp.sweep.min);
  const [maxVal, setMaxVal] = useState<number>(activeExp.sweep.max);

  const altitudeFt = liveLinked ? Math.round(state.atmosphere.altitudeFt) : manualAltFt;
  const massKg = liveLinked ? Math.round(state.massBalance.totalMassKg) : manualMassKg;
  const flapConfig = liveLinked ? state.surfaces.flapConfig : manualFlapConfig;

  const setAltitudeFt = (val: number) => {
    if (liveLinked) {
      setManualMassKg(massKg);
      setManualFlapConfig(flapConfig);
      setLiveLinked(false);
    }
    setManualAltFt(val);
  };
  const setMassKg = (val: number) => {
    if (liveLinked) {
      setManualAltFt(altitudeFt);
      setManualFlapConfig(flapConfig);
      setLiveLinked(false);
    }
    setManualMassKg(val);
  };
  const setFlapConfig = (cfg: FlapConfigId) => {
    if (liveLinked) {
      setManualAltFt(altitudeFt);
      setManualMassKg(massKg);
      setLiveLinked(false);
    }
    setManualFlapConfig(cfg);
  };

  const filteredExperiments = useMemo(
    () =>
      subjectFilter === 'All'
        ? ENGINEERING_EXPERIMENTS
        : ENGINEERING_EXPERIMENTS.filter((e) => e.subject === subjectFilter),
    [subjectFilter],
  );

  const selectExperiment = (expId: string) => {
    const exp = ENGINEERING_EXPERIMENTS.find((e) => e.id === expId);
    if (!exp) return;
    setSelectedId(expId);
    setMinVal(exp.sweep.min);
    setMaxVal(exp.sweep.max);
    setSelectedPointIdx(Math.floor(15 / 2));
    if (!liveLinked) {
      setManualAltFt(exp.sweep.defaultConstAltitudeFt);
      setManualMassKg(exp.sweep.defaultConstMassKg);
      setManualFlapConfig(exp.sweep.defaultFlapConfig);
    }
  };

  const syncFromLiveAircraft = () => {
    setManualAltFt(Math.round(state.atmosphere.altitudeFt));
    setManualMassKg(Math.round(state.massBalance.totalMassKg));
    setManualFlapConfig(state.surfaces.flapConfig);
    setLiveLinked(true);
  };

  const applySetupToLiveSim = () => {
    const payloadKg = Math.max(0, Math.min(21500, massKg - state.massBalance.oewKg - state.massBalance.totalFuelKg));
    simStore.dispatch({ type: 'SET_ENVIRONMENT', altitudeFt });
    simStore.dispatch({ type: 'SET_MASS_LOAD', payloadKg });
    simStore.dispatch({ type: 'COCKPIT_FLAP_LEVER', flapConfig });
  };

  const result = useMemo(
    () =>
      activeExp.run({
        altitudeFt,
        massKg,
        flapConfig,
        minVal,
        maxVal,
      }),
    [activeExp, altitudeFt, massKg, flapConfig, minVal, maxVal],
  );

  const csvContent = useMemo(
    () => exportExperimentCsv(activeExp, result),
    [activeExp, result],
  );
  const csvHref = useMemo(
    () => `data:text/csv;charset=utf-8,${encodeURIComponent(csvContent)}`,
    [csvContent],
  );

  const safeIdx = Math.min(
    Math.max(0, selectedPointIdx),
    Math.max(0, result.points.length - 1),
  );
  const hoveredPt = result.points[safeIdx] ?? result.points[0];

  // SVG Dual-Series Plot geometry
  const W = 720;
  const H = 310;
  const padL = 62;
  const padR = 64;
  const padT = 24;
  const padB = 40;
  const innerW = W - padL - padR;
  const innerH = H - padT - padB;

  const xs = result.points.map((p) => p.x);
  const pYs = result.points.map((p) => p.primaryY);
  const sYs = result.points.map((p) => p.secondaryY);

  const xMin = Math.min(...xs);
  const xMax = Math.max(...xs);
  const xSpan = Math.max(1e-6, xMax - xMin);

  const pMinRaw = Math.min(...pYs);
  const pMaxRaw = Math.max(...pYs);
  const pPad = Math.max(0.05, (pMaxRaw - pMinRaw) * 0.12);
  const pMin = pMinRaw - pPad;
  const pMax = pMaxRaw + pPad;
  const pSpan = Math.max(1e-6, pMax - pMin);

  const sMinRaw = Math.min(...sYs);
  const sMaxRaw = Math.max(...sYs);
  const sPad = Math.max(0.02, (sMaxRaw - sMinRaw) * 0.12);
  const sMin = sMinRaw - sPad;
  const sMax = sMaxRaw + sPad;
  const sSpan = Math.max(1e-6, sMax - sMin);

  const mapX = (x: number) => padL + ((x - xMin) / xSpan) * innerW;
  const mapPY = (y: number) => H - padB - ((y - pMin) / pSpan) * innerH;
  const mapSY = (y: number) => H - padB - ((y - sMin) / sSpan) * innerH;

  const primaryPath = result.points
    .map((pt, i) => `${i === 0 ? 'M' : 'L'} ${mapX(pt.x).toFixed(1)} ${mapPY(pt.primaryY).toFixed(1)}`)
    .join(' ');
  const secondaryPath = result.points
    .map((pt, i) => `${i === 0 ? 'M' : 'L'} ${mapX(pt.x).toFixed(1)} ${mapSY(pt.secondaryY).toFixed(1)}`)
    .join(' ');

  return (
    <div
      className="mx-auto max-w-[1440px] space-y-4 p-4"
      data-testid="engineering-lab-workspace"
    >
      {/* Top Banner */}
      <section className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-800 bg-[#121b29] px-4 py-3">
        <div>
          <div className="text-xs text-slate-400">
            Phase 6 · Controlled Parametric Sweeps · 22 Validated Aerospace Experiments
          </div>
          <h1 className="font-display text-lg font-semibold text-white">
            Engineering Experimentation Workbench
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={syncFromLiveAircraft}
            className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium whitespace-nowrap shrink-0 transition-colors ${
              liveLinked
                ? 'border-emerald-500/70 bg-emerald-950/60 text-emerald-300'
                : 'border-amber-500/60 bg-[#0b111a] text-amber-300 hover:border-sky-500 hover:text-white'
            }`}
          >
            <RefreshCw className={`h-3.5 w-3.5 ${liveLinked ? 'text-emerald-400' : 'text-amber-400'}`} aria-hidden="true" />
            <span>{liveLinked ? 'Live Aircraft Linked' : 'Sandbox · Re-Link Live'}</span>
          </button>

          <button
            type="button"
            onClick={applySetupToLiveSim}
            className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-500/50 bg-[#0b111a] px-3 py-1.5 text-xs font-medium text-emerald-300 hover:bg-emerald-950/60 whitespace-nowrap shrink-0"
          >
            <Upload className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Apply Conditions to Live Sim</span>
          </button>

          <a
            href={csvHref}
            download={`${activeExp.id}.csv`}
            data-testid="export-csv-link"
            className="inline-flex items-center gap-1.5 rounded-lg bg-sky-600 px-3 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-sky-500 whitespace-nowrap shrink-0"
          >
            <Download className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Export CSV</span>
          </a>
        </div>
      </section>

      {/* Main 2-Zone Workbench */}
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-[360px_1fr]">
        {/* Left Zone: Subject Filter + 22-Experiment Catalog */}
        <aside className="flex flex-col rounded-xl border border-slate-800 bg-[#121b29] p-4">
          <div className="border-b border-slate-800 pb-3">
            <h2 className="font-display text-sm font-semibold text-white">
              Experiment Catalog ({filteredExperiments.length}/22)
            </h2>
            <div className="mt-2.5 flex flex-wrap gap-1.5">
              {SUBJECTS.map((subj) => (
                <button
                  key={subj}
                  type="button"
                  onClick={() => setSubjectFilter(subj)}
                  className={`rounded-md px-2 py-1 text-[11px] font-medium transition-colors ${
                    subjectFilter === subj
                      ? 'bg-sky-600 text-white'
                      : 'bg-[#0b111a] text-slate-300 hover:bg-slate-800'
                  }`}
                >
                  {subj === 'All' ? 'All (22)' : subj}
                </button>
              ))}
            </div>
          </div>

          <div
            className="mt-3 max-h-[680px] space-y-2 overflow-y-auto pr-1"
            data-testid="experiment-catalog-list"
          >
            {filteredExperiments.map((exp) => {
              const active = exp.id === activeExp.id;
              return (
                <button
                  key={exp.id}
                  type="button"
                  data-testid={`exp-item-${exp.number}`}
                  onClick={() => selectExperiment(exp.id)}
                  className={`w-full rounded-lg border p-3 text-left transition-colors ${
                    active
                      ? 'border-sky-500 bg-[#0d1828]'
                      : 'border-slate-800 bg-[#0b111a] hover:border-slate-600'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 text-[11px]">
                    <span className="font-mono font-semibold text-sky-400">
                      EXP {String(exp.number).padStart(2, '0')}
                    </span>
                    <span className="text-slate-400">{exp.subject}</span>
                  </div>
                  <div className="mt-1 text-xs font-semibold text-slate-100">
                    {exp.title}
                  </div>
                  <div className="mt-1 flex items-center justify-between text-[10px] text-slate-400">
                    <span>Var: {exp.sweep.paramLabel}</span>
                    <span
                      className={
                        exp.priority === 'Core'
                          ? 'text-emerald-400'
                          : exp.priority === 'Intermediate'
                            ? 'text-amber-400'
                            : 'text-sky-400'
                      }
                    >
                      {exp.priority}
                    </span>
                  </div>
                </button>
              );
            })}
          </div>
        </aside>

        {/* Right Zone: Briefing, Sweep Controls, Dual-Axis Plot, and Captured Dataset */}
        <section className="space-y-4">
          {/* Active Experiment Header & Fixed Conditions */}
          <div className="rounded-xl border border-slate-800 bg-[#121b29] p-4">
            <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-800 pb-3">
              <div className="max-w-3xl">
                <div className="font-mono text-xs text-sky-400">
                  EXPERIMENT {String(activeExp.number).padStart(2, '0')} · {activeExp.subject.toUpperCase()}
                </div>
                <h2 className="mt-0.5 font-display text-base font-semibold text-white">
                  {activeExp.title}
                </h2>
                <p className="mt-1.5 text-xs leading-relaxed text-slate-300">
                  {activeExp.objective}
                </p>
              </div>

              <div className="rounded-lg border border-slate-800 bg-[#0b111a] px-3 py-2 text-right font-mono text-xs tabular-nums">
                <div className="font-sans text-[10px] text-slate-400">Key Finding</div>
                <div className="mt-0.5 max-w-[260px] text-[11px] font-sans text-emerald-300">
                  {activeExp.conclusion}
                </div>
              </div>
            </div>

            {/* Sweep Bounds & Fixed Condition Controls */}
            <div className="mt-3 grid grid-cols-1 gap-4 md:grid-cols-4">
              <div>
                <div className="flex items-center justify-between text-xs">
                  <label htmlFor="lab-alt-slider" className="text-slate-300">
                    Fixed Altitude
                  </label>
                  <span className="font-mono text-sky-400 tabular-nums">
                    {altitudeFt.toLocaleString()} ft
                  </span>
                </div>
                <input
                  id="lab-alt-slider"
                  type="range"
                  min={0}
                  max={41000}
                  step={500}
                  value={altitudeFt}
                  onChange={(e) => setAltitudeFt(Number(e.target.value))}
                  className="mt-1.5 w-full accent-sky-500"
                />
              </div>

              <div>
                <div className="flex items-center justify-between text-xs">
                  <label htmlFor="lab-mass-slider" className="text-slate-300">
                    Gross Mass
                  </label>
                  <span className="font-mono text-amber-400 tabular-nums">
                    {(massKg / 1000).toFixed(1)} t
                  </span>
                </div>
                <input
                  id="lab-mass-slider"
                  type="range"
                  min={43000}
                  max={77000}
                  step={500}
                  value={massKg}
                  onChange={(e) => setMassKg(Number(e.target.value))}
                  className="mt-1.5 w-full accent-amber-500"
                />
              </div>

              <div>
                <div className="flex items-center justify-between text-xs text-slate-300">
                  <span>Flap Configuration</span>
                  <span className="font-mono text-emerald-400">{flapConfig}</span>
                </div>
                <div className="mt-1.5 grid grid-cols-6 gap-1">
                  {FLAP_OPTIONS.map((cfg) => (
                    <button
                      key={cfg}
                      type="button"
                      onClick={() => setFlapConfig(cfg)}
                      className={`rounded py-1 font-mono text-[11px] font-semibold ${
                        flapConfig === cfg
                          ? 'bg-sky-600 text-white'
                          : 'bg-[#0b111a] text-slate-300 hover:bg-slate-800'
                      }`}
                    >
                      {cfg}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between text-xs">
                  <span className="text-slate-300">Sweep Span ({activeExp.sweep.unit || 'val'})</span>
                  <button
                    type="button"
                    onClick={() => {
                      setMinVal(activeExp.sweep.min);
                      setMaxVal(activeExp.sweep.max);
                    }}
                    className="text-[11px] text-sky-400 hover:underline"
                  >
                    Reset Range
                  </button>
                </div>
                <div className="mt-1.5 grid grid-cols-2 gap-2">
                  <input
                    aria-label="Sweep minimum value"
                    type="number"
                    step={activeExp.sweep.step}
                    value={minVal}
                    onChange={(e) => setMinVal(Number(e.target.value))}
                    className="w-full rounded border border-slate-700 bg-[#0b111a] px-2 py-1 font-mono text-xs text-white tabular-nums"
                  />
                  <input
                    aria-label="Sweep maximum value"
                    type="number"
                    step={activeExp.sweep.step}
                    value={maxVal}
                    onChange={(e) => setMaxVal(Number(e.target.value))}
                    className="w-full rounded border border-slate-700 bg-[#0b111a] px-2 py-1 font-mono text-xs text-white tabular-nums"
                  />
                </div>
              </div>
            </div>
          </div>

          {/* Interactive Dual-Series Plot */}
          <div className="rounded-xl border border-slate-800 bg-[#121b29] p-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="font-display text-sm font-semibold text-white">
                  Sweep Response Plot · {activeExp.independentVar}
                </h3>
                <div className="mt-0.5 flex flex-wrap items-center gap-4 text-[11px] text-slate-400">
                  <span className="inline-flex items-center gap-1.5">
                    <span className="inline-block h-0.5 w-4 bg-sky-400" />
                    <span className="text-sky-300">
                      {result.primaryLabel} {result.primaryUnit ? `(${result.primaryUnit})` : ''}
                    </span>
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="inline-block h-0.5 w-4 border-t-2 border-dashed border-amber-400" />
                    <span className="text-amber-300">
                      {result.secondaryLabel}{' '}
                      {result.secondaryUnit ? `(${result.secondaryUnit})` : ''}
                    </span>
                  </span>
                </div>
              </div>

              {hoveredPt && (
                <div className="flex flex-wrap items-center gap-3 rounded-lg border border-slate-800 bg-[#0b111a] px-3 py-1.5 font-mono text-xs tabular-nums">
                  <span className="text-slate-300">
                    {activeExp.sweep.paramLabel}:{' '}
                    <strong className="text-white">
                      {hoveredPt.x} {activeExp.sweep.unit}
                    </strong>
                  </span>
                  <span className="text-sky-400">
                    {hoveredPt.primaryY} {result.primaryUnit}
                  </span>
                  <span className="text-amber-400">
                    {hoveredPt.secondaryY} {result.secondaryUnit}
                  </span>
                  <span className="text-emerald-400">
                    {result.tertiaryLabel}: {hoveredPt.tertiaryVal} {result.tertiaryUnit}
                  </span>
                </div>
              )}
            </div>

            <svg
              viewBox={`0 0 ${W} ${H}`}
              className="mt-3 w-full rounded-lg border border-slate-800 bg-[#070c13]"
              data-testid="experiment-sweep-chart"
            >
              {/* Horizontal Gridlines & Dual Y-Axis Labels */}
              {[0, 0.25, 0.5, 0.75, 1].map((frac) => {
                const yPos = H - padB - frac * innerH;
                const pVal = pMin + frac * pSpan;
                const sVal = sMin + frac * sSpan;
                return (
                  <g key={frac}>
                    <line
                      x1={padL}
                      y1={yPos}
                      x2={W - padR}
                      y2={yPos}
                      stroke="#1e293b"
                      strokeWidth="1"
                    />
                    <text
                      x={padL - 8}
                      y={yPos + 3}
                      textAnchor="end"
                      fill="#38bdf8"
                      fontSize="9.5"
                      fontFamily="monospace"
                    >
                      {Math.abs(pVal) >= 100 ? Math.round(pVal) : pVal.toFixed(2)}
                    </text>
                    <text
                      x={W - padR + 8}
                      y={yPos + 3}
                      textAnchor="start"
                      fill="#fbbf24"
                      fontSize="9.5"
                      fontFamily="monospace"
                    >
                      {Math.abs(sVal) >= 100 ? Math.round(sVal) : sVal.toFixed(2)}
                    </text>
                  </g>
                );
              })}

              {/* Vertical Gridlines & X-Axis Labels */}
              {[0, 0.25, 0.5, 0.75, 1].map((frac) => {
                const xVal = xMin + frac * xSpan;
                const xPos = mapX(xVal);
                return (
                  <g key={frac}>
                    <line
                      x1={xPos}
                      y1={padT}
                      x2={xPos}
                      y2={H - padB}
                      stroke="#1e293b"
                      strokeWidth="1"
                    />
                    <text
                      x={xPos}
                      y={H - padB + 15}
                      textAnchor="middle"
                      fill="#94a3b8"
                      fontSize="9.5"
                      fontFamily="monospace"
                    >
                      {Math.abs(xVal) >= 100 ? Math.round(xVal) : xVal.toFixed(2)}
                    </text>
                  </g>
                );
              })}

              {/* Curves */}
              <path
                d={secondaryPath}
                fill="none"
                stroke="#f59e0b"
                strokeWidth="2"
                strokeDasharray="6 4"
              />
              <path d={primaryPath} fill="none" stroke="#38bdf8" strokeWidth="2.5" />

              {/* Crosshair */}
              {hoveredPt && (
                <g>
                  <line
                    x1={mapX(hoveredPt.x)}
                    y1={padT}
                    x2={mapX(hoveredPt.x)}
                    y2={H - padB}
                    stroke="#475569"
                    strokeWidth="1"
                    strokeDasharray="3 3"
                  />
                  <circle
                    cx={mapX(hoveredPt.x)}
                    cy={mapPY(hoveredPt.primaryY)}
                    r="5"
                    fill="#38bdf8"
                    stroke="#ffffff"
                    strokeWidth="1.5"
                  />
                  <circle
                    cx={mapX(hoveredPt.x)}
                    cy={mapSY(hoveredPt.secondaryY)}
                    r="4.5"
                    fill="#f59e0b"
                    stroke="#ffffff"
                    strokeWidth="1.5"
                  />
                </g>
              )}

              {/* Clickable sample targets */}
              {result.points.map((pt, idx) => (
                <circle
                  key={pt.x}
                  cx={mapX(pt.x)}
                  cy={mapPY(pt.primaryY)}
                  r="9"
                  fill="transparent"
                  className="cursor-pointer"
                  onMouseEnter={() => setSelectedPointIdx(idx)}
                  onClick={() => setSelectedPointIdx(idx)}
                />
              ))}

              <text
                x={W / 2}
                y={H - 8}
                textAnchor="middle"
                fill="#94a3b8"
                fontSize="10.5"
              >
                {activeExp.independentVar}
              </text>
            </svg>
          </div>

          {/* Captured Data Table + Theory Summary */}
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-[1.4fr_1fr]">
            <div className="rounded-xl border border-slate-800 bg-[#121b29] p-4">
              <div className="flex items-center justify-between border-b border-slate-800 pb-2">
                <h3 className="font-display text-sm font-semibold text-white">
                  Captured Sweep Dataset ({result.points.length} Samples)
                </h3>
                <span className="text-[11px] text-slate-400">
                  Click any row to highlight on plot
                </span>
              </div>
              <div className="mt-2 max-h-56 overflow-y-auto">
                <table className="w-full text-left font-mono text-xs tabular-nums">
                  <thead className="sticky top-0 bg-[#121b29] text-[11px] text-slate-400">
                    <tr className="border-b border-slate-800">
                      <th className="py-1.5 pr-2">
                        {activeExp.sweep.paramLabel} ({activeExp.sweep.unit})
                      </th>
                      <th className="py-1.5 pr-2 text-sky-400">
                        {result.primaryLabel} ({result.primaryUnit})
                      </th>
                      <th className="py-1.5 pr-2 text-amber-400">
                        {result.secondaryLabel} ({result.secondaryUnit})
                      </th>
                      <th className="py-1.5 text-emerald-400">
                        {result.tertiaryLabel} ({result.tertiaryUnit})
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {result.points.map((pt, idx) => (
                      <tr
                        key={`${pt.x}-${idx}`}
                        onClick={() => setSelectedPointIdx(idx)}
                        className={`cursor-pointer border-b border-slate-800/70 transition-colors ${
                          idx === safeIdx
                            ? 'bg-sky-950/50 text-white'
                            : 'text-slate-300 hover:bg-slate-800/40'
                        }`}
                      >
                        <td className="py-1.5 pr-2">{pt.x}</td>
                        <td className="py-1.5 pr-2 text-sky-300">{pt.primaryY}</td>
                        <td className="py-1.5 pr-2 text-amber-300">{pt.secondaryY}</td>
                        <td className="py-1.5 text-emerald-300">{pt.tertiaryVal}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            <div className="rounded-xl border border-slate-800 bg-[#121b29] p-4">
              <h3 className="border-b border-slate-800 pb-2 font-display text-sm font-semibold text-white">
                Physical Background &amp; Live Aircraft Reference
              </h3>
              <p className="mt-2.5 text-xs leading-relaxed text-slate-300">
                {activeExp.background}
              </p>
              <dl className="mt-3 grid grid-cols-2 gap-2.5 font-mono text-xs tabular-nums">
                <div className="rounded-lg border border-slate-800 bg-[#0b111a] p-2">
                  <dt className="font-sans text-[10px] text-slate-400">Live Sim Altitude</dt>
                  <dd className="mt-0.5 text-slate-100">
                    {Math.round(state.atmosphere.altitudeFt).toLocaleString()} ft
                  </dd>
                </div>
                <div className="rounded-lg border border-slate-800 bg-[#0b111a] p-2">
                  <dt className="font-sans text-[10px] text-slate-400">Live Sim Mass / CG</dt>
                  <dd className="mt-0.5 text-slate-100">
                    {(state.massBalance.totalMassKg / 1000).toFixed(1)} t ·{' '}
                    {state.massBalance.cgPercentMac.toFixed(1)}%
                  </dd>
                </div>
                <div className="rounded-lg border border-slate-800 bg-[#0b111a] p-2">
                  <dt className="font-sans text-[10px] text-slate-400">Live TAS / Mach</dt>
                  <dd className="mt-0.5 text-sky-400">
                    {Math.round(state.kinematics.tasKt)} kt · M{state.kinematics.mach.toFixed(2)}
                  </dd>
                </div>
                <div className="rounded-lg border border-slate-800 bg-[#0b111a] p-2">
                  <dt className="font-sans text-[10px] text-slate-400">Live L/D Ratio</dt>
                  <dd className="mt-0.5 text-emerald-400">
                    {state.flightDynamics.aero.liftToDrag.toFixed(1)} : 1
                  </dd>
                </div>
              </dl>
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}
